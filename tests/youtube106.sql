-- Disposable PostgreSQL CI instance only. Never run against the Academy project.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts = on;
create schema auth;
create schema academy;
create role anon nologin;
create role authenticated nologin;
grant usage on schema auth to anon, authenticated;
create table auth.users (
  id uuid primary key, email_confirmed_at timestamptz, created_at timestamptz,
  deleted_at timestamptz, is_anonymous boolean default false, banned_until timestamptz
);
create table auth.sessions (id uuid primary key, user_id uuid references auth.users);
create table academy.dashboard_admins (user_id uuid primary key);
create table academy.players (id text primary key, handle text);
create function auth.jwt() returns jsonb language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true),'')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$
  select (auth.jwt()->>'sub')::uuid
$$;

-- Local test identities. 0 is the owner, 1 predates recruitment, 15 is unverified.
insert into auth.users (id, email_confirmed_at, created_at)
select md5('player'||i)::uuid, case when i <> 15 then now() end,
       case when i < 2 then now()-interval '1 day' else clock_timestamp()+interval '1 second' end
from generate_series(0,15) i;
insert into auth.sessions select md5('session'||i)::uuid, md5('player'||i)::uuid from generate_series(0,15) i;
insert into academy.players select 'u:'||md5('player'||i)::uuid, 'Player'||i from generate_series(0,15) i;
insert into academy.dashboard_admins values (md5('player0')::uuid);

create function public.test_identity(i integer) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', jsonb_build_object(
    'role','authenticated','sub',md5('player'||i)::uuid,'session_id',md5('session'||i)::uuid
  )::text, true);
end;
$$;

create table academy.rush_bank (id text primary key,fen text,line text[]);
insert into academy.rush_bank values ('a','first','{a2a3,a7a6,b2b3}'),('b','second','{c2c3}'),('c','third','{d2d3}'),('d','extra','{e2e3}');
\ir ../supabase/migrations/202612210004_youtube106.sql
\ir sprint124.sql
\ir ghost124.sql
set local role authenticated;
do $$
declare a jsonb; x jsonb; ok boolean; i int;
begin
 assert not has_function_privilege('anon','public.youtube106(text,jsonb)','execute');
 assert not has_table_privilege('authenticated','academy_shorts.posts','select');
 perform public.test_identity(0);
 a:=public.youtube106('list');
 assert (a->>'owner')::boolean;
 x:=jsonb_build_object('day',a->>'day','slot',1,'id','a');
 foreach i in array array[1,15] loop
   perform public.test_identity(i); ok:=false;
   begin perform public.youtube106('post',x); exception when others then ok:=true; end;
   assert ok;
 end loop;
 perform public.test_identity(0);
 for i in 1..3 loop
   a:=public.youtube106('post',x||jsonb_build_object('slot',i,'id',chr(96+i)));
   assert jsonb_array_length(a->'cards')=i;
 end loop;
 begin perform public.youtube106('post',x); assert false; exception when unique_violation then null; end;
 begin perform public.youtube106('post',x||'{"slot":4,"id":"d"}'); assert false; exception when check_violation then null; end;
 perform public.test_identity(1);
 assert public.youtube106('list')#>'{cards,0,fen}' is null;
 a:=public.youtube106('start',x);
 assert a#>'{cards,0,moves}'='[]'::jsonb;
 a:=public.youtube106('move',x||'{"ply":0,"uci":"a2a3"}');
 assert a#>'{cards,0,moves}'='["a2a3","a7a6"]'::jsonb;
 a:=public.youtube106('move',x||'{"ply":0,"uci":"a2a3"}');
 assert a#>>'{cards,0,state}'='playing';
 a:=public.youtube106('move',x||'{"ply":2,"uci":"b2b3"}');
 assert a#>>'{leaders,0,solved}'='1';
 perform public.youtube106('start',x||'{"slot":2}');
 perform public.youtube106('move',x||'{"slot":2,"ply":0,"uci":"b2b3"}');
 assert public.youtube106('start',x||'{"slot":2}')#>>'{cards,1,state}'='missed';
 perform public.youtube106('start',x||'{"slot":3}');
 perform public.test_identity(2);
 perform public.youtube106('start',x||'{"slot":2}');
 perform public.youtube106('move',x||'{"slot":2,"ply":0,"uci":"c2c3"}');
end $$;
reset role;
update academy_shorts.runs set started=clock_timestamp()-interval '31 seconds' where slot=3;
update academy_shorts.runs set ms=case slot when 1 then 10000 else 7200 end where ms is not null;
set local role authenticated;
do $$
declare a jsonb; x jsonb;
begin
 perform public.test_identity(1);
 x:=jsonb_build_object('day',public.youtube106('list')->>'day','slot',3,'ply',0,'uci','d2d3');
 a:=public.youtube106('move',x);
 assert a#>>'{cards,2,state}'='expired';
 assert a#>>'{leaders,0,handle}'='Player2';
 assert a#>>'{leaders,1,total}'='10000';
 assert public.youtube106('start',x)#>>'{cards,2,state}'='expired';
end $$;
reset role;
update academy_shorts.runs set ms=20000,failed=false where slot=2 and failed;
select public.test_identity(1);
do $$ begin assert public.youtube106('list')#>>'{leaders,0,handle}'='Player1'; end $$;
rollback;
\ir perks117.sql
