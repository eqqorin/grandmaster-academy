-- Only in the ephemeral game-mode database.
begin;
set local plpgsql.check_asserts=on;
create role authenticated;
create role anon;
create schema auth;
create schema academy;
create function auth.uid() returns uuid language sql as $$select current_setting('test.uid')::uuid$$;
create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object(
 'session_id',auth.uid(),'aal',current_setting('test.aal'),'amr',jsonb_build_array(jsonb_build_object('method','totp','timestamp',extract(epoch from now()))))$$;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz);
create table auth.sessions(user_id uuid,id uuid,not_after timestamptz);
create table academy.players(id text primary key,handle text);
create table academy.rush_runs(player text,score int,ended timestamptz);
create table academy.dashboard_admins(user_id uuid);
create function public.academy_admin_summary() returns boolean language sql security definer as $$
 select exists(select from academy.dashboard_admins where user_id=auth.uid())$$;
insert into auth.users select md5(n::text)::uuid,now() from generate_series(1,6)n;
insert into auth.sessions select id,id from auth.users;
insert into academy.players select 'u:'||md5(n::text)::uuid,'User'||n from generate_series(1,6)n;
insert into academy.dashboard_admins values(md5('1')::uuid);
insert into academy.rush_runs values('u:'||md5('4')::uuid,8,now());
\ir ../database/learning244.sql
create function public.login244(n int,a text default 'aal2') returns void language plpgsql as $$
begin perform set_config('test.uid',md5(n::text)::uuid::text,true); perform set_config('test.aal',a,true); end $$;
create function public.reject244(action text,p jsonb) returns boolean language plpgsql as $$
begin perform public.academy_learning244(action,p);return false;exception when others then return true;end $$;
set local role authenticated;
do $$
declare r jsonb; p jsonb; link jsonb; assignment jsonb; n int; coach_link jsonb; task uuid;
begin
 assert not has_function_privilege('anon','public.academy_learning244(text,jsonb)','execute');
 assert not has_schema_privilege('authenticated','gma_access','usage');
 perform login244(1,'aal1'); assert not academy_admin_summary();
 for n in 2..3 loop
   p:=jsonb_build_object('person',md5(n::text)::uuid,'kind',case n when 2 then 'coach' else 'parent' end,'reviewed',true,'student','User4');
   perform login244(n);
   perform academy_learning244('request',p);
   assert reject244('approve',p);
   perform login244(1);
   assert academy_admin_summary();
   perform academy_learning244('approve',p);
   perform academy_learning244('invite',p);
   perform login244(n);
   r:=academy_learning244();
   assert r#>>'{links,0,summary}' is null;
   link:=jsonb_build_object('id',r#>>'{links,0,id}');
   perform academy_learning244('accept',link);
   assert reject244('accept',link);
   assignment:=link||jsonb_build_object('lesson','first-capture','due',current_date);
   assert reject244('assign',assignment);
   perform login244(5);assert reject244('accept',link);
   assert academy_learning244()->'links'='[]'::jsonb;
   perform login244(4,'aal1'); perform academy_learning244('accept',link);
   perform login244(n,'aal1'); assert academy_learning244()->'links'='[]'::jsonb;
   perform login244(n);r:=academy_learning244();
   assert r#>>'{links,0,summary,puzzles}'='8';
   if n=2 then
     coach_link:=link;
     r:=academy_learning244('assign',assignment);
     task:=(r#>>'{links,0,tasks,0,id}')::uuid;
     assert task is not null;
     perform academy_learning244('edit',assignment||jsonb_build_object('task',task));
   else
     assert reject244('assign',assignment);
     assert r#>>'{links,0,tasks}' is null;
     assert reject244('edit',coach_link||jsonb_build_object('task',task,'due',current_date,'lesson','castle'));
   end if;
 end loop;
 perform login244(4,'aal1');
 assert reject244('solve','{"lesson":"castle"}');
 perform academy_learning244('solve','{"lesson":"first-capture","move":"d2d5","answer":"No black piece can recapture"}');
 perform login244(2);
 r:=academy_learning244();assert r#>>'{links,0,tasks,0,done}'='true';
 assert r#>>'{links,0,summary,lessons}'='1';
 perform login244(4);perform academy_learning244('unlink',coach_link);
 perform login244(2);assert academy_learning244()->'links'='[]'::jsonb;
 perform login244(1);perform academy_learning244('remove',p);
 perform login244(3);assert academy_learning244()->'links'='[]'::jsonb;
end $$;
reset role;
create role service_role;
alter table academy.players add column rating integer default 1000;
create table academy.games(id uuid,w text,b text,result text,moves text[],stamp timestamptz,rated boolean,seconds int,inc int);
insert into academy.games select gen_random_uuid(),'u:'||md5('1')::uuid,'u:'||md5('2')::uuid,'1-0',array['e2e4','e7e5'],now(),true,180,2;
create table academy.rush_bank(id text,fen text,rating integer,phase text,line text[]);
insert into academy.rush_bank values('fixture','fixture',800,'test',array['a1a2']);
\ir ../database/records245.sql
do $$begin
 assert (select count(*) from gm.profiles)=6;
 assert (select count(*) from gm.games)=2;
 assert (select count(*) from gm.game_moves)=4;
 assert (select count(*) from gm.lesson_progress)=(select count(*) from gma_access.results);
 assert not has_schema_privilege('authenticated','gm','usage');
 assert not has_function_privilege('anon','public.academy_records245(text,jsonb)','execute');
end$$;
set local role authenticated;
do $$
declare a jsonb; g text; x jsonb:=jsonb_build_object('id',gen_random_uuid(),'slug','first-capture','move','d2d5','ms',201);
begin
 perform login244(1);
 a:=academy_records245();
 assert a#>>'{progress,total_lessons}'='10';
 g:=a#>>'{games,0,id}';
 assert academy_records245('moves',jsonb_build_object('id',g))='["e2e4","e7e5"]'::jsonb;
 assert academy_records245('attempt',x)->>'solved'='true';
 perform academy_records245('attempt',x);
 assert academy_records245()->>'solved'='1';
 assert academy_records245('preference','{"enabled":true,"topic":"weekly_report"}')->'topics' ? 'weekly_report';
 perform academy_records245('review','{"side":"white","moves":[{"uci":"e2e4","san":"e4"}],"pgn":"1. e4 *","summary":"Review"}');
 assert academy_records245()#>>'{notes,0,advice}'='Review';
 perform login244(3);
 assert academy_records245('moves',jsonb_build_object('id',g)) is null;
 assert academy_records245()->>'solved'='0';
 assert academy_records245()->>'notes' is null;
 assert academy_records245()->>'topics' is null;
end$$;
reset role;
create function public.save_academy_v81(expected bigint,snapshot jsonb) returns bigint language sql as $$select expected+1$$;
\ir ../database/sync246.sql
set local role authenticated;
do $$
declare a jsonb; k uuid:=gen_random_uuid(); ev jsonb;
begin
 perform login244(1);
 assert not has_function_privilege('anon','public.academy_sync246(text,jsonb)','execute');
 a:=jsonb_build_object('owner',md5('1')::uuid,'key',k,'data',jsonb_build_object('id',k,'move','d2d5','ms',212,'slug','first-capture'));
 assert academy_save246(md5('1')::uuid,k,5,'{}')=6;
 assert academy_save246(md5('1')::uuid,k,6,'{}')=6;
 assert academy_save246(md5('1')::uuid,k)=6;
 perform academy_sync246('attempt',a);
 perform academy_sync246('attempt',a);
 assert academy_records245()->>'solved'='2';
 ev:=a||'{"data":{"type":"practice","stamp":123,"side":"w","pgn":"1. e4 *"}}'::jsonb;
 perform academy_sync246('game',ev);
 perform academy_sync246('game',ev||jsonb_build_object('key',gen_random_uuid()));
 assert jsonb_array_length(academy_sync246('pull',a)->'rows')=1;
 assert jsonb_array_length(academy_sync246('recent',a)->'recent')=1;
 perform login244(2);
 assert academy_sync246('pull',jsonb_build_object('owner',md5('2')::uuid))->'rows'='[]'::jsonb;
 begin
  perform academy_sync246('attempt',a);
  raise exception 'Unexpected owner access';
 exception when others then
  if sqlerrm<>'Account changed' then raise;end if;
 end;
end$$;
reset role;
\ir progress263.sql
\ir engage265.sql
\ir chat265.sql
\ir friends266.sql
delete from auth.sessions;
select login244(1);
do $$begin assert reject244('read','{}');end$$;
rollback;
