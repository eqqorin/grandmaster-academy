-- Transactional per-player inbox. Sequence allocation happens AFTER the owner lock.
-- A reconnect cannot advance a cursor past an uncommitted earlier event.
create table gm.activity246(
 owner uuid not null references auth.users(id) on delete cascade,
 seq bigint generated always as identity,
 kind text not null check(kind in ('game','puzzle','attempt','solve','review','plan','drill','library')),
 event_key text not null,
 body jsonb not null check(jsonb_typeof(body)='object' and octet_length(body::text)<=196608),
 received timestamptz not null default now(),
 primary key(owner,seq), unique(owner,kind,event_key)
);
alter table gm.activity246 enable row level security;
revoke all on gm.activity246 from public,anon,authenticated;
create index activity246_mode on gm.activity246(owner,kind,seq desc);

create function public.academy_sync246(op text,args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); payload jsonb:=args->'data'; k text:=args->>'key';
 n bigint; batch jsonb; previous jsonb;
begin
 if me is null or not coalesce(gma_access.valid_user(),false) or
  (args->>'owner')::uuid is distinct from me then raise exception 'Account changed';end if;
 if op='pull' then
  select coalesce(jsonb_agg(x order by x.seq),'[]') into batch from
  (select seq,kind,body from gm.activity246 where owner=me and seq>coalesce((args->>'after')::bigint,0)
   and kind in ('game','puzzle','plan','drill','library') order by seq limit 16) x;
  return jsonb_build_object('rows',batch);
 elsif op='recent' then
  return jsonb_build_object('puzzles',(select count(*) from gm.activity246 where owner=me and kind='puzzle'),
    'recent',(select jsonb_agg(t order by seq desc) from (select seq,kind,received,
      case when kind='puzzle' then body->>'title' else body->>'slug' end title,
      case when kind='puzzle' then body->>'solved' else a.solved::text end solved
      from gm.activity246 e left join gm.attempts a on a.user_id=me and a.id=case when e.kind='attempt' then e.event_key::uuid end and e.kind='attempt'
      where owner=me and kind in ('puzzle','attempt') order by seq desc limit 12)t));
 end if;
 if k is null or length(k) not between 1 and 120 or jsonb_typeof(payload) is distinct from 'object'
 then raise exception 'Malformed event';end if;
 if op='game' then
  if coalesce(payload->>'type','') not in ('practice','import') or coalesce(length(payload->>'pgn'),0)=0
   or jsonb_typeof(payload->'stamp') is distinct from 'number' then raise exception 'Invalid game';end if;
  k:=md5(jsonb_build_array(payload->>'type',payload->>'pgn',payload->>'side',
      case when payload->>'type'='practice' then payload->>'stamp' end)::text);
 elsif op='puzzle' then
  if jsonb_typeof(payload->'solved') is distinct from 'boolean' or jsonb_typeof(payload->'moves') is distinct from 'array'
    or jsonb_typeof(payload->'fen') is distinct from 'string' then raise exception 'Invalid puzzle';end if;
  if k like 'legacy:%' then k:='legacy:'||md5(payload::text);end if;
 elsif op='review' then
  k:=md5(jsonb_build_array(payload->>'side',payload->>'pgn',payload->>'summary')::text);
 elsif op in ('plan','drill','library') then
  k:=md5(payload::text);
 elsif op='attempt' then
  if (payload->>'id')::uuid is distinct from k::uuid then raise exception 'Invalid attempt';end if;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(me::text,246));
 insert into gm.activity246(owner,kind,event_key,body) values(me,op,k,payload)
 on conflict(owner,kind,event_key) do nothing returning seq into n;
 if n is null then
  select body into previous from gm.activity246 where owner=me and kind=op and event_key=k;
  if previous is distinct from payload and op not in ('game','review') then raise exception 'Conflicting event';end if;
  return jsonb_build_object('ack',args->>'key');
 end if;
 if op in ('attempt','review') then
  perform public.academy_records245(op,payload);
 elsif op='solve' then
  perform public.academy_learning244('solve',payload);
  perform gm.refresh245(me);
 end if;
 return jsonb_build_object('ack',args->>'key');
end $$;
revoke all on function public.academy_sync246(text,jsonb) from public,anon;
grant execute on function public.academy_sync246(text,jsonb) to authenticated;

-- A short receipt proves whether a revision was ours after a lost HTTP response.
create table gm.saves246(
 owner uuid references auth.users(id) on delete cascade,
 ticket uuid not null, revision bigint not null, primary key(owner,ticket), unique(owner,revision)
);
alter table gm.saves246 enable row level security;
revoke all on gm.saves246 from public,anon,authenticated;
create function public.academy_save246(player uuid,ticket_id uuid,expected bigint default null,snapshot jsonb default null)
returns bigint language plpgsql security definer set search_path='' as $$
declare rev bigint;
begin
 if player is null or player is distinct from auth.uid() or not coalesce(gma_access.valid_user(),false)
 or ticket_id is null then raise exception 'Account changed';end if;
 perform pg_advisory_xact_lock(hashtextextended(player::text,246));
 select revision into rev from gm.saves246 where owner=player and ticket=ticket_id;
 if rev is not null or expected is null then return rev;end if;
 rev:=public.save_academy_v81(expected,snapshot);
 insert into gm.saves246(owner,ticket,revision) values(player,ticket_id,rev);
 return rev;
end $$;
revoke all on function public.academy_save246(uuid,uuid,bigint,jsonb) from public,anon;
grant execute on function public.academy_save246(uuid,uuid,bigint,jsonb) to authenticated;
