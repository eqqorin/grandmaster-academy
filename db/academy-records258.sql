-- Grandmaster Academy | student records | run once as postgres in staging first.
-- Keep gm and gma_access outside the exposed Data API schemas.
-- This does not change API routes, storage, auth, roles or invitations.
-- Existing SECURITY DEFINER endpoints must enforce their own access checks.
-- Session validity and MFA-backed dashboard membership come from existing objects.
-- Invitations expire before acceptance. Accepted links persist until unlink.

set local lock_timeout='3s';
set local search_path='';
grant usage on schema gm,gma_access to authenticated;

create function gma_access.record_admin() returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from gma_access.staff where user_id=auth.uid())
$$;

create function gma_access.readable_pupils() returns setof uuid
language sql stable security definer set search_path='' as $$
  select auth.uid() where gma_access.valid_user()
  union
  select l.pupil
  from gma_access.links l
  join gma_access.roles r on r.person=l.adult and r.kind=l.kind
  where l.adult=auth.uid() and l.kind in ('parent','coach')
    and l.adult_ok and l.pupil_ok and r.approved
    and auth.jwt()->>'aal'='aal2' and gma_access.valid_user()
$$;

-- Resolve tasks through their accepted coach link without granting links access.
create function gma_access.readable_task_links() returns setof uuid
language sql stable security definer set search_path='' as $$
  select l.id from gma_access.links l
  where l.kind='coach' and l.adult_ok and l.pupil_ok
    and l.pupil in (select gma_access.readable_pupils())
$$;

revoke all on function gma_access.record_admin(),gma_access.readable_pupils(),
  gma_access.readable_task_links() from public,anon,authenticated;
grant execute on function gma_access.record_admin(),gma_access.readable_pupils(),
  gma_access.readable_task_links(),gma_access.valid_user() to authenticated;

-- Replace only the known baseline. Abort on unexpected policies.
drop policy read_profiles on gm.profiles;
drop policy read_enrollments on gm.enrollments;
drop policy read_lesson_progress on gm.lesson_progress;
drop policy read_attempts on gm.attempts;
drop policy read_games on gm.games;
drop policy read_game_moves on gm.game_moves;
drop policy read_feedback on gm.feedback;
drop policy read_subscriptions on gm.subscriptions;
drop policy own_results on gma_access.results;
drop policy own_task on gma_access.tasks;
drop policy read_self on public.academy_progress;

do $migration$
declare
  target regclass;
  predicate text;
begin
  foreach target in array array[
    'gm.profiles'::regclass,
    'gm.enrollments'::regclass,
    'gm.lesson_progress'::regclass,
    'gm.attempts'::regclass,
    'gm.games'::regclass,
    'gm.game_moves'::regclass,
    'gm.feedback'::regclass,
    'gm.subscriptions'::regclass,
    'gm.activity246'::regclass,
    'gm.saves246'::regclass,
    'gma_access.results'::regclass,
    'gma_access.tasks'::regclass,
    'public.academy_progress'::regclass
  ] loop
    execute format('alter table %s enable row level security',target);
    if exists(select from pg_catalog.pg_policy where polrelid=target) then
      raise exception 'Review additional policies on %',target;
    end if;
    execute format('revoke all on table %s from public,anon,authenticated',target);
    execute format('grant select,insert,update,delete on table %s to authenticated',target);
    execute format('create policy record_management on %s for all to authenticated
      using ((select gma_access.record_admin()))
      with check ((select gma_access.record_admin()))',target);

    -- Only validated application routines write on behalf of non-admins.
    predicate := case target
      when 'gm.game_moves'::regclass then
        'exists(select 1 from gm.games g where g.id=game_moves.game_id)'
      when 'gma_access.results'::regclass then 'pupil in (select gma_access.readable_pupils())'
      when 'gma_access.tasks'::regclass then 'link in (select gma_access.readable_task_links())'
      -- Keep preferences and private sync payloads out of delegated reads.
      when 'gm.subscriptions'::regclass then 'user_id=(select auth.uid()) and (select gma_access.valid_user())'
      when 'public.academy_progress'::regclass then 'owner=(select auth.uid()) and (select gma_access.valid_user())'
      -- Internal event and sync state remain admin-only for direct SQL access.
      when 'gm.activity246'::regclass then null
      when 'gm.saves246'::regclass then null
      else 'user_id in (select gma_access.readable_pupils())'
    end;
    if predicate is not null then
      execute format('create policy record_visibility on %s for select to authenticated using (%s)',target,predicate);
    end if;
  end loop;
end
$migration$;


do $test$
declare
 ids uuid[]:=array[gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid(),gen_random_uuid()];
 sid uuid; i int; j int; n int; a boolean; b boolean;
begin
 begin
  for i in 1..5 loop
   insert into auth.users(id,email_confirmed_at,is_anonymous) values(ids[i],now(),false);
   insert into auth.sessions(id,user_id) values(ids[i],ids[i]);
  end loop;
  insert into gm.profiles(user_id,handle) values(ids[1],'sampleA'),(ids[2],'sampleB');
  insert into academy.dashboard_admins(user_id) values(ids[5]);
  insert into gma_access.roles(person,kind,approved) values(ids[3],'parent',true),(ids[4],'coach',true);
  insert into gma_access.links(adult,kind,pupil,adult_ok,pupil_ok)
   values(ids[3],'parent',ids[1],true,true),(ids[4],'coach',ids[1],true,true);
  for j in 1..5 loop
   if j=3 then update gma_access.links set pupil_ok=false where pupil=ids[1]; end if;
   if j=4 then
    update gma_access.links set pupil_ok=true where pupil=ids[1];
    update gma_access.roles set approved=false where person=any(ids);
   end if;
   if j=5 then delete from gma_access.links where pupil=ids[1]; end if;
   for i in 1..5 loop
    perform set_config('request.jwt.claims',jsonb_build_object('sub',ids[i],'session_id',ids[i],'aal',case when j=2 then 'aal1' else 'aal2' end,'role','authenticated')::text,true);
    set local role authenticated;
    if not gma_access.valid_user() then raise exception 'Test session invalid'; end if;
    select exists(select from gm.profiles where user_id=ids[1]),exists(select from gm.profiles where user_id=ids[2]) into a,b;
    if a<>(i=1 or (i in (3,4) and j=1) or (i=5 and j<>2)) or b<>(i=2 or (i=5 and j<>2)) then raise exception 'Visibility failed %, %',i,j; end if;
    update gm.profiles set handle=handle where user_id=any(ids);
    get diagnostics n=row_count;
    if n<>(case when i=5 and j<>2 then 2 else 0 end) then raise exception 'Writes failed'; end if;
    reset role;
   end loop;
  end loop;
  raise exception using errcode='Z0258',message='discard fixtures';
 exception when sqlstate 'Z0258' then null;
 end;
 if exists(select from auth.users where id=any(ids)) then raise exception 'Fixture cleanup failed'; end if;
end
$test$;