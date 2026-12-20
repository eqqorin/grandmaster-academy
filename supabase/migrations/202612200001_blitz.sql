-- Live games only. No browser role can issue a game command or read the root.
create table academy.stream_root (
  singleton boolean primary key default true check (singleton),
  secret bytea not null check (octet_length(secret)=32)
);
alter table academy.stream_root enable row level security;
revoke all on academy.stream_root from public, anon, authenticated, service_role;
insert into academy.stream_root(secret) values (extensions.gen_random_bytes(32));

-- Independent keys for each purpose, seat and game. Only the game RPC, after its
-- normal player checks, can include the caller's pair in a private response.
create function academy.stream_keys(gid uuid, seat text) returns jsonb
language sql stable security invoker set search_path='' as $$
  select jsonb_build_object(
    'enc',encode(extensions.hmac(convert_to('gma73/enc/'||gid||'/'||seat,'UTF8'),secret,'sha256'),'hex'),
    'mac',encode(extensions.hmac(convert_to('gma73/mac/'||gid||'/'||seat,'UTF8'),secret,'sha256'),'hex'))
  from academy.stream_root where singleton
$$;
revoke all on function academy.stream_keys(uuid,text) from public,anon,authenticated,service_role;

-- Only the encrypted delta travels over the existing public version channel.
-- The MAC covers the random IV and ciphertext. Never decrypt before verifying.
create function academy.stream_packet(g academy.games) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare
  body jsonb:=jsonb_build_object('v',g.version);
  seat text; keys jsonb; iv bytea; sealed bytea; tag bytea; data bytea;
begin
  if g.seconds>=86400 or g.b is null or cardinality(g.moves)=0 then return body; end if;
  data:=convert_to(jsonb_build_object(
    'game',g.id,'v',g.version,'ply',cardinality(g.moves),'move',g.moves[cardinality(g.moves)],
    'w',g.white_ms,'b',g.black_ms,'stamp',g.stamp,
    'offer',case g.offer when g.w then 'w' when g.b then 'b' end,
    'result',g.result,'reason',g.reason,'delta',g.delta
  )::text,'UTF8');
  foreach seat in array array['w','b'] loop
    keys:=academy.stream_keys(g.id,seat);
    iv:=extensions.gen_random_bytes(16);
    sealed:=iv||extensions.encrypt_iv(data,decode(keys->>'enc','hex'),iv,'aes-cbc/pad:pkcs');
    tag:=extensions.hmac(sealed,decode(keys->>'mac','hex'),'sha256');
    body:=body||jsonb_build_object(seat,encode(tag||sealed,'hex'));
  end loop;
  return body;
exception when others then
  -- Delivery is optional. Even a crypto failure must leave the game playable.
  return jsonb_build_object('v',g.version);
end $$;
revoke all on function academy.stream_packet(academy.games) from public,anon,authenticated,service_role;

-- Preserve existing clocks, locking, membership, draw logic, results and grants.
do $patch$
declare
  old text; revised text;
begin
  old:=pg_get_functiondef('academy.save_game(academy.games)'::regprocedure);
  revised:=replace(old,$from$realtime.send(jsonb_build_object('v',g.version),$from$,
                       $to$realtime.send(academy.stream_packet(g),$to$);
  if old=revised then raise exception 'Review changed game notifications before migration'; end if;
  execute replace(revised,'Notifications carry no game state. Clients always re-read through authorization.',
    'The version is public. Only authorized seats can open the sealed update.');
  old:=pg_get_functiondef('public.academy_play(text,text,jsonb)'::regprocedure);
  revised:=replace(old,$from$return (to_jsonb(g)-array['w','b','reserved','offer'])||jsonb_build_object($from$,
    $to$return (to_jsonb(g)-array['w','b','reserved','offer']) ||
      case when args->>'stream'='73' and g.seconds<86400 and g.b is not null and g.result is null
                and actor in (g.w,g.b) and op in ('read','queue','join') then
        jsonb_build_object('stream73',academy.stream_keys(g.id,case when actor=g.w then 'w' else 'b' end))
      else '{}'::jsonb end ||jsonb_build_object($to$);
  if old=revised then raise exception 'Review changed match projection before migration';end if;
  execute revised;
end $patch$;
revoke all on function public.academy_play(text,text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_play(text,text,jsonb) to service_role;

-- One trip for budget + authorized snapshot on the critical path. Catch expected
-- read errors inside the block so rejected reads still consume their budget.
create function public.academy_live_read(actor text, target uuid, network_key text, player_key text)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
  if network_key is null or player_key is null or
     public.guest_budget(network_key,player_key,false) is not true then
    return jsonb_build_object('limited',true);
  end if;
  begin
    return public.academy_play(actor,'read',jsonb_build_object('id',target,'stream',73));
  exception when sqlstate 'P0001' then
    return jsonb_build_object('denied',true);
  end;
end $$;
revoke all on function public.academy_live_read(text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.academy_live_read(text,uuid,text,text) to service_role;
