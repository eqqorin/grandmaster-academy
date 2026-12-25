-- Run only in the disposable CI database. No live users, sessions or moves.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts = on;
set local time zone 'America/Los_Angeles';
create schema auth;
create schema academy;
create schema academy_shorts;
create role anon nologin;
create role authenticated nologin;
grant usage on schema auth,academy to authenticated;
create table auth.users (
  id uuid primary key, email_confirmed_at timestamptz, deleted_at timestamptz,
  is_anonymous boolean default false, banned_until timestamptz
);
create table auth.sessions(id uuid primary key, user_id uuid);
create table academy.dashboard_admins(user_id uuid primary key);
create table academy.players(id text primary key, handle text unique, rating int default 800);
create table academy.games (
  id uuid primary key, w text, b text, rated boolean, result text, reason text,
  stamp timestamptz, moves text[], seconds int, inc int, delta int
);
create table academy.fair_play_moves (
  game_id uuid, ply int, recorded_at timestamptz, white_ms bigint, black_ms bigint,
  primary key(game_id,ply)
);
create table academy.rush_runs (
  id uuid primary key, player text, started timestamptz, touched timestamptz,
  ended timestamptz, deadline timestamptz, score int, revision int, mode text, phase text
);
create table academy_shorts.posts (
  day date, slot int, puzzle text, line text[], primary key(day,slot)
);
create table academy_shorts.runs (
  uid uuid, day date, slot int, ply int, failed boolean, ms int, primary key(uid,day,slot)
);
create function auth.jwt() returns jsonb language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true),'')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
create function public.as126(n int, sid int default null) returns void language sql as $$
  select set_config('request.jwt.claims',jsonb_build_object('sub',md5('member/'||n)::uuid,
    'session_id',md5('session/'||coalesce(sid,n))::uuid)::text,true)
$$;
create function public.player126(n int) returns text language sql immutable as $$
  select 'u:'||md5('member/'||n)::uuid::text
$$;
create function public.game126(n int) returns jsonb language sql immutable as $$
  select jsonb_build_object('id',md5('game/'||n)::uuid)
$$;
create function public.row126(data jsonb,n int) returns jsonb language sql immutable as $$
  select g from jsonb_array_elements(data->'games') as items(g) where g @> game126(n)
$$;
create function public.denied126(op text,args jsonb) returns void language plpgsql as $$
begin
  perform public.academy_fair126(op,args);
  raise exception 'Unauthorized % succeeded',op;
exception when insufficient_privilege then null;
end $$;

\ir ../supabase/migrations/202612210027_fair126.sql

insert into auth.users(id,email_confirmed_at)
select md5('member/'||i)::uuid,now()-interval '60 days' from generate_series(1,19) i;
insert into auth.sessions
select md5('session/'||i)::uuid,md5('member/'||i)::uuid from generate_series(1,19) i;
insert into academy.players(id,handle)
select player126(i),'Member'||i from generate_series(1,19) i;
insert into academy.dashboard_admins
select md5('member/'||i)::uuid from (values (1),(16),(17),(18),(19)) x(i);
update auth.users set email_confirmed_at=null where id=md5('member/16')::uuid;
update auth.users set is_anonymous=true where id=md5('member/17')::uuid;
update auth.users set deleted_at=now() where id=md5('member/18')::uuid;
update auth.users set banned_until=now()+interval '1 day' where id=md5('member/19')::uuid;

-- 1 is reportable, 2 casual, 3 in progress, 4 too old. 5–7 are the same
-- pair with early resignations. 8 has regular clocks. 9–11 have a common
-- white player and different opponents. 12 has no moves. 13 is a control.
-- 14 and 15 have regular timestamps in bullet and in a time scramble.
with line(m) as (values ('{d2d4,d7d5,c2c4,e7e6,b1c3,g8f6,c1g5,f8e7,e2e3,e8g8,
 g1f3,h7h6,g5h4,b7b6,c4d5,f6d5,h4e7,d8e7,c3d5,e6d5,a1c1,c8e6,d1a4,c7c5,
 a4a3,f8c8,f1b5,a7a6,d4c5,b6c5,e1g1,a8a7,b5e2,b8d7,f3d4,e7f8,d4e6,f7e6,
 e3e4,d5d4,f2f4,f8e7,e4e5,c8b8,e2c4,g8h8,a3h3,d7f8,b2b3,a6a5,f4f5,e6f5,
 f1f5,f8h7,c1f1,e7d8,h3g3,a7e7,h2h4,b8b7,e5e6,b7c7,g3e5,d8e8,f5f7}'::text[]))
insert into academy.games
select md5('game/'||n)::uuid,player126(a),player126(b),n<>2,
  case when n<>3 then '1-0' end,case when n=12 then 'Time' when n<>3 then 'Resignation' end,
  now()-case when n=4 then interval '31 days' else n*interval '30 minutes' end,
  m[1:plies],case when n=14 then 60 else 300 end,0,8
from line cross join (values
  (1,2,3,21),(2,2,3,55),(3,2,3,55),(4,2,3,55),
  (5,4,5,3),(6,4,5,5),(7,4,5,7),(8,6,7,55),
  (9,8,9,55),(10,8,10,57),(11,8,11,59),(12,2,3,0),(13,3,6,21),
  (14,2,11,55),(15,3,9,55)
) f(n,a,b,plies);
insert into academy.fair_play_moves
select g.id,k,g.stamp-(cardinality(g.moves)-k)*interval '3 seconds',
  case when g.id=md5('game/15')::uuid then 12000 else 300000-((k+1)/2)*3000 end,
  case when g.id=md5('game/15')::uuid then 12000 else 300000-(k/2)*3000 end
from academy.games g cross join lateral generate_series(1,cardinality(g.moves)) k
where g.id in (md5('game/8')::uuid,md5('game/14')::uuid,md5('game/15')::uuid);

-- Repeat quick runs across days. Member13 has only one quick run.
insert into academy.rush_runs
select md5('rush/'||p||'/'||n)::uuid,player126(p),t,t+elapsed,t+elapsed,
  t+interval '3 minutes',12,18,'3','mixed'
from (select p,n,now()-n*interval '1 day' as t,
  case when p=12 or n=1 then interval '8 seconds' else interval '90 seconds' end elapsed
  from (values (12),(13)) f(p) cross join generate_series(1,3) n) r;
-- Three different two-decision puzzles. The second solver has a miss.
insert into academy_shorts.posts
select current_date-n,1,'Puzzle'||n,'{d2d4,d7d5,c2c4}'::text[] from generate_series(1,3) n;
insert into academy_shorts.runs
select md5('member/'||p)::uuid,day,slot,case when miss then 0 else 3 end,
  miss,case when not miss then 900 end
from (select p,day,slot,p=15 and day=current_date-1 as miss
  from academy_shorts.posts cross join (values(14),(15)) f(p)) r;

do $$ begin
  assert not has_function_privilege('anon','public.academy_fair126(text,jsonb)','execute');
  assert not has_function_privilege('authenticated','academy.fair_dashboard126(text,int)','execute');
  assert not has_table_privilege('authenticated','academy.fair_reports126','select,insert,update,delete');
  assert not has_table_privilege('authenticated','academy.fair_checks126','select,insert,update,delete');
  assert (select bool_and(relrowsecurity) from pg_class where oid in
    ('academy.fair_reports126'::regclass,'academy.fair_checks126'::regclass));
end $$;
set local role authenticated;
do $$
declare
  d jsonb; r jsonb; i int; before_count int;
  strong jsonb:='{"checked":12,"matched":12,"critical":6,"criticalMatched":6}';
  normal jsonb:='{"checked":12,"matched":5,"critical":6,"criticalMatched":2}';
  scan jsonb:=jsonb_build_object('white',strong,'black',normal,'depth',9);
begin
  perform denied126('dashboard','{}');
  perform as126(1,2);
  perform denied126('dashboard','{}');
  for i in 16..19 loop
    perform as126(i);
    perform denied126('dashboard','{}');
  end loop;
  perform as126(2);
  perform denied126('dashboard','{}');
  perform denied126('game',game126(1));
  perform denied126('scan',game126(9)||scan);
  perform denied126('review',game126(1));
  foreach i in array array[2,3,4,8,12] loop
    perform denied126('report',game126(i));
  end loop;
  perform as126(1);
  perform denied126('game',game126(3));
  perform denied126('review',game126(2));
  assert jsonb_array_length(public.academy_fair126('game',game126(9))->'moves')=55;
  d:=public.academy_fair126('dashboard','{}');
  assert d @> '{"total":12,"pending":4,"puzzleCount":2}',d::text;
  assert d::text not like '%u:%' and d::text not like '%'||md5('member/2')::uuid::text||'%';
  assert row126(d,2) is null and row126(d,3) is null and row126(d,4) is null;
  assert row126(d,8)->'flags' @> '["whiteTiming","blackTiming"]','Regular clock pattern missed';
  for i in 5..7 loop
    assert row126(d,i) @> '{"flags":["pair"],"early":3}','Repeated early resignations missed';
  end loop;
  for i in 13..15 loop
    assert jsonb_array_length(row126(d,i)->'flags')=0,'Control match flagged';
  end loop;
  assert d->'puzzles' @> '[{"handle":"Member12","kind":"rush"},{"handle":"Member14","kind":"sprint"}]',d::text;
  assert not (d->'puzzles' @> '[{"handle":"Member13"}]' or d->'puzzles' @> '[{"handle":"Member15"}]');

  -- Only participants can report. A second submission produces the same
  -- acknowledgement and leaves the match in the queue only once.
  before_count:=(d->>'pending')::int;
  perform as126(2);
  for i in 1..2 loop
    r:=public.academy_fair126('report',game126(1));
    assert r='{"ok":true}'::jsonb,r::text;
  end loop;
  perform as126(1);
  d:=public.academy_fair126('dashboard','{}');
  assert (d->>'pending')::int=before_count+1,d::text;
  assert row126(d,1)->'flags'='["blackReport"]'::jsonb;
  assert row126(d,1)->'b' @> '{"reports":1,"reported":true}';
  assert row126(d,1) @> '{"reviewed":false,"white":"Member2","black":"Member3"}';
  perform public.academy_fair126('review',game126(1));
  d:=public.academy_fair126('dashboard','{}');
  assert row126(d,1) @> '{"reviewed":true}' and row126(d,8) @> '{"reviewed":false}';
  assert (d->>'pending')::int=before_count;
  perform as126(2);
  perform public.academy_fair126('report',game126(1));
  perform as126(1);
  r:=public.academy_fair126('dashboard','{"filter":"reviewed"}');
  assert r->>'count'='1' and row126(r,1) @> '{"reviewed":true}';
  r:=public.academy_fair126('dashboard','{"filter":"pending","page":1}');
  assert (r->>'count')::int=before_count and r->'games'='[]'::jsonb;

  before_count:=(d->>'unscanned')::int;
  begin
    perform public.academy_fair126('scan',game126(9)||jsonb_set(scan,'{white,matched}','13'));
    assert false,'More matches than checked positions accepted';
  exception when invalid_parameter_value then null; end;
  begin
    perform public.academy_fair126('scan',game126(1)||scan);
    assert false,'Too few plies accepted';
  exception when invalid_parameter_value then null; end;
  for i in 9..11 loop
    perform public.academy_fair126('scan',game126(i)||scan);
    d:=public.academy_fair126('dashboard','{}');
    assert (d->>'unscanned')::int=before_count-(i-8);
    if i<11 then
      assert jsonb_array_length(row126(d,i)->'flags')=0,'Too little history for a repeat signal';
    end if;
  end loop;
  assert row126(d,11)->'flags'='["whiteEngine"]'::jsonb,'Repeated engine agreement missed';
  assert row126(d,11)->'w' @> '{"games":3,"checked":36,"matched":36,"critical":18,"hits":18}';
end $$;
reset role;
do $$ begin
  assert (select count(*)=1 from academy.fair_reports126);
  assert (select count(*)=15 and bool_and(delta=8) from academy.games);
  assert (select count(*)=19 and bool_and(rating=800) from academy.players);
  assert (select count(*)=1 from auth.users where banned_until is not null);
  assert (select count(*)=6 and bool_and(score=12) from academy.rush_runs);
  assert (select count(ms)=5 and bool_and(ms=900) from academy_shorts.runs);
end $$;
\ir server130.sql
\ir fair133.sql
rollback;

\ir handoff280.sql
