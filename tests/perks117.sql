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
create table public.academy_progress(owner uuid primary key, payload jsonb);
create table academy_shorts.posts(day date, slot int, primary key(day,slot));
-- An existing member should retain their v115 streak, XP and title.
select public.as115(6);
select public.academy_rewards115('checkin')->>'bonus';
select public.academy_rewards115('equip','{"kind":"title","id":"arrival"}')->>'title';

\ir ../supabase/migrations/202612210016_perks117.sql

set local role authenticated;
do $$
declare x jsonb; y jsonb; n integer; i integer; target date:=(now() at time zone 'America/Los_Angeles')::date;
begin
  assert not has_function_privilege('anon','public.academy_rewards115(text,jsonb)','execute');
  assert not has_table_privilege('authenticated','academy.rewards115','select,insert,update,delete');
  foreach i in array array[1,2,3,4,5,99] loop
    perform public.as115(i);
    x:=public.academy_rewards115('chest',jsonb_build_object('day',target));
    assert x->>'error'='unavailable',x;
  end loop;
  perform public.as115(6);
  x:=public.academy_rewards115('checkin');
  assert x @> '{"handle":"Rook6","title":"arrival","bonus":5,"streak":1,"fresh":false,
    "chest":{"opened":false,"xp":0,"count":0,"prize":""},
    "youtube":{"today":"none","current":0,"best":0},"level":1}',x;
  assert jsonb_array_length(x->'items')=29;
  assert public.academy_rewards115('equip','{"kind":"title","id":"oracle"}')->>'error'='locked';
  assert public.academy_rewards115('equip','{"kind":"frame","id":"diamond117","level":100}')->>'error'='locked';
  assert public.academy_rewards115('chest',jsonb_build_object('day',target-1))->>'error'='refresh';
  assert public.academy_rewards115('chest',jsonb_build_object('day',target+1))->>'error'='refresh';
  assert public.academy_rewards115('chest',jsonb_build_object('day',target,'prize','oracle','xp',10000))->>'error'='refresh';
  assert public.academy_rewards115('checkin')=x;
  y:=public.academy_rewards115('chest',jsonb_build_object('day',target));
  n:=(y#>>'{chest,xp}')::integer;
  assert y @> '{"chest":{"opened":true,"count":1},"streak":1,"todayXP":5,"title":"arrival"}',y;
  assert n in (5,10,15,25,50) and (y->>'bonus')::int=n+5;
  assert public.academy_rewards115('chest',jsonb_build_object('day',target))=y;
  assert public.academy_rewards115('checkin')=y;
  perform public.as115(7);
  assert public.academy_rewards115('show','{"handle":"Rook6"}')='{"handle":"Rook6","title":"arrival","frame":""}'::jsonb;
  assert public.academy_rewards115('chest',jsonb_build_object('day',target))->>'error'='refresh';
  assert public.academy_rewards115('checkin') @> '{"bonus":5,"chest":{"opened":false,"count":0}}';
end $$;
reset role;

-- Simulate 35 days by advancing the prior claim. The award pool cannot repeat.
do $$
declare x jsonb; target date:=(now() at time zone 'America/Los_Angeles')::date;
  n integer; seen text[]='{}'; prize text; earned int=0;
begin
  perform public.as115(8);
  for n in 1..35 loop
    update academy.rewards115 set last_day=last_day-1,chest_day=chest_day-1 where player=public.player115(8);
    x:=public.academy_rewards115('checkin');
    earned:=earned+case when n%7=0 then 30 else 5 end;
    assert (x->>'bonus')::int=earned and x @> '{"chest":{"opened":false,"xp":0,"prize":""}}',x;
    x:=public.academy_rewards115('chest',jsonb_build_object('day',target));
    assert (x#>>'{chest,count}')::int=n and (x#>>'{chest,xp}')::int in (5,10,15,25,50);
    earned:=earned+(x#>>'{chest,xp}')::int;
    assert (x->>'bonus')::int=earned,x;
    prize:=x#>>'{chest,prize}';
    if n%7=0 and cardinality(seen)<4 then assert prize<>''; end if;
    if prize<>'' then
      assert prize<>all(seen);
      seen:=array_append(seen,prize);
      assert exists(select from jsonb_array_elements(x->'items') a where
        a->>'id'=prize and a @> '{"unlocked":true,"group":"chest"}');
    end if;
    assert public.academy_rewards115('chest',jsonb_build_object('day',target))=x;
  end loop;
  assert cardinality(seen)=4;
  assert public.academy_rewards115('equip','{"kind":"title","id":"oracle"}')->>'title'='oracle';
  assert public.academy_rewards115('equip','{"kind":"frame","id":"jade"}')->>'frame'='jade';
end $$;

-- Best/current streaks use published Pacific days, not the number of runs.
do $$
declare target date:=(now() at time zone 'America/Los_Angeles')::date; x jsonb;
begin
  perform public.as115(9);
  insert into academy_shorts.posts select target-i,s from generate_series(0,32)i cross join generate_series(1,3)s where i<>2;
  insert into academy_shorts.runs(day,slot,uid,failed,ms)
    select day,slot,auth.uid(),false,700 from academy_shorts.posts where day<target-1;
  x:=public.academy_rewards115('checkin');
  assert x @> '{"youtube":{"today":"open","current":0,"best":30}}',x;
  insert into academy_shorts.runs(day,slot,uid,failed,ms) values(target,1,auth.uid(),true,null),(target,2,auth.uid(),false,null);
  assert public.academy_rewards115('checkin')->'youtube'=x->'youtube';
  insert into academy_shorts.runs(day,slot,uid,failed,ms) values(target,3,auth.uid(),false,837);
  x:=public.academy_rewards115('checkin');
  assert x @> '{"youtube":{"today":"solved","current":1,"best":30}}',x;
  assert public.academy_rewards115('equip','{"kind":"title","id":"headliner"}')->>'title'='headliner';
  assert public.academy_rewards115('equip','{"kind":"frame","id":"scarlet"}')->>'frame'='scarlet';
  perform public.as115(10);
  insert into academy_shorts.runs(day,slot,uid,failed,ms)
    select day,slot,auth.uid(),false,500 from academy_shorts.posts where day between target-4 and target-1;
  x:=public.academy_rewards115('checkin');
  assert x @> '{"youtube":{"today":"open","current":3,"best":3}}',x;
  assert public.academy_rewards115('equip','{"kind":"title","id":"premiere"}')->>'title'='premiere';
  assert public.academy_rewards115('equip','{"kind":"frame","id":"scarlet"}')->>'error'='locked';
end $$;

-- Personal training levels use 10 XP per win plus saved bonus and cloud rewards.
do $$
declare x jsonb; lvl integer; item jsonb;
begin
  perform public.as115(7);
  insert into public.academy_progress values(auth.uid(),'{"gm-study":{"wins":{"a":"x","b":"y"},"bonus":374}}');
  x:=public.academy_rewards115('checkin');
  assert x->>'level'='4',x;
  assert public.academy_rewards115('equip','{"kind":"frame","id":"bronze117"}')->>'error'='locked';
  foreach lvl in array array[5,10,25,50,100] loop
    update public.academy_progress set payload=jsonb_set(payload,'{gm-study,bonus}',to_jsonb((lvl-1)*100-25)) where owner=auth.uid();
    x:=public.academy_rewards115('checkin');
    assert (x->>'level')::int=lvl,x;
    for item in select a from jsonb_array_elements(x->'items') a where a->>'group'='prestige' loop
      assert (item->>'unlocked')::boolean=(lvl>=(item->>'goal')::int);
    end loop;
  end loop;
  x:=public.academy_rewards115('equip','{"kind":"frame","id":"diamond117"}');
  assert x->>'frame'='diamond117';
  update public.academy_progress set payload='{"gm-study":{"wins":[],"bonus":"bad"}}';
  x:=public.academy_rewards115('checkin');
  assert x @> '{"level":1,"frame":"diamond117"}';
  perform public.as115(6);
  assert public.academy_rewards115('show','{"handle":"Rook7"}')='{"handle":"Rook7","title":"","frame":"diamond117"}'::jsonb;
end $$;
\ir health123.sql
rollback;
