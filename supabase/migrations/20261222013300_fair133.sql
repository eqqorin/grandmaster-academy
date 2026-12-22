-- Apply atomically. Preserve completed scans, reports and human reviews.
-- Only the result of a fresh comparison can receive a build identifier.
-- Lock in worker order before invalidating outstanding leases and checkpoints.
lock table academy.fair_queue129 in access exclusive mode;
alter table academy.fair_checks126 add column engine_version text
  check (engine_version is null or
         (engine_version='stockfish-19.0.2-lite-single' and scanned_at is not null));

-- Leave exhausted jobs exhausted. No new jobs or network requests here.
update academy.fair_queue129 set game_version=null,selected_plies=null,counts='{}',
  total=null,done=0,claimed=false,ticket=null,ready_at=now(),
  attempt=case when attempt>=6 and ready_at<=now() then attempt else 0 end
  where ticket is not null or claimed or done<>0 or total is not null or counts<>'{}'::jsonb
     or selected_plies is not null or game_version is not null;

-- The owner may provision a single-use, short-lived synthetic smoke test.
-- Neither the client nor the dispatch role can create or list tickets.
create table academy.fair_probe133 (
  ticket uuid primary key,
  expires_at timestamptz not null
);
alter table academy.fair_probe133 enable row level security;
revoke all on academy.fair_probe133 from public,anon,authenticated,service_role;

-- Only the private, admin-authorized RPC below can read these aggregates.
-- Use server timestamps, not submitted client timings. Ignore opening plies,
-- premoves, very short formats, correspondence and time scrambles.
create or replace function academy.fair_dashboard126(bucket text, offset_rows int) returns jsonb
language sql stable security invoker set search_path='' as $$
with finished as materialized (
  select g.id,g.w,g.b,g.stamp,g.result,g.reason,g.seconds,g.inc,g.delta,
    cardinality(g.moves) plies,pw.handle wh,pb.handle bh,
    least(g.w,g.b) a,greatest(g.w,g.b) z,
    c.white_stats ws,c.black_stats bs,c.scanned_at,c.reviewed_at,
    case when c.scanned_at is null then 'stockfish-19.0.2-lite-single'
         else coalesce(c.engine_version,'legacy') end as engine
  from academy.games g
  join academy.players pw on pw.id=g.w join academy.players pb on pb.id=g.b
  left join academy.fair_checks126 c on c.game_id=g.id
  where g.rated and g.result in ('1-0','0-1','1/2-1/2')
    and g.stamp>=now()-interval '30 days' and g.w<>g.b
), pairs as (
  select a,z,count(*) meetings,
    count(*) filter(where plies<8 and reason='Resignation') early,
    count(*) filter(where plies<2 and reason='Time') abandoned,
    sum(case when w=a then delta else -delta end) swing
  from finished where stamp>=now()-interval '24 hours' group by a,z
), intervals as (
  select m.game_id,m.ply%2=1 is_white,m.ply,
    case when m.ply%2=1 then m.white_ms else m.black_ms end - 1000*f.inc remaining,
    case when lag(m.ply) over steps=m.ply-1 then
      1000*extract(epoch from m.recorded_at-lag(m.recorded_at) over steps) end ms
  from finished f join academy.fair_play_moves m on m.game_id=f.id
  where f.seconds between 90 and 86399 and f.plies>=17
  window steps as (partition by m.game_id order by m.ply)
), timing as (
  select game_id,is_white,count(*) n,round(avg(ms)) avg_ms,round(stddev_pop(ms)) spread,
    count(*)>=12 and avg(ms) between 1800 and 18000 and stddev_pop(ms)<=avg(ms)*0.12 as regular
  from intervals where ply>16 and remaining>=15000 and ms>=800 group by game_id,is_white
), samples as (
  select f.id,s.player,s.side,t.regular,t.n,t.avg_ms,t.spread,s.stats,f.engine
  from finished f cross join lateral (values (f.w,true,f.ws),(f.b,false,f.bs)) s(player,side,stats)
  left join timing t on t.game_id=f.id and t.is_white=s.side
), trends as (
  -- Keep timing summaries across all games, but compare only like engine builds.
  select player,engine,sum(count(*) filter(where regular)) over(partition by player) regular_games,
    count(*) filter(where (stats->>'checked')::int>=6) scans,
    sum((stats->>'checked')::int) checked,sum((stats->>'matched')::int) matched,
    sum((stats->>'critical')::int) critical,sum((stats->>'criticalMatched')::int) hits
  from samples group by player,engine
), reports as (
  select r.subject,count(distinct r.reporter) opponents
  from academy.fair_reports126 r join finished f on f.id=r.game_id group by r.subject
), seats as (
  select s.id,s.side,coalesce(s.regular,false) regular,
    coalesce(t.scans>=3 and t.checked>=30 and t.critical>=8 and
      t.matched>=0.90*t.checked and t.hits>=0.90*t.critical,false) strong_match,
    r.sent is not null reported,r.sent,
    jsonb_build_object('scan',s.stats,'engine',case when s.stats is not null then s.engine end,
      'reported',r.sent is not null,
      'reports',coalesce(rp.opponents,0),'samples',coalesce(s.n,0),'mean',s.avg_ms,'spread',s.spread,
      'regularGames',t.regular_games,'games',t.scans,'checked',coalesce(t.checked,0),
      'matched',coalesce(t.matched,0),'critical',coalesce(t.critical,0),'hits',coalesce(t.hits,0)) evidence
  from samples s join trends t using(player,engine)
  left join reports rp on rp.subject=s.player
  left join academy.fair_reports126 r on r.game_id=s.id and r.subject=s.player
), tagged as (
  select f.*,w.evidence we,b.evidence be,p.meetings,p.early,p.abandoned,
    case when f.w=f.a then p.swing else -p.swing end swing,
    coalesce(f.reviewed_at>=greatest(w.sent,b.sent,f.scanned_at,'-infinity'::timestamptz),false) reviewed,
    array_remove(array[
      case when w.reported then 'whiteReport' end,case when b.reported then 'blackReport' end,
      case when p.early>=3 or p.abandoned>=3 or (p.meetings>=5 and abs(p.swing)>=60) then 'pair' end,
      case when w.regular then 'whiteTiming' end,case when b.regular then 'blackTiming' end,
      case when w.strong_match and f.ws is not null then 'whiteEngine' end,
      case when b.strong_match and f.bs is not null then 'blackEngine' end
    ],null) flags
  from finished f join seats w on w.id=f.id and w.side join seats b on b.id=f.id and not b.side
  left join pairs p on f.a=p.a and f.z=p.z and f.stamp>=now()-interval '24 hours'
), queue as (
  select *,cardinality(flags)>0 and not reviewed pending,
    scanned_at is null and plies>=32 and not reviewed unscanned from tagged
), filtered as (
  select * from queue where bucket='all' or (bucket='pending' and pending)
    or (bucket='unscanned' and unscanned) or (bucket='reviewed' and reviewed)
), page as (
  select * from filtered order by pending desc,cardinality(flags) desc,stamp desc,id
    limit 12 offset offset_rows
), fast as (
  -- Rush revision counts submitted decisions. Weekly Cup reuses these runs.
  select player,'rush' kind,(started at time zone 'America/Los_Angeles')::date as day,
    id::text item,round(1000*extract(epoch from touched-started)/nullif(revision,0)) ms
  from academy.rush_runs
  where started>=now()-interval '30 days' and (ended is not null or deadline<=now())
    and score>=8 and revision>=score and touched>started
  union all
  -- Exclude one-move Sprints. Familiarity with a public puzzle can be legitimate.
  select 'u:'||r.uid::text,'sprint',r.day,p.puzzle,
    round(r.ms::numeric/((r.ply+1)/2))
  from academy_shorts.runs r join academy_shorts.posts p using(day,slot)
  where r.day>=(now() at time zone 'America/Los_Angeles')::date-29 and not r.failed
    and r.ms is not null and r.ply>=3 and r.ply=cardinality(p.line)
), unusual as (
  select p.handle,f.kind,count(*) attempts,count(distinct f.day) days,
    round(avg(f.ms)) mean,max(f.day) latest
  from fast f join academy.players p on p.id=f.player where f.ms between 1 and 799
  group by p.handle,f.kind having count(distinct f.item)>=3 and count(distinct f.day)>=2
)
select jsonb_build_object('total',count(*),'pending',count(*) filter(where pending),
  'unscanned',count(*) filter(where unscanned),'reviewed',count(*) filter(where reviewed),
  'count',(select count(*) from filtered),'puzzleCount',(select count(*) from unusual),
  'puzzles',(select coalesce(jsonb_agg(to_jsonb(u) order by u.latest desc,u.attempts desc,u.handle,u.kind),'[]'::jsonb)
    from (select * from unusual order by latest desc,attempts desc,handle,kind limit 50) u),
  'games',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'white',wh,'black',bh,
    'result',result,'reason',reason,'stamp',stamp,'plies',plies,'seconds',seconds,'inc',inc,
    'flags',flags,'reviewed',reviewed,'pending',pending,'unscanned',unscanned,
    'w',we,'b',be,'meetings',meetings,'early',early,'abandoned',abandoned,'swing',swing)
    order by pending desc,cardinality(flags) desc,stamp desc,id),'[]'::jsonb) from page))
from queue
$$;
revoke all on function academy.fair_dashboard126(text,int) from public,anon,authenticated,service_role;

create or replace function academy.fair126(op text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  who uuid:=auth.uid();
  me text:='u:'||who::text;
  gid uuid;
  g academy.games%rowtype;
  filter_key text;
  page_no int;
  seat text;
  stats jsonb;
  checked int; matched int; critical int; hits int;
begin
  if who is null or not exists(
    select from auth.users u join auth.sessions s on s.user_id=u.id
    where u.id=who and u.email_confirmed_at is not null and u.deleted_at is null
      and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
      and s.id::text=auth.jwt()->>'session_id'
  ) then raise insufficient_privilege; end if;
  if op is distinct from 'report' and not exists(
    select from academy.dashboard_admins a where a.user_id=who
  ) then raise insufficient_privilege; end if;
  if jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>600 then
    raise invalid_parameter_value;
  end if;
  if op='dashboard' then
    filter_key:=coalesce(payload->>'filter','all');
    if filter_key not in ('all','pending','reviewed','unscanned') or
       (payload-'filter'-'page')<>'{}'::jsonb or
       (payload?'page' and (jsonb_typeof(payload->'page')<>'number' or payload->>'page'!~'^[0-9]{1,5}$'))
      then raise invalid_parameter_value; end if;
    page_no:=coalesce((payload->>'page')::int,0);
    delete from academy.fair_reports126 where sent<now()-interval '30 days';
    delete from academy.fair_checks126 where greatest(scanned_at,reviewed_at)<now()-interval '30 days';
    return academy.fair_dashboard126(filter_key,page_no*12);
  end if;
  if op is null or op not in ('report','game','review','scan') or payload->>'id' is null or
     (op<>'scan' and (payload-'id')<>'{}'::jsonb) then raise invalid_parameter_value; end if;
  gid:=(payload->>'id')::uuid;
  select gm.* into g from academy.games gm
    join academy.players w on w.id=gm.w join academy.players b on b.id=gm.b
    where gm.id=gid and gm.w<>gm.b and gm.rated and gm.result in ('1-0','0-1','1/2-1/2')
      and gm.stamp>=now()-interval '30 days' and (op<>'report' or me in (gm.w,gm.b));
  if not found then raise insufficient_privilege; end if;
  if op='report' then
    if coalesce(cardinality(g.moves),0)=0 then raise insufficient_privilege; end if;
    insert into academy.fair_reports126(game_id,reporter,subject)
      values(gid,me,case when g.w=me then g.b else g.w end) on conflict do nothing;
  elsif op='game' then
    return jsonb_build_object('moves',g.moves);
  elsif op='review' then
    insert into academy.fair_checks126(game_id,reviewed_at) values(gid,clock_timestamp())
      on conflict(game_id) do update set reviewed_at=excluded.reviewed_at;
  elsif op='scan' then
    -- Accept bounded aggregates only from an active admin. Never store arbitrary
    -- commentary, positions, engine lines or browser/device identifiers.
    if payload->>'engine' is distinct from 'stockfish-19.0.2-lite-single' or
       (payload-'id'-'depth'-'white'-'black'-'engine')<>'{}'::jsonb or
       payload->'depth' is distinct from '9'::jsonb or cardinality(g.moves)<32
      then raise invalid_parameter_value; end if;
    foreach seat in array array['white','black'] loop
      stats:=payload->seat;
      if jsonb_typeof(stats) is distinct from 'object' then raise invalid_parameter_value; end if;
      if not (stats ?& array['checked','matched','critical','criticalMatched']) or
        stats-array['checked','matched','critical','criticalMatched']<>'{}'::jsonb or
        exists(select from jsonb_each(stats) where jsonb_typeof(value)<>'number' or value::text!~'^[0-9]{1,2}$')
        then raise invalid_parameter_value; end if;
      checked:=(stats->>'checked')::int;
      matched:=(stats->>'matched')::int;
      critical:=(stats->>'critical')::int;
      hits:=(stats->>'criticalMatched')::int;
      if checked>least(18,(cardinality(g.moves)+case when seat='white' then 1 else 0 end)/2-10)
         or matched>checked or critical>checked or hits>least(critical,matched)
         or critical-hits>checked-matched then raise invalid_parameter_value; end if;
    end loop;
    insert into academy.fair_checks126(game_id,scanned_at,white_stats,black_stats,engine_version)
      values(gid,clock_timestamp(),payload->'white',payload->'black',payload->>'engine')
      on conflict(game_id) do update set scanned_at=excluded.scanned_at,
        white_stats=excluded.white_stats,black_stats=excluded.black_stats,engine_version=excluded.engine_version;
  end if;
  return '{"ok":true}'::jsonb;
end $$;
revoke all on function academy.fair126(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function academy.fair126(text,jsonb) to authenticated;

-- Require the exact build on both halves of the lease. Retire the unversioned RPC.
drop function public.fair_worker129(uuid,jsonb);
create function public.fair_worker129(ticket uuid,result jsonb,engine text) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  q academy.fair_queue129%rowtype;
  record_moves text[];
  version_now text;
  entry jsonb;
  ply int;
  prev int:=20;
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
  if engine is distinct from 'stockfish-19.0.2-lite-single' then return 'false'::jsonb; end if;
  if result is null then
    delete from academy.fair_probe133 p where p.ticket=$1 and p.expires_at>clock_timestamp();
    if found then return jsonb_build_object('probe',true); end if;
  end if;
  select * into q from academy.fair_queue129 a where a.ticket=$1 and a.ready_at>now()
    and a.claimed=(result is not null) for update;
  if not found then return 'false'::jsonb; end if;
  select e.moves,g.xmin::text into record_moves,version_now from academy.fair_eligible129 e
    join academy.games g on g.id=e.id where e.id=q.game_id for share of g;
  if not found then
    delete from academy.fair_queue129 where game_id=q.game_id;
    return 'false'::jsonb;
  end if;
  if q.game_version is not null and q.game_version<>version_now then
    -- A changed game starts over. Never combine counts from different revisions.
    update academy.fair_queue129 set game_version=null,selected_plies=null,counts='{}',
      total=null,done=0,attempt=0,claimed=false,ticket=null,ready_at=now()
      where game_id=q.game_id;
    return 'false'::jsonb;
  end if;
  batch:=1;
  if result is null then
    receipt:=gen_random_uuid();
    update academy.fair_queue129 set ticket=receipt,claimed=true,game_version=version_now,
      ready_at=now()+interval '45 seconds' * (1<<least(q.attempt-1,5))
      where game_id=q.game_id;
    return jsonb_build_object('engine',engine,'plan',q.selected_plies,'moves',record_moves,'offset',q.done,'limit',batch,'receipt',receipt,
      'budget',case q.attempt when 1 then 0 when 2 then 32000 when 3 then 16000 else 8000 end);
  end if;
  -- A new worker must checkpoint its sample on the first receipt.
  if q.selected_plies is null and not (result?'plan') then raise invalid_parameter_value; end if;
  if result?'plan' then
    if q.selected_plies is not null or jsonb_typeof(result->'plan') is distinct from 'array'
       or octet_length(result::text)>680 then raise invalid_parameter_value; end if;
    q.selected_plies:='{}';
    for entry in select value from jsonb_array_elements(result->'plan') loop
      if entry::text!~'^-?[0-9]{2,3}$' then raise invalid_parameter_value; end if;
      ply:=abs(entry::text::int);
      if ply<=prev or ply>cardinality(record_moves) then raise invalid_parameter_value; end if;
      prev:=ply;
      q.selected_plies:=array_append(q.selected_plies,entry::text::smallint);
    end loop;
    result:=result-'plan';
  end if;
  if jsonb_typeof(result) is distinct from 'object' or octet_length(result::text)>400 or
     result->'depth' is distinct from '9'::jsonb or
     not (result ?& array['total','processed','white','black']) or
     result-array['depth','total','processed','white','black']<>'{}'::jsonb or
     (result->'total')::text!~'^[0-9]{1,2}$' or (result->'processed')::text!~'^[0-2]$'
    then raise invalid_parameter_value; end if;
  n:=(result->>'total')::int;
  steps:=(result->>'processed')::int;
  if (q.selected_plies is not null and cardinality(q.selected_plies)<>n) or
    n>least(36,cardinality(record_moves)-20) or n<q.done or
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
    insert into academy.fair_checks126(game_id,scanned_at,white_stats,black_stats,engine_version)
      values(q.game_id,clock_timestamp(),q.counts->'white',q.counts->'black',engine) on conflict do nothing;
    delete from academy.fair_queue129 where game_id=q.game_id;
  else
    update academy.fair_queue129 set done=q.done+steps,total=n,counts=q.counts,selected_plies=q.selected_plies,
      attempt=0,ready_at=now(),ticket=null,claimed=false where game_id=q.game_id;
    perform academy.fair_send129(q.game_id);
  end if;
  return 'true'::jsonb;
end $$;
revoke all on function public.fair_worker129(uuid,jsonb,text) from public,anon,authenticated,service_role;
grant execute on function public.fair_worker129(uuid,jsonb,text) to service_role;
notify pgrst,'reload schema';
