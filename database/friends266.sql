-- v266. Apply atomically after chat265. Keep the old lobby/DM gateways
-- closed. This is the only new public entry point. No new message table,
-- badge, audio, typing, share, public channel or Realtime subscription.
-- Disable only the legacy DM push producer. Existing outbox rows and
-- non-message notification triggers are untouched.
alter table academy.dm112 disable trigger dm118;

create function public.academy_friends266(op text,args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
 me uuid:=auth.uid(); actor text:='u:'||me::text; peer_id text; peer_name text;
 envelope jsonb; tok uuid; line academy.dm112; msg text; flag boolean;
 hidden constant jsonb:='{"error":"unavailable"}'; invalid constant jsonb:='{"error":"invalid"}';
begin
 if me is null or not gma_access.valid_user() or args->>'owner' is distinct from me::text
  or not exists(select from academy.players where id=actor and handle is not null)
  then raise insufficient_privilege;end if;
 if op is null or op not in ('read','thread','send','report','mute')
  or jsonb_typeof(args) is distinct from 'object' or octet_length(args::text)>4000
  or (args - array['owner','handle','body','nonce','topic','id','muted'])<>'{}'::jsonb
  then return invalid;end if;
 if not academy.consume('friends266:'||actor,120,interval '1 minute') then return '{"error":"slow"}';end if;

 if op='read' then
  -- No message previews, last-seen timestamps, or raw user IDs. Preserve
  -- an own-mute control even if both players have muted each other.
  with friends as (
   select p.id,p.handle,m.peer is not null as muted
   from academy.connections a
    join academy.connections b on b.src=a.dst and b.dst=a.src and not b.blocked
    join academy.players p on p.id=a.dst and p.handle is not null
    join auth.users u on u.id=case when p.id ~ '^u:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
       then substr(p.id,3)::uuid end
    left join academy.mutes113 m on m.owner_id=actor and m.peer=p.id
   where a.src=actor and not a.blocked and p.id<>actor
    and u.email_confirmed_at is not null and u.deleted_at is null and not coalesce(u.is_anonymous,false)
    and (u.banned_until is null or u.banned_until<=statement_timestamp())
    and (m.peer is not null or not exists(select from academy.mutes113 x where x.owner_id=p.id and x.peer=actor))
  ), entries as (
   select f.handle,f.muted,case when f.muted then 0 else
    (select count(*) from academy.dm112 d where d.recipient=actor and d.sender=f.id
      and d.kind='text' and d.read_at is null and not d.reported) end as unread
    from friends f
  )
  select jsonb_build_object('items',coalesce(jsonb_agg(to_jsonb(e) order by e.unread desc,lower(e.handle)),'[]'),
    'unread',coalesce(sum(e.unread),0)) into envelope from entries e;
  return envelope;
 end if;

 if coalesce(args->>'handle','') !~ '^[a-zA-Z][a-zA-Z0-9_]{2,19}$' then return hidden;end if;
 select p.id,p.handle into peer_id,peer_name from academy.players p
 where lower(p.handle)=lower(args->>'handle') and p.id<>actor;
 if not found or peer_id !~ '^u:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return hidden;end if;
 -- Same pair lock as block, unfollow and puzzle duels. Recheck both edges
 -- and the live recipient after acquiring it, including on every refresh.
 perform pg_advisory_xact_lock(hashtextextended(least(actor,peer_id)||greatest(actor,peer_id),661));
 if not exists(select from auth.users u where u.id=substr(peer_id,3)::uuid
     and u.email_confirmed_at is not null and u.deleted_at is null and not coalesce(u.is_anonymous,false)
     and (u.banned_until is null or u.banned_until<=statement_timestamp()))
  or not exists(select from academy.connections where src=actor and dst=peer_id and not blocked)
  or not exists(select from academy.connections where src=peer_id and dst=actor and not blocked)
  then return hidden;end if;
 if op='mute' then
  if jsonb_typeof(args->'muted') is distinct from 'boolean' then return invalid;end if;
  flag:=(args->>'muted')::boolean;
  if flag then
   insert into academy.mutes113(owner_id,peer) values(actor,peer_id) on conflict do nothing;
  else
   delete from academy.mutes113 where owner_id=actor and peer=peer_id;
  end if;
  return jsonb_build_object('muted',flag);
 end if;
 if exists(select from academy.mutes113 where (owner_id=actor and peer=peer_id)
      or (owner_id=peer_id and peer=actor)) then return hidden;end if;
 if op='send' then
  if args->>'topic' is distinct from 'age13_266' or jsonb_typeof(args->'body') is distinct from 'string'
   or coalesce(args->>'nonce','') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
   then return invalid;end if;
  tok:=(args->>'nonce')::uuid;
  msg:=btrim(regexp_replace(args->>'body',U&'[[:cntrl:]\202A-\202E\2066-\2069]',' ','g'));
  if length(msg) not between 1 and 280 then return invalid;end if;
  -- Retrying a lost response does not resend, restore a reported message,
  -- consume the send budget a second time or reuse a nonce across recipients.
  select * into line from academy.dm112 d where d.sender=actor and d.nonce=tok;
  if found then
   if line.recipient<>peer_id or line.kind<>'text' or line.body is distinct from msg then return invalid;end if;
  else
   if not academy.consume('dm112:'||actor,30,interval '1 minute') then return '{"error":"slow"}';end if;
   begin
    -- The live chat_guard135 trigger enforces content, burst and fragment rules.
    insert into academy.dm112(sender,recipient,nonce,body,kind)
    values(actor,peer_id,tok,msg,'text') on conflict(sender,nonce) do nothing;
    if not found then return invalid;end if;
   exception when raise_exception then
    if sqlerrm='Chat message blocked' then return '{"error":"blocked"}';
    elsif sqlerrm='Please try again later' then return '{"error":"slow"}';
    else raise;end if;
   end;
  end if;
 elsif op='report' then
  if coalesce(args->>'id','') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return invalid;end if;
  select * into line from academy.dm112 d where d.id=(args->>'id')::uuid
    and d.recipient=actor and d.sender=peer_id and d.kind='text' for update;
  if not found then return hidden;end if;
  if not line.reported then
   if not academy.consume('report112:'||actor,10,interval '1 hour') then return '{"error":"slow"}';end if;
   insert into academy.tickets(owner_key,nonce,topic,body)
   values(encode(sha256(convert_to('support-v1:'||actor,'UTF8')),'hex'),line.id,'chat',
    'Direct message - '||peer_name||' - '||line.sent::text||E'\n'||line.body)
   on conflict(owner_key,nonce) do nothing;
   if not found then return hidden;end if;
   update academy.dm112 set reported=true where id=line.id;
  end if;
 end if;
 update academy.dm112 set read_at=now() where sender=peer_id and recipient=actor
  and kind='text' and not reported and read_at is null;
 select jsonb_build_object('handle',peer_name,'items',coalesce(jsonb_agg(to_jsonb(q) order by q.sent,q.id),'[]'))
 into envelope from (
  select d.id,d.sender=actor as mine,d.body,d.sent from academy.dm112 d
  where d.kind='text' and not d.reported and
    ((d.sender=actor and d.recipient=peer_id) or (d.sender=peer_id and d.recipient=actor))
  order by d.sent desc,d.id desc limit 60
 ) q;
 return envelope;
end $$;
revoke all on function public.academy_friends266(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.academy_friends266(text,jsonb) to authenticated;
