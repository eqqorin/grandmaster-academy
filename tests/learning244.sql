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
delete from auth.sessions;
select login244(1);
do $$begin assert reject244('read','{}');end$$;
rollback;
