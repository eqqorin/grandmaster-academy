-- Private, restartable post-game comparisons. No player or rating changes.
create table academy.fair_queue129(
  game_id uuid primary key references academy.games(id) on delete cascade,
  queued_at timestamptz not null default now(),
  ready_at timestamptz not null default now(),
  attempt int not null default 0,
  ticket uuid unique,
  claimed boolean not null default false,
  done int not null default 0 check(done between 0 and 36),
  total int check(total between 0 and 36),
  counts jsonb not null default '{}'
);
alter table academy.fair_queue129 enable row level security;
revoke all on academy.fair_queue129 from public,anon,authenticated,service_role;

create view academy.fair_eligible129 with(security_invoker=true) as
select g.id,g.moves,g.stamp from academy.games g
join academy.players w on w.id=g.w join academy.players b on b.id=g.b
where g.rated and g.result in ('1-0','0-1','1/2-1/2') and g.w<>g.b
  and g.stamp>=now()-interval '30 days' and cardinality(g.moves) between 32 and 600
  and not exists(select from academy.fair_checks126 c where c.game_id=g.id);
revoke all on academy.fair_eligible129 from public,anon,authenticated,service_role;

-- Only an expiring, single-use dispatch ticket goes to pg_net. The worker
-- uses its own server credentials and exchanges the ticket for a new receipt.
create function academy.fair_send129(gid uuid) returns void
language plpgsql set search_path='' as $$
declare
  nonce uuid;
begin
  update academy.fair_queue129 set ticket=gen_random_uuid(),claimed=false,
    attempt=attempt+1, ready_at=now()+interval '45 seconds' * (1<<least(attempt,5))
    where game_id=gid and ready_at<=now() and attempt<6 returning ticket into nonce;
  if not found then return; end if;
  perform net.http_post(
    url:='https://oernkxmknkwxsiibtqbn.supabase.co/functions/v1/academy-fair-worker129',
    headers:=jsonb_build_object('Content-Type','application/json','x-academy-dispatch',nonce),
    body:='{}'::jsonb,timeout_milliseconds:=25000);
end $$;
revoke all on function academy.fair_send129(uuid) from public,anon,authenticated,service_role;

create function academy.fair_tick129() returns void
language plpgsql set search_path='' as $$
declare
  gid uuid;
begin
  delete from academy.fair_queue129 q
    where not exists(select from academy.fair_eligible129 e where e.id=q.game_id);
  insert into academy.fair_queue129(game_id)
    select e.id from academy.fair_eligible129 e
    where not exists(select from academy.fair_queue129 q where q.game_id=e.id)
    order by e.stamp,e.id limit 12 on conflict do nothing;
  for gid in select q.game_id from academy.fair_queue129 q
    where q.ready_at<=now() and q.attempt<6 order by q.ready_at,q.queued_at limit 3 for update skip locked
  loop
    perform academy.fair_send129(gid);
  end loop;
end $$;
revoke all on function academy.fair_tick129() from public,anon,authenticated,service_role;

create function public.fair_worker129(ticket uuid,result jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  q academy.fair_queue129%rowtype;
  record_moves text[];
  receipt uuid;
  batch int;
  n int;
  steps int;
  seat text;
  stats jsonb;
  k text;
  merged jsonb;
  checked int; matched int; critical int; hits int;
begin
  select * into q from academy.fair_queue129 a where a.ticket=$1 and a.ready_at>now()
    and a.claimed=(result is not null) for update;
  if not found then return 'false'::jsonb; end if;
  select e.moves into record_moves from academy.fair_eligible129 e where e.id=q.game_id;
  if not found then
    delete from academy.fair_queue129 where game_id=q.game_id;
    return 'false'::jsonb;
  end if;
  batch:=1;
  if result is null then
    receipt:=gen_random_uuid();
    update academy.fair_queue129 set ticket=receipt,claimed=true,
      ready_at=now()+interval '45 seconds' * (1<<least(q.attempt-1,5))
      where game_id=q.game_id;
    return jsonb_build_object('moves',record_moves,'offset',q.done,'limit',batch,'receipt',receipt,
      'budget',case q.attempt when 1 then 0 when 2 then 32000 when 3 then 16000 else 8000 end);
  end if;
  if jsonb_typeof(result) is distinct from 'object' or octet_length(result::text)>400 or
     result->'depth' is distinct from '9'::jsonb or
     not (result ?& array['total','processed','white','black']) or
     result-array['depth','total','processed','white','black']<>'{}'::jsonb or
     (result->'total')::text!~'^[0-9]{1,2}$' or (result->'processed')::text!~'^[0-2]$'
    then raise invalid_parameter_value; end if;
  n:=(result->>'total')::int;
  steps:=(result->>'processed')::int;
  if n>least(36,cardinality(record_moves)-20) or n<q.done or
    (q.total is not null and q.total<>n) or steps<>least(batch,n-q.done)
    then raise invalid_parameter_value; end if;
  foreach seat in array array['white','black'] loop
    stats:=result->seat;
    if jsonb_typeof(stats) is distinct from 'object' or
       not(stats ?& array['checked','matched','critical','criticalMatched']) or
       stats-array['checked','matched','critical','criticalMatched']<>'{}'::jsonb or
       exists(select from jsonb_each(stats) where value::text!~'^[0-2]$')
      then raise invalid_parameter_value; end if;
    checked:=(stats->>'checked')::int;
    matched:=(stats->>'matched')::int;
    critical:=(stats->>'critical')::int;
    hits:=(stats->>'criticalMatched')::int;
    if matched>checked or critical>checked or hits>least(critical,matched) or critical-hits>checked-matched
      then raise invalid_parameter_value; end if;
    merged:='{}'::jsonb;
    foreach k in array array['checked','matched','critical','criticalMatched'] loop
      merged:=merged||jsonb_build_object(k,coalesce((q.counts->seat->>k)::int,0)+(stats->>k)::int);
    end loop;
    if (merged->>'checked')::int>least(18,(cardinality(record_moves)+case when seat='white' then 1 else 0 end)/2-10)
      then raise invalid_parameter_value; end if;
    q.counts:=q.counts||jsonb_build_object(seat,merged);
  end loop;
  if (result->'white'->>'checked')::int+(result->'black'->>'checked')::int>steps
    then raise invalid_parameter_value; end if;
  if q.done+steps=n then
    insert into academy.fair_checks126(game_id,scanned_at,white_stats,black_stats)
      values(q.game_id,clock_timestamp(),q.counts->'white',q.counts->'black') on conflict do nothing;
    delete from academy.fair_queue129 where game_id=q.game_id;
  else
    update academy.fair_queue129 set done=q.done+steps,total=n,counts=q.counts,
      attempt=0,ready_at=now(),ticket=null,claimed=false where game_id=q.game_id;
    perform academy.fair_send129(q.game_id);
  end if;
  return 'true'::jsonb;
end $$;
revoke all on function public.fair_worker129(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.fair_worker129(uuid,jsonb) to service_role;
notify pgrst,'reload schema';
