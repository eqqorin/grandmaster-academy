-- Disposable PostgreSQL or PGlite only. This suite creates every dependency.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts = on;
-- The client / session calendar must not decide which daily reward is due.
set local time zone 'Pacific/Kiritimati';
create schema auth;
create schema academy;
create schema academy_shorts;
create role anon nologin;
create role authenticated nologin;
grant usage on schema auth,academy to authenticated;

create table auth.users (
  id uuid primary key, email_confirmed_at timestamptz, is_anonymous boolean default false,
  deleted_at timestamptz, banned_until timestamptz
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('test115.uid',true),'')::uuid
$$;
create function public.as115(i integer) returns void language sql as $$
  select set_config('test115.uid',md5(i::text)::uuid::text,true)
$$;
create function public.player115(i integer) returns text language sql immutable as $$
  select 'u:'||md5(i::text)::uuid
$$;
create table academy.players(
  id text primary key, handle text unique, rating integer default 400, created_at timestamptz default now()
);
create table academy.connections(src text,dst text,blocked boolean default false,primary key(src,dst));
create function academy.blocked_pair(a text,b text) returns boolean language sql stable as $$
  select exists(select from academy.connections where blocked and ((src=a and dst=b) or (src=b and dst=a)))
$$;
create function academy.consume(text,integer,interval) returns boolean language sql as $$
  select current_setting('test115.limited',true) is distinct from 'yes'
$$;
create table academy.games(
  id uuid primary key default gen_random_uuid(), w text, b text, reserved text, kind text,
  rated boolean default false, seconds integer default 600, inc integer default 0,
  moves text[] default '{}', white_ms bigint, black_ms bigint, stamp timestamptz default now(),
  result text, reason text, delta integer default 0, offer text, version integer default 0
);
create table academy.rush_runs(
  id uuid primary key default gen_random_uuid(), player text, mode text, started timestamptz,
  deadline timestamptz, ended timestamptz, touched timestamptz, revision integer, score integer,
  strikes integer, seen text[], ply integer, phase text
);
create table academy.challenge_progress(
  player text primary key, elo integer, solved integer, clean integer, streak integer, last_win date,
  day date, ordinal integer, ticket uuid, seq integer, puzzle text, recent text[], path text[],
  attempts integer, assisted boolean, done boolean, earned integer
);
create table academy_shorts.runs(
  day date, slot integer, uid uuid, started timestamptz, ply integer, failed boolean, ms integer,
  primary key(day,slot,uid)
);

-- Real outcomes are tested separately. Keep the inputs to this catalogue deterministic.
create table academy.test_counts(player text primary key, referrals integer, weekly_wins integer);
create function academy.weekly_wins115(player_id text) returns integer language sql stable as $$
  select coalesce((select weekly_wins from academy.test_counts where player=player_id),0)
$$;
create function academy.referral_count115(player_id text) returns integer language sql stable as $$
  select coalesce((select referrals from academy.test_counts where player=player_id),0)
$$;
revoke all on function academy.weekly_wins115(text),academy.referral_count115(text) from public,anon,authenticated;

-- 1 unverified, 2 anonymous, 3 deleted, 4 banned, 5 missing a profile. 6+ are full members.
insert into auth.users(id,email_confirmed_at,is_anonymous,deleted_at,banned_until)
select md5(i::text)::uuid,case when i<>1 then now() end,i=2,case when i=3 then now() end,
  case when i=4 then now()+interval '1 day' end
from generate_series(1,10)i;
insert into academy.players(id,handle) select public.player115(i),'Rook'||i from generate_series(1,10)i where i<>5;

\ir ../supabase/migrations/202612210015_rewards115.sql

do $$
begin
  assert not has_function_privilege('anon','public.academy_rewards115(text,jsonb)','execute');
  assert has_function_privilege('authenticated','public.academy_rewards115(text,jsonb)','execute');
  assert (select relrowsecurity from pg_class where oid='academy.rewards115'::regclass);
  assert not has_table_privilege('anon','academy.rewards115','select,insert,update,delete');
  assert not has_table_privilege('authenticated','academy.rewards115','select,insert,update,delete');
end $$;

set local role authenticated;
do $$
declare i integer; x jsonb;
begin
  foreach i in array array[null,1,2,3,4,5,99]::integer[] loop
    perform public.as115(i);
    begin
      x:=public.academy_rewards115('checkin');
      assert x->>'error' is not null,'ineligible check-in: '||coalesce(i::text,'no user');
    exception when raise_exception or insufficient_privilege then null;
    end;
  end loop;
end $$;
reset role;
do $$ begin assert not exists(select from academy.rewards115); end $$;

-- First login and retries. The server owns identity, counters and date.
set local role authenticated;
do $$
declare x jsonb; y jsonb; it jsonb; target date:=(now() at time zone 'America/Los_Angeles')::date;
begin
  perform public.as115(6);
  x:=public.academy_rewards115('checkin');
  assert x @> '{"handle":"Rook6","fresh":true,"streak":1,"best":1,"days":1,"bonus":5,"todayXP":5,"frame":"","title":""}',x;
  assert (x->>'day')::date=target,x;
  assert jsonb_typeof(x->'items')='array' and jsonb_array_length(x->'items')>0,x;
  for it in select * from jsonb_array_elements(x->'items') loop
    assert it ?& array['id','name','kind','unlocked','group','value','goal','label'],it;
    assert it->>'id'<>'' and it->>'name'<>'' and it->>'label'<>'',it;
    assert it->>'kind' in ('title','frame') and it->>'group' in ('login','play','referral','weekly'),it;
    assert jsonb_typeof(it->'unlocked')='boolean' and jsonb_typeof(it->'value')='number' and (it->>'goal')::int>0,it;
    assert (it->>'unlocked')::boolean=(it->>'group'='login' and (it->>'goal')::int=1),it;
  end loop;
  assert (select count(distinct (a->>'kind',a->>'id'))=count(*) from jsonb_array_elements(x->'items') a);
  assert (select array_agg(distinct (a->>'goal')::int order by (a->>'goal')::int)
          from jsonb_array_elements(x->'items') a where a->>'group'='login')=array[1,3,7,14,30,60],x;
  y:=public.academy_rewards115('checkin');
  assert y=(x||'{"fresh":false}'::jsonb),'Repeated sign-in changed the reward snapshot';
  y:=public.academy_rewards115('checkin','{"handle":"Rook7","day":"2999-01-01","streak":60,"bonus":5000,"referrals":3,"weekly":1}');
  assert y=(x||'{"fresh":false}'::jsonb),y;
end $$;
reset role;

-- Advance only the previous sign-in date. All XP, streaks, unlocks and
-- high-water marks must come from the public function, even on day 60.
do $$
declare n integer; x jsonb; it jsonb; earned integer:=5;
begin
  perform public.as115(6);
  assert (select count(*)=1 from academy.rewards115);
  for n in 2..60 loop
    update academy.rewards115 set last_day=last_day-1 where player=public.player115(6);
    x:=public.academy_rewards115('checkin');
    earned:=earned+case when n%7=0 then 30 else 5 end;
    assert (x->>'streak')::int=n and (x->>'days')::int=n and (x->>'best')::int=n,x;
    assert (x->>'bonus')::int=earned and (x->>'todayXP')::int=(case when n%7=0 then 30 else 5 end),x;
    for it in select * from jsonb_array_elements(x->'items') a where a->>'group'='login' loop
      assert (it->>'unlocked')::boolean=(n>=(it->>'goal')::int),it;
    end loop;
    if n%7=0 then assert public.academy_rewards115('checkin')=(x||'{"fresh":false}'::jsonb),'duplicate weekly award'; end if;
  end loop;
  update academy.rewards115 set last_day=last_day-2 where player=public.player115(6);
  x:=public.academy_rewards115('checkin');
  assert x @> '{"streak":1,"days":61,"best":60,"todayXP":5,"bonus":505}',x;
  assert (select bool_and((a->>'unlocked')::boolean) from jsonb_array_elements(x->'items') a where a->>'group'='login'),
    'Streak interruption removed earned unlocks';
  assert public.academy_rewards115('checkin')=(x||'{"fresh":false}'::jsonb);
end $$;

-- Equipping does not sign a player in. Only the caller's earned IDs are valid,
-- even if a different handle or client-provided unlocked flags are supplied.
set local role authenticated;
do $$
declare x jsonb;
begin
  perform public.as115(7);
  assert public.academy_rewards115('show','{"handle":"Rook7"}')='{"handle":"Rook7","title":"","frame":""}'::jsonb;
  assert public.academy_rewards115('invalid')->>'error'='invalid';
  assert public.academy_rewards115('checkin','[]')->>'error'='invalid';
  assert public.academy_rewards115('checkin',jsonb_build_object('data',repeat('a',520)))->>'error'='invalid';
  assert public.academy_rewards115('equip','{"kind":"title","id":42}')->>'error'='invalid';
  assert public.academy_rewards115('equip','{"kind":"badge","id":"arrival"}')->>'error'='invalid';
  assert public.academy_rewards115('equip','{"kind":"title","id":"arrival"}')->>'error'='locked';
  assert public.academy_rewards115('equip','{"kind":"frame","id":"solar","handle":"Rook6","unlocked":true}')->>'error'='locked';
  x:=public.academy_rewards115('equip','{"kind":"frame","id":""}');
  assert x @> '{"fresh":false,"streak":0,"days":0,"todayXP":0,"bonus":0}',x;
  perform set_config('test115.limited','yes',true);
  assert public.academy_rewards115('checkin')->>'error'='slow';
  perform set_config('test115.limited','no',true);
  x:=public.academy_rewards115('checkin');
  assert x @> '{"fresh":true,"days":1,"bonus":5,"title":"","frame":""}',x;
  assert public.academy_rewards115('equip','{"kind":"title","id":"made_up"}')->>'error'='locked';
  assert public.academy_rewards115('equip','{"kind":"frame","id":"arrival"}')->>'error'='locked';
  x:=public.academy_rewards115('equip','{"kind":"title","id":"arrival","handle":"Rook6"}');
  assert x @> '{"handle":"Rook7","title":"arrival","frame":"","bonus":5,"days":1,"fresh":false}',x;
  perform public.as115(6);
  x:=public.academy_rewards115('equip','{"kind":"frame","id":"solar"}');
  assert x @> '{"handle":"Rook6","title":"","frame":"solar","bonus":505}',x;
  x:=public.academy_rewards115('equip','{"kind":"title","id":"sentinel"}');
  assert x @> '{"title":"sentinel","frame":"solar","fresh":false}',x;
end $$;
reset role;

-- A public look contains only handle, title and frame. No progress, private
-- IDs, XP, earned list, or side effects from looking at another player.
set local role authenticated;
do $$
declare x jsonb; name text;
begin
  perform public.as115(8);
  x:=public.academy_rewards115('show','{"handle":"rOoK6"}');
  assert x='{"handle":"Rook6","title":"sentinel","frame":"solar"}'::jsonb,x;
  foreach name in array array['Rook1','Rook2','Rook3','Rook4','Rook5','Missing'] loop
    assert public.academy_rewards115('show',jsonb_build_object('handle',name))->>'error'='unavailable',name;
  end loop;
end $$;
reset role;
do $$ begin assert not exists(select from academy.rewards115 where player=public.player115(8)); end $$;
insert into academy.connections values(public.player115(6),public.player115(8),true);
set local role authenticated;
do $$
declare x jsonb;
begin
  perform public.as115(8);
  assert public.academy_rewards115('show','{"handle":"Rook6"}')->>'error'='unavailable';
  perform public.as115(6);
  assert public.academy_rewards115('show','{"handle":"Rook8"}')->>'error'='unavailable';
  x:=public.academy_rewards115('equip','{"kind":"title","id":""}');
  assert x @> '{"title":"","frame":"solar"}',x;
  x:=public.academy_rewards115('equip','{"kind":"frame","id":""}');
  assert x @> '{"title":"","frame":"","bonus":505,"days":61}',x;
  perform public.as115(7);
  assert public.academy_rewards115('show','{"handle":"Rook6"}')='{"handle":"Rook6","title":"","frame":""}'::jsonb;
end $$;
reset role;

-- Referrals and weekly wins change during a single day. Refresh unlocks
-- threshold rewards without a second XP payout. Unlocks survive lower counts.
insert into academy.test_counts values(public.player115(8),0,0);
do $$
declare x jsonb; n int;
begin
  perform public.as115(8);
  for n in 0..3 loop
    update academy.test_counts set referrals=n where player=public.player115(8);
    x:=public.academy_rewards115('checkin');
    assert x @> '{"bonus":5,"days":1,"streak":1}',x;
    assert (x->>'fresh')::boolean=(n=0),x;
    assert x->'items' @> jsonb_build_array(
      jsonb_build_object('id','scout','name','Talent Scout','group','referral','kind','title',
                         'value',n,'goal',1,'unlocked',n>=1),
      jsonb_build_object('id','ambassador','name','Ambassador','group','referral','kind','title',
                         'value',n,'goal',3,'unlocked',n>=3)),x;
    if n<3 then assert public.academy_rewards115('equip','{"kind":"title","id":"ambassador"}')->>'error'='locked'; end if;
  end loop;
  x:=public.academy_rewards115('equip','{"kind":"title","id":"ambassador"}');
  assert x->>'title'='ambassador',x;
  update academy.test_counts set referrals=0 where player=public.player115(8);
  x:=public.academy_rewards115('checkin');
  assert x->>'title'='ambassador' and x->'items' @> '[
    {"id":"scout","value":0,"unlocked":true},{"id":"ambassador","value":0,"unlocked":true}]',x;
  assert public.academy_rewards115('equip','{"kind":"title","id":"scout"}')->>'title'='scout';

  perform public.as115(10);
  insert into academy.test_counts values(public.player115(10),0,0);
  for n in 0..3 loop
    update academy.test_counts set weekly_wins=n where player=public.player115(10);
    x:=public.academy_rewards115('checkin');
    assert x->'items' @> jsonb_build_array(
      jsonb_build_object('id','champion','name','Weekly Champion','group','weekly','kind','title',
                         'value',n,'goal',1,'unlocked',n>=1),
      jsonb_build_object('id','laurel','group','weekly','kind','frame','value',n,'goal',3,'unlocked',n>=3)),x;
    assert x->'items' @> '[{"id":"scout","value":0,"unlocked":false}]',x;
  end loop;
  delete from academy.test_counts where player=public.player115(10);
  x:=public.academy_rewards115('equip','{"kind":"title","id":"champion"}');
  assert x @> '{"title":"champion","days":1,"bonus":5}',x;
  x:=public.academy_rewards115('equip','{"kind":"frame","id":"laurel"}');
  assert x @> '{"title":"champion","frame":"laurel","days":1,"bonus":5}',x;
end $$;

-- Activity counts exclude other players, empty/unfinished games, active Rush
-- sessions, assisted solves and missed Shorts. A black-side win also counts.
insert into academy.games(w,b,result,moves)
select public.player115(a),public.player115(b),result,moves
from (values (9,6,'1-0','{}'::text[]),(9,6,null,'{e2e4}'),(9,6,'cancelled','{d2d4}'),
             (6,8,'1-0','{e2e4}'),(9,6,'1/2-1/2','{e2e4}'),(6,9,'1-0','{e2e4}')) g(a,b,result,moves);
insert into academy.games(w,b,result,moves)
  select public.player115(9),public.player115(6),'1-0','{e2e4,e7e5}' from generate_series(1,9);
insert into academy.challenge_progress(player,solved,clean) values(public.player115(9),20,4),(public.player115(6),100,99);
insert into academy.rush_runs(player,mode,phase,score,deadline) values
  (public.player115(9),'3','mixed',9,now()-interval '1 minute'),
  (public.player115(9),'3','mixed',12,now()+interval '1 minute'),
  (public.player115(6),'3','mixed',21,now()-interval '1 minute');
insert into academy_shorts.runs(day,slot,uid,started,failed,ms)
  select (now() at time zone 'America/Los_Angeles')::date-((i-1)/3),1+(i-1)%3,
         md5('9')::uuid,now(),i=15,case when i<>15 then 850 end from generate_series(1,15)i;

set local role authenticated;
do $$
declare x jsonb;
begin
  perform public.as115(9);
  x:=public.academy_rewards115('checkin');
  assert x->'items' @> '[
    {"id":"contender","unlocked":true,"value":11},{"id":"finisher","unlocked":false,"value":9},
    {"id":"frost","unlocked":false,"value":4},{"id":"ember","unlocked":false,"value":9},
    {"id":"shorts","unlocked":false,"value":14},{"id":"obsidian","unlocked":false,"value":11},
    {"id":"veteran","unlocked":false,"value":9}]',x;
end $$;
reset role;
insert into academy.games(w,b,result,moves) values(public.player115(6),public.player115(9),'0-1','{e2e4,e7e5}');
update academy.challenge_progress set clean=5 where player=public.player115(9);
update academy.rush_runs set ended=now() where player=public.player115(9) and score=12;
insert into academy_shorts.runs(day,slot,uid,started,failed,ms)
  values((now() at time zone 'America/Los_Angeles')::date-5,1,md5('9')::uuid,now(),false,950);
set local role authenticated;
do $$
declare x jsonb;
begin
  perform public.as115(9);
  x:=public.academy_rewards115('checkin');
  assert x @> '{"days":1,"bonus":5,"fresh":false}',x;
  assert x->'items' @> '[
    {"id":"finisher","unlocked":true,"value":10},{"id":"frost","unlocked":true,"value":5},
    {"id":"ember","unlocked":true,"value":12},{"id":"shorts","unlocked":true,"value":15}]',x;
end $$;
reset role;
insert into academy.games(w,b,result,moves)
  select public.player115(9),public.player115(6),'1-0','{e2e4,e7e5}' from generate_series(1,90);
do $$
declare x jsonb;
begin
  perform public.as115(9);
  x:=public.academy_rewards115('checkin');
  assert x->'items' @> '[
    {"id":"obsidian","unlocked":true,"value":102},{"id":"veteran","unlocked":true,"value":100}]',x;
  delete from academy.players where id=public.player115(9);
  assert not exists(select from academy.rewards115 where player=public.player115(9));
end $$;

rollback;
