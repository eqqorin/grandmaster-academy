-- Disposable PostgreSQL or PGlite only. Use a non-UTC session to check day boundaries.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts = on;
set local time zone 'America/Los_Angeles';
create schema auth;
create schema academy;
create schema academy_beta;
create role anon nologin;
create role authenticated nologin;
grant usage on schema auth,academy to authenticated;
create table auth.users (
  id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,
  is_anonymous boolean default false,banned_until timestamptz
);
create table auth.sessions(id uuid primary key,user_id uuid);
create table academy.players(id text primary key,handle text unique,created_at timestamptz);
create table academy.dashboard_admins(user_id uuid primary key);
create table academy_beta.applications(applicant uuid primary key,status text);
create function auth.jwt() returns jsonb language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true),'')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
create function public.as125(i int, sid int default null) returns void language sql as $$
  select set_config('request.jwt.claims',jsonb_build_object('sub',md5('player/'||i)::uuid,
    'session_id',md5('session/'||coalesce(sid,i))::uuid)::text,true)
$$;
create function public.player125(i int) returns text language sql immutable as $$
  select 'u:'||md5('player/'||i)::uuid::text
$$;
create function public.utc125() returns date language sql stable as $$ select (now() at time zone 'UTC')::date $$;

\ir ../supabase/migrations/202612210013_analytics115.sql
\ir ../supabase/migrations/202612210026_retention125.sql

insert into auth.users(id,email_confirmed_at)
select md5('player/'||n)::uuid,now() from generate_series(1,20) n;
insert into auth.sessions
select md5('session/'||n)::uuid,md5('player/'||n)::uuid from generate_series(1,20) n;
insert into academy.dashboard_admins values (md5('player/1')::uuid);
insert into academy.players
select player125(n),'TestHandle'||n,(utc125()-age+time '00:02') at time zone 'UTC'
from (values(1,40),(2,40),(3,31),(4,31),(5,30),(6,8),(7,7),(8,1),
  (9,41),(10,90),(11,61),(12,2),(13,3)) as x(n,age);
insert into academy_beta.applications
select md5('player/'||n)::uuid,status from (values
  (4,'accepted'),(5,'accepted'),(6,'pending'),(7,'declined')) x(n,status);
update academy.usage_window115 set started=(utc125()-60)::timestamp at time zone 'UTC';
insert into academy.usage115
  select player125(n),utc125()-ago,feature from (values
  (1,0,'watch'), -- Never count administrators.
  (2,40,'puzzles'),(2,39,'weekly'),(2,33,'weekly'),(2,10,'match'),
  (3,31,'puzzles'),(3,29,'daily'),(3,23,'lessons'),(3,2,'weekly'), -- Missed all three exact days.
  (4,31,'chat'),(4,30,'weekly'),(4,1,'match'),
  (5,30,'puzzles'),(5,23,'daily'),(5,0,'match'), -- Day 30 still open.
  (6,8,'active'),(6,1,'weekly'),
  (7,7,'active'),(7,6,'lessons'),(7,0,'chat'), -- Day 7 still open.
  (8,1,'active'),(8,0,'chat'), -- Day 1 still open.
  (9,40,'referrals'),(9,0,'daily'), -- Not observed on signup day.
  (10,90,'watch'), -- Outside the history window.
  (11,61,'active'),(11,60,'weekly'), -- Signup predates collection.
  (12,2,'practice') -- Player 13 has no observations.
  ) x(n,ago,feature);

do $$ begin
  assert not has_function_privilege('anon','public.academy_retention125(text,jsonb)','execute');
  assert not has_table_privilege('authenticated','academy.first_session125','select,insert,update,delete');
  assert (select relrowsecurity from pg_class where oid='academy.first_session125'::regclass);
end $$;
set local role authenticated;
do $$
declare r jsonb; q jsonb := '{"days":90,"group":"all"}';
begin
  perform as125(2);
  begin
    perform public.academy_retention125('report',q);
    assert false,'Member read the report';
  exception when insufficient_privilege then null; end;
  begin
    perform public.academy_retention125('track','{"feature":"completed","player":"u:other"}');
    assert false,'Client supplied a player id';
  exception when invalid_parameter_value then null; end;
  perform as125(1,2);
  begin
    perform public.academy_retention125('report',q);
    assert false,'Admin with another session read the report';
  exception when insufficient_privilege then null; end;
  perform as125(1);
  begin
    perform public.academy_retention125('report',q||'{"group":"unknown"}');
    assert false,'Unknown population accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.academy_retention125('report',q||'{"days":91}');
    assert false,'Unbounded date range accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.academy_retention125('report',q||'{"days":"7"}');
    assert false,'String date range accepted';
  exception when invalid_parameter_value then null; end;
  r:=public.academy_retention125('report',q);
  assert r @> '{"active":10,"today":4,"returning":8,"eligible1":7,"back1":3,
    "eligible7":5,"back7":3,"eligible30":3,"back30":2}',r::text;
  assert r::text not like '%TestHandle%' and r::text not like '%u:%' and
    r::text not like '%'||md5('player/4')::uuid::text||'%';
  -- Multiple return-day visits count once per player. First-day-only features disappear.
  assert r#>>'{returnFeatures,0,code}'='weekly' and jsonb_array_length(r->'returnFeatures')=5;
  assert r->'returnFeatures' @> '[{"code":"weekly","players":4},{"code":"daily","players":3},
    {"code":"chat","players":2},{"code":"lessons","players":2},{"code":"match","players":3}]',r::text;
  r:=public.academy_retention125('report',q||'{"group":"organic"}');
  assert r @> '{"active":6,"returning":4,"eligible1":3,"back1":1,"eligible7":2,
    "back7":1,"eligible30":2,"back30":1}',r::text;
  r:=public.academy_retention125('report',q||'{"group":"beta"}');
  assert r @> '{"active":2,"returning":2,"eligible1":2,"back1":1,"eligible7":2,
    "back7":1,"eligible30":1,"back30":1}',r::text;
  assert r#>'{returnFeatures,0}' @> '{"code":"match","players":2}';
  r:=public.academy_retention125('report',q||'{"group":"applicants"}');
  assert r @> '{"active":2,"returning":2,"eligible1":2,"back1":1,"eligible7":1,
    "back7":1,"eligible30":0,"back30":0}',r::text;
  r:=public.academy_retention125('report',q||'{"days":30}');
  assert r @> '{"active":9,"new":4,"eligible1":3,"back1":1,"eligible7":1,"back7":1,
    "eligible30":0,"back30":0}',r::text;
  r:=public.academy_retention125('report',q||'{"days":7}');
  assert r @> '{"active":8,"today":4,"returning":7,"eligible1":1,"back1":0,"eligible7":0}',r::text;
  assert r->'returnFeatures' @> '[{"code":"weekly","players":2},{"code":"match","players":2}]';
  r:=public.academy_retention125('report',q||'{"days":1}');
  assert r @> '{"active":4,"today":4,"returning":4}',r::text;
end $$;
reset role;

-- One example at each first-session stage. A completion remains completed if
-- another screen is subsequently visited.
update academy.usage_window115 set session_start125=now()-interval '1 hour';
insert into academy.players select player125(n),'NewPlayer'||n,now() from generate_series(14,18) n;
set local role authenticated;
do $$ declare n int;
begin
  for n in 14..18 loop
    perform as125(n);
    perform public.academy_retention125('track','{"feature":"active"}');
    if n>=15 then perform public.academy_retention125('track','{"feature":"online"}'); end if;
    if n>=16 then perform public.academy_retention125('track','{"feature":"puzzles"}'); end if;
    if n=17 then
      perform public.academy_retention125('track','{"feature":"completed"}');
      perform public.academy_retention125('track','{"feature":"online"}');
    end if;
  end loop;
  perform as125(9);
  perform public.academy_retention125('track','{"feature":"puzzles"}');
  perform as125(1);
  perform public.academy_retention125('track','{"feature":"active"}');
end $$;
reset role;
do $$ begin
  assert (select count(*)=5 from academy.first_session125);
  assert (select count(*)=1 from academy.usage115 where player=player125(17) and feature='online');
end $$;
update academy.first_session125 set last_seen=now()-interval '31 minutes' where player<>player125(18);
set local role authenticated;
do $$ declare r jsonb;
begin
  perform as125(16);
  r:=public.academy_retention125('track','{"feature":"completed"}');
  assert r @> '{"open":false}';
  perform as125(1);
  r:=public.academy_retention125('report','{"days":90,"group":"all"}');
  assert r->'session' @> '{"ongoing":1,"home":1,"browsed":1,"started":1,"completed":1}',r::text;
  assert jsonb_array_length(r->'exits')=2 and r->'exits' @>
    '[{"code":"online","stage":1,"players":1},{"code":"puzzles","stage":2,"players":1}]',r::text;
  r:=public.academy_retention125('report','{"days":90,"group":"beta"}');
  assert r->'session' @> '{"ongoing":0,"home":0,"browsed":0,"started":0,"completed":0}',r::text;
  assert r->'exits'='[]'::jsonb;
end $$;
reset role;
delete from academy.players where id=player125(17);
do $$ begin
  assert not exists(select from academy.first_session125 where player=player125(17));
end $$;
-- Old app versions still use the same daily prune and must clear session summaries too.
update academy.first_session125 set day=utc125()-90 where player=player125(14);
update academy.usage_window115 set pruned=utc125()-1;
select as125(14);
select public.academy_analytics115('track','{"feature":"active"}');
do $$ begin
  assert not exists(select from academy.first_session125 where player=player125(14));
  assert exists(select from academy.first_session125 where player=player125(15));
end $$;
rollback;
