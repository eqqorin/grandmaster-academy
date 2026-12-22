-- Disposable PostgreSQL or PGlite only. No real profiles, payments or sessions.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts = on;
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema academy;
create schema academy_beta;
create function auth.jwt() returns jsonb language sql stable as $$
  select nullif(current_setting('request.jwt.claims',true),'')::jsonb
$$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
create function public.as115(i int, session_no int default null) returns void language sql as $$
  select set_config('request.jwt.claims',jsonb_build_object('role','authenticated',
    'sub',md5('person'||i)::uuid,'session_id',md5('session'||coalesce(session_no,i))::uuid)::text,true)
$$;
create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz,
 created_at timestamptz, deleted_at timestamptz, is_anonymous boolean, banned_until timestamptz);
create table auth.sessions(id uuid primary key, user_id uuid);
create table academy.dashboard_admins(user_id uuid primary key);
create table academy.players(id text primary key, handle text);
create table academy.games(w text,b text,rated boolean,result text,moves text[],stamp timestamptz);
create table academy_beta.cohort(singleton boolean primary key,capacity int,accepted int,opened_at timestamptz,availability text);
create table academy_beta.applications(id uuid primary key, applicant uuid unique, submitted timestamptz,
  device text, level text, reason text, status text, decided_at timestamptz);
insert into auth.users
  select md5('person'||i)::uuid,'private@example.test',case when i<>13 then now() end,
     now()-case when i in (0,1) then interval '3 days' else interval '1 day' end,
     case when i=12 then now() end,i=14,null from generate_series(0,14) i;
insert into auth.sessions select md5('session'||i)::uuid,md5('person'||i)::uuid from generate_series(0,14) i;
insert into academy.dashboard_admins values(md5('person0')::uuid);
insert into academy.players select 'u:'||md5('person'||i)::uuid,'Player'||i from generate_series(0,14) i where i<>2;
insert into academy_beta.cohort values(true,10,8,now()-interval '2 days','open');
create table academy.connections(src text,dst text,blocked boolean);
create table academy.tickets(resolved timestamptz);
create table academy.rush_runs(player text,mode text,phase text,ended timestamptz,deadline timestamptz,score int);
create function academy.consume(text,integer,interval) returns boolean language sql as $$ select true $$;
create function academy.blocked_pair(a text,b text) returns boolean language sql as $$
 select exists(select from academy.connections where blocked and (src=a and dst=b or dst=a and src=b))
$$;
create function academy_beta.manage(text,jsonb) returns jsonb language sql as $$
 select '{"paidTest":true,"state":"open","status":null,"eligible":true}'::jsonb
$$;
update academy.players set handle='Eqqo' where handle='Player0';
insert into academy.tickets values(null),(now());
insert into academy_beta.applications(id,status) values(gen_random_uuid(),'pending'),(gen_random_uuid(),'accepted');
insert into academy.connections select a.id,b.id,false from academy.players a,academy.players b
 where a.handle='Player1' and b.handle in ('Eqqo','Player3','Player4') or b.handle='Player1' and a.handle in ('Eqqo','Player4');
update academy.connections set blocked=true where src=(select id from academy.players where handle='Player4');
insert into academy.games(w,b,result,moves)
select a.id,b.id,score,array['e4','e5'] from academy.players a,academy.players b,unnest(array['1-0','1/2-1/2','cancelled']) score
 where a.handle='Player1' and b.handle='Eqqo';
insert into academy.rush_runs
 select id,'3','mixed',now(),now(),case when handle='Eqqo' then 6 else 7 end from academy.players;
insert into academy.rush_runs select id,'3','mixed',null,now()+interval '1 minute',30 from academy.players;
insert into academy.rush_runs select id,'3','end',now(),now(),31 from academy.players;
grant usage on schema academy to authenticated;
\ir ../supabase/migrations/202612210017_club117.sql
select public.as115(1);
set local role authenticated;
do $$
declare data jsonb; ev jsonb; payload jsonb:=jsonb_build_object('minutes',30,'starts',to_char((now() at time zone 'UTC')+interval '1 hour','YYYY-MM-DD"T"HH24:MI:SS"Z"'));
begin
 assert not has_function_privilege('anon','public.academy_club117(text,jsonb)','execute');
 assert not has_table_privilege('authenticated','academy.guests117','select');
 data:=public.academy_club117('home');
 assert data->>'apply'='true' and not data?'tickets';
 data:=public.academy_club117('scores');
 assert data->>'mine'='7' and data->>'target'='6' and data->>'host'='false';
 assert jsonb_array_length(data->'friends')=1 and data#>>'{friends,0,played}'='2'
   and data#>>'{friends,0,wins}'='1' and data#>>'{friends,0,draws}'='1';
 begin perform public.academy_club117('schedule',payload);assert false;exception when insufficient_privilege then null;end;
 perform public.as115(0,3);
 begin perform public.academy_club117('home');assert false;exception when insufficient_privilege then null;end;
 perform public.as115(0);
 data:=public.academy_club117('home');assert data->>'tickets'='1' and data->>'pending'='1';
 assert public.academy_club117('schedule','{}')->>'error'='date';
 data:=public.academy_club117('schedule',payload);
 assert data->>'host'='true' and data#>>'{event,live}'='false';
 ev:=jsonb_build_object('event',data#>>'{event,id}');
 assert public.academy_club117('schedule',payload)->>'error'='conflict';
 perform public.as115(1);
 data:=public.academy_club117('join',ev);
 assert data#>>'{event,joined}'='true' and not (data->'event'?'players');
 assert public.academy_club117('leave',ev)#>>'{event,joined}'='false';
 perform public.academy_club117('join',ev);perform public.academy_club117('join',ev);
 perform public.as115(0);
 assert public.academy_club117('session')#>'{event,players}'='["Player1"]'::jsonb;
 assert public.academy_club117('cancel',ev)->>'event' is null;
 perform public.as115(1);
 assert public.academy_club117('join',ev)->>'error'='expired';
end $$;
rollback;
