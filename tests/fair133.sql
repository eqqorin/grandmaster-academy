-- Include only in the existing tests/fair126.sql disposable transaction.
-- Use a synthetic unfinished legacy scan and a distinct unused dispatch.
insert into academy.fair_queue129
  (game_id,ticket,ready_at,attempt,claimed,done,total,counts,selected_plies,game_version)
values
  (md5('game/14')::uuid,md5('old/receipt')::uuid,now()+interval '45 seconds',1,true,1,2,
   '{"white":{"checked":1,"matched":1,"critical":1,"criticalMatched":1}}','{21,-22}','old'),
  (md5('game/15')::uuid,md5('old/ticket')::uuid,now()+interval '45 seconds',1,false,0,null,
   '{}',null,null);
create temporary table history133 as table academy.fair_checks126;

\ir ../supabase/migrations/20261222013300_fair133.sql

do $$
declare
  role_name text;
  endpoint text:='public.fair_worker129(uuid,jsonb,text)';
begin
  assert to_regprocedure('public.fair_worker129(uuid,jsonb)') is null;
  assert has_function_privilege('service_role',endpoint,'execute');
  assert not has_function_privilege('anon',endpoint,'execute');
  assert not has_function_privilege('authenticated',endpoint,'execute');
  assert (select relrowsecurity from pg_class where oid='academy.fair_probe133'::regclass);
  foreach role_name in array array['anon','authenticated','service_role'] loop
    assert not has_table_privilege(role_name,'academy.fair_probe133','select,insert,update,delete');
    assert not has_function_privilege(role_name,'academy.fair_dashboard126(text,int)','execute');
  end loop;
  assert not exists(select from academy.fair_probe133);
  assert (select count(*)=2 and bool_and(ticket is null and not claimed and done=0
    and total is null and counts='{}' and selected_plies is null and game_version is null)
    from academy.fair_queue129);
  assert (select count(*)=0 from history133 h full join academy.fair_checks126 c using(game_id)
    where to_jsonb(h) is distinct from (to_jsonb(c)-'engine_version') or c.engine_version is not null);
  assert (select count(*)=1 from academy.fair_reports126);
end $$;

-- Only the database owner creates probes. Never return a game or receipt.
insert into academy.fair_probe133 values
  (md5('probe/live')::uuid,clock_timestamp()+interval '10 minutes'),
  (md5('probe/expired')::uuid,clock_timestamp()-interval '1 minute');
set local role service_role;
do $$
declare
  live uuid:=md5('probe/live')::uuid;
  build text:='stockfish-19.0.2-lite-single';
begin
  assert public.fair_worker129(live,null,'old')='false';
  assert public.fair_worker129(live,null,null)='false';
  assert public.fair_worker129(live,'{}',build)='false';
  assert public.fair_worker129(md5('probe/expired')::uuid,null,build)='false';
  assert public.fair_worker129(ticket=>live,result=>null,engine=>build)='{"probe":true}';
  assert public.fair_worker129(live,null,build)='false';
  assert public.fair_worker129(md5('old/receipt')::uuid,'{}',build)='false';
  assert public.fair_worker129(md5('old/ticket')::uuid,null,build)='false';
end $$;
reset role;

-- Both claim and checkpoint require the same version. A rejected version
-- must not consume a valid ticket or receipt. HTTP remains stubbed by server130.
do $$
declare
  gid uuid:=md5('game/14')::uuid;
  build text:='stockfish-19.0.2-lite-single';
  token uuid;
  job jsonb;
  no_hits jsonb:='{"checked":0,"matched":0,"critical":0,"criticalMatched":0}';
  counts jsonb:='{"checked":1,"matched":0,"critical":1,"criticalMatched":0}';
  payload jsonb;
begin
  assert not exists(select from academy.fair_probe133 where ticket=md5('probe/live')::uuid);
  perform academy.fair_send129(gid);
  select ticket into token from academy.fair_queue129 where game_id=gid;
  assert public.fair_worker129(token,null,'old')='false';
  job:=public.fair_worker129(token,null,build);
  assert job->>'engine'=build and job->>'offset'='0' and job->'plan'='null' and job->>'limit'='1';
  token:=(job->>'receipt')::uuid;
  payload:=jsonb_build_object('depth',9,'processed',1,'total',2,'white',counts,'black',no_hits);
  begin
    perform public.fair_worker129(token,payload,build);
    raise exception 'Missing plan accepted';
  exception when invalid_parameter_value then null;end;
  payload:=payload||'{"plan":[21,-22]}'::jsonb;
  assert public.fair_worker129(token,payload,'old')='false';
  assert public.fair_worker129(token,payload,build)='true';
  assert public.fair_worker129(token,payload,build)='false';
  select ticket into token from academy.fair_queue129 where game_id=gid;
  job:=public.fair_worker129(token,null,build);
  assert job->>'offset'='1' and job->'plan'='[21,-22]';
  token:=(job->>'receipt')::uuid;
  payload:=jsonb_build_object('depth',9,'processed',1,'total',2,'white',no_hits,'black',counts);
  assert public.fair_worker129(token,payload,null)='false';
  assert public.fair_worker129(token,payload,build)='true';
  assert exists(select from academy.fair_checks126 where game_id=gid and
    engine_version=build and white_stats=counts and black_stats=counts);
  assert not exists(select from academy.fair_queue129 where game_id=gid);
end $$;

-- Three fresh scans by the same white player as legacy games 9-11.
-- A single new comparison cannot inherit an older engine's trend.
insert into academy.games(id,w,b,rated,result,reason,stamp,moves,seconds,inc,delta)
select md5('game/'||n)::uuid,g.w,player126(n-89),true,g.result,g.reason,
  now()-n*interval '1 second',g.moves,g.seconds,g.inc,g.delta
from academy.games g cross join generate_series(101,103) n where g.id=md5('game/9')::uuid;
set local role authenticated;
do $$
declare
  build text:='stockfish-19.0.2-lite-single';
  strong jsonb:='{"checked":12,"matched":12,"critical":6,"criticalMatched":6}';
  empty_stats jsonb:='{"checked":0,"matched":0,"critical":0,"criticalMatched":0}';
  scan jsonb:=jsonb_build_object('depth',9,'white',strong,'black',empty_stats);
  d jsonb;
  n int;
begin
  perform as126(2);
  perform denied126('scan',game126(101)||scan||jsonb_build_object('engine',build));
  perform as126(1);
  begin
    perform public.academy_fair126('scan',game126(101)||scan);
    raise exception 'Untagged manual scan accepted';
  exception when invalid_parameter_value then null;end;
  begin
    perform academy.fair126('scan',game126(101)||scan||'{"engine":"old"}'::jsonb);
    raise exception 'Legacy manual scan accepted';
  exception when invalid_parameter_value then null;end;
  for n in 101..103 loop
    assert public.academy_fair126('scan',game126(n)||scan||jsonb_build_object('engine',build))='{"ok":true}';
    d:=public.academy_fair126('dashboard','{}');
    assert row126(d,n)->'w'->>'engine'=build;
    assert (row126(d,n)->'w'->>'games')::int=n-100;
    assert (row126(d,n)->'w'->>'checked')::int=12*(n-100);
    assert (row126(d,n)->'flags' ? 'whiteEngine')=(n=103);
    assert row126(d,9)->'w' @> '{"engine":"legacy","games":3,"checked":36}';
    assert row126(d,9)->'flags' ? 'whiteEngine';
    assert row126(d,8)->'flags' @> '["whiteTiming","blackTiming"]';
  end loop;
  d:=public.academy_fair126('dashboard','{"filter":"reviewed"}');
  assert row126(d,1) @> '{"reviewed":true,"flags":["blackReport"]}';
  perform public.academy_fair126('review',game126(103));
end $$;
reset role;
do $$begin
  assert (select bool_and(delta=8) from academy.games);
  assert (select bool_and(rating=800) from academy.players);
  assert (select count(*)=1 from auth.users where banned_until is not null);
  assert (select count(*)=1 from academy.fair_reports126);
  assert exists(select from academy.fair_checks126 where game_id=md5('game/103')::uuid
                and reviewed_at is not null and engine_version='stockfish-19.0.2-lite-single');
end $$;
