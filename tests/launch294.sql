-- Disposable CI database only. No live connections, credentials or production data.
\set ON_ERROR_STOP on
begin;
set local plpgsql.check_asserts=on;
create role anon nologin;
create role authenticated nologin;
create schema auth;
create schema academy;
create schema academy_shorts;
create schema gm;
create schema gma_access;
grant usage on schema gm,auth,gma_access to authenticated;
create function auth.uid() returns uuid language sql stable as
  $$select current_setting('test294.id')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as
  $$select jsonb_build_object('aal',current_setting('test294.aal'))$$;
create function gma_access.valid_user() returns boolean language sql stable as
  $$select current_setting('test294.member')='yes'$$;
create function gma_access.record_admin() returns boolean language sql stable as
  $$select current_setting('test294.admin')='yes'$$;
create function academy.consume(text,integer,interval) returns boolean language sql as $$select true$$;
create table academy.event117(host text);
create table academy.pin112(author text);
create table academy.views240(test integer);
create table academy.welcome_messages111(recipient text,sender text);
create table academy_shorts.publisher(uid uuid);
create table academy.players(id text primary key);
create table academy.player_regions(user_id uuid primary key,code text);
create table academy.quotes240(member uuid primary key,note text,ticket uuid,approved boolean);
create table academy.dashboard_admins(user_id uuid);
create table academy.vitals282(day date,layout text,build smallint,metric text,bucket int,samples int default 1,
 primary key(day,layout,build,metric,bucket));
create table gm.activity246(user_id uuid,attempt_id uuid);
create table gm.attempts(user_id uuid,attempt_id uuid);
create table gm.curricula(user_id uuid,attempt_id uuid);

create table gm.enrollments(user_id uuid,attempt_id uuid);
create table gm.feedback(user_id uuid,attempt_id uuid);
create table gm.game_moves(user_id uuid,attempt_id uuid);
create table gm.games(user_id uuid,attempt_id uuid);
create table gm.lesson_progress(user_id uuid,attempt_id uuid);
create table gm.lesson_puzzles(user_id uuid,attempt_id uuid);
create table gm.lessons(user_id uuid,attempt_id uuid);
create table gm.profiles(user_id uuid,attempt_id uuid);
create table gm.puzzles(user_id uuid,attempt_id uuid);
create table gm.recall258(user_id uuid,attempt_id uuid);
create table gm.saves246(user_id uuid,attempt_id uuid);
create table gm.subscriptions(user_id uuid,attempt_id uuid);
create table gma_access.tasks(user_id uuid,attempt_id uuid);
create table gma_access.results(user_id uuid,attempt_id uuid);
create table public.academy_progress(user_id uuid,attempt_id uuid);
create table public.coach_signal255(user_id uuid,attempt_id uuid);
create table public.review_plans289(user_id uuid,attempt_id uuid);
do $$
declare t regclass;
begin
 for t in select oid from pg_class where relnamespace in ('gm'::regnamespace,'gma_access'::regnamespace,'public'::regnamespace) and relkind='r' loop
   execute format('alter table %s enable row level security',t);
   execute format('create policy owner_only on %s to authenticated using (user_id=auth.uid())',t);
 end loop;
end$$;
create view gm.curriculum_progress with (security_invoker=true) as
 select e.user_id from gm.enrollments e
 join gm.curricula c using(user_id)
 left join gm.lessons l using(user_id)
 left join gm.lesson_progress p using(user_id);
grant select on gm.curriculum_progress,gm.enrollments,gm.curricula,gm.lessons,gm.lesson_progress to authenticated;
grant select,insert on gm.feedback to authenticated;
create function public.academy_quote240(message text) returns void language plpgsql security definer as $$begin return; end$$;
create function public.academy_region(selection text default null) returns jsonb language sql security definer as $$select '{}'::jsonb$$;
create function public.academy_vitals282(op text,payload jsonb default '{}') returns jsonb language sql security definer as $$select '{}'::jsonb$$;
revoke all on function public.academy_quote240(text),public.academy_region(text),public.academy_vitals282(text,jsonb) from public,anon;
grant execute on function public.academy_quote240(text),public.academy_region(text),public.academy_vitals282(text,jsonb) to authenticated;
\ir ../supabase/launch294.sql
set local test294.id='00000000-0000-4000-8000-000000000001';
set local test294.member='no';
set local test294.admin='no';
set local test294.aal='aal1';
insert into academy.players values ('u:'||auth.uid()::text);
insert into gm.enrollments values(auth.uid(),null),(gen_random_uuid(),null);
insert into gm.curricula select * from gm.enrollments;
insert into gm.feedback values(auth.uid(),gen_random_uuid()),(gen_random_uuid(),gen_random_uuid());
do $$begin
 assert (select count(*)=20 from pg_policy where polname='permanent_member294' and not polpermissive);
 assert (select count(*)=6 from pg_indexes where indexname like '%_294');
 assert not has_function_privilege('anon','public.academy_region(text)','EXECUTE');
end$$;
set local role authenticated;
do $$begin
 assert not exists(select from gm.feedback);
 assert not exists(select from gm.curriculum_progress);
 begin insert into gm.feedback values(auth.uid(),gen_random_uuid()); raise exception 'guest insert'; exception when insufficient_privilege then null; end;
 begin perform public.academy_region('US'); raise exception 'guest region'; exception when insufficient_privilege then null; end;
 begin perform public.academy_quote240('Example quote'); raise exception 'guest quote'; exception when insufficient_privilege then null; end;
end$$;
set local test294.member='yes';
do $$begin
 assert (select count(*)=1 from gm.feedback);
 assert (select count(*)=1 from gm.curriculum_progress where user_id=auth.uid());
 assert not exists(select from gm.curriculum_progress where user_id<>auth.uid());
 insert into gm.feedback values(auth.uid(),gen_random_uuid());
 begin insert into gm.feedback values(gen_random_uuid(),gen_random_uuid()); raise exception 'wrong owner'; exception when insufficient_privilege then null; end;
 assert public.academy_region('US')->>'code'='US';
 perform public.academy_quote240('A private test quote');
 assert public.academy_vitals282('sample','{"layout":"phone","build":293,"values":{"inp":42}}')='true'::jsonb;
 assert public.academy_vitals282('sample','{"layout":"wide","build":293,"values":{"cls":5}}')='true'::jsonb;
 assert public.academy_vitals282('sample','{"layout":"wide","build":999,"values":{"cls":5}}')='false'::jsonb;
 begin perform public.academy_vitals282('report','{"days":7,"build":293}'); raise exception 'non-admin report'; exception when insufficient_privilege then null; end;
end$$;
set local test294.admin='yes';
do $$begin
 begin perform public.academy_vitals282('report','{"days":7,"build":293}'); raise exception 'no MFA'; exception when insufficient_privilege then null; end;
end$$;
set local test294.aal='aal2';
do $$begin
 assert jsonb_array_length(public.academy_vitals282('report','{"days":7,"build":293}')->'rows')=2;
end$$;
reset role;
do $$begin
 assert exists(select from academy.quotes240 where member=auth.uid() and note='A private test quote');
end$$;
rollback;
\echo PASS launch294 indexes, RLS, quotes, regions and metrics
