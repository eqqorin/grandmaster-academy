-- Run atomically as the migration owner. No direct Data API table access.
create schema gma_access;
revoke all on schema gma_access from public,anon,authenticated;
create table gma_access.roles(
 person uuid references auth.users on delete cascade, kind text check(kind in ('student','parent','coach')),
 approved boolean not null default false, primary key(person,kind));
create table gma_access.links(
 id uuid primary key default gen_random_uuid(), adult uuid not null, kind text not null check(kind in ('parent','coach')),
 pupil uuid not null references auth.users on delete cascade, check(adult<>pupil),
 foreign key(adult,kind) references gma_access.roles on delete cascade,
 unique(adult,kind,pupil), adult_ok boolean not null default false, pupil_ok boolean not null default false,
 expires timestamptz not null default now()+interval '24 hours');
create index links_pupil on gma_access.links(pupil);
create table gma_access.lessons(slug text primary key, move text not null, answer text not null);
insert into gma_access.lessons values
('first-capture','d2d5','No black piece can recapture'),
('castle','e1g1','The king would cross an attacked square'),
('back-rank','e2e8','The rook covers the rank and the pawns block the exits'),
('knight-fork','e5f7','A draw by insufficient material after Nxd8'),
('remove-guard','g2f3','A knight'),
('promotion','c7c8r','Ka6'),
('deflection','e2e8','The queen controls the entire rank'),
('black-counter','d4f3','Blocking the check'),
('underpromotion','b7b8n','Only the knight attacks d7 and a6 from b8'),
('smother','h6f7','An escape square or a capture of the knight');
create table gma_access.results(
 pupil uuid references auth.users on delete cascade, lesson text references gma_access.lessons,
 studied timestamptz not null default now(), primary key(pupil,lesson));
create table gma_access.tasks(
 id uuid primary key default gen_random_uuid(), link uuid not null references gma_access.links on delete cascade,
 lesson text not null references gma_access.lessons, due date not null, issued timestamptz not null default now(),
 done timestamptz, unique(link,lesson));
create table gma_access.history(
 actor uuid not null, event text not null, subject uuid, kind text, pupil uuid, happened timestamptz not null default now());
create index history_actor on gma_access.history(actor,happened);
alter table gma_access.roles enable row level security;
alter table gma_access.links enable row level security;
alter table gma_access.tasks enable row level security;
alter table gma_access.results enable row level security;
alter table gma_access.lessons enable row level security;
alter table gma_access.history enable row level security;
revoke all on all tables in schema gma_access from public,anon,authenticated;
-- Deny by default. Invoker reads can never span households. All writes go through the checked RPC.
create policy own_role on gma_access.roles for select to authenticated using(person=(select auth.uid()));
create policy own_link on gma_access.links for select to authenticated using(pupil=(select auth.uid()) or
 (adult=(select auth.uid()) and (select auth.jwt()->>'aal')='aal2'));
create policy own_results on gma_access.results for select to authenticated using(pupil=(select auth.uid()));
create policy own_task on gma_access.tasks for select to authenticated using(exists(
 select from gma_access.links l where l.id=link and l.kind='coach' and l.adult_ok and l.pupil_ok));
create function gma_access.valid_user() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from auth.users u join auth.sessions s on s.user_id=u.id
 where u.id=auth.uid() and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now())
 and u.email_confirmed_at is not null and u.deleted_at is null and not coalesce(u.is_anonymous,false)
 and (u.banned_until is null or u.banned_until<=now()))
$$;
create view gma_access.staff as select user_id from academy.dashboard_admins
 where user_id=auth.uid() and auth.jwt()->>'aal'='aal2' and gma_access.valid_user();
revoke all on gma_access.staff from public,anon,authenticated;
create function gma_access.name_of(who uuid) returns text language sql stable set search_path='' as $$
 select handle from academy.players where id='u:'||who::text
$$;
create function gma_access.summary(who uuid) returns jsonb language sql stable set search_path='' as $$
 with a as (select count(*) lessons,max(studied) studied from gma_access.results where pupil=who),
 b as (select coalesce(sum(score),0) puzzles,max(ended) played from academy.rush_runs
 where player='u:'||who::text and ended is not null)
 select jsonb_build_object('lessons',lessons,'puzzles',puzzles,'last',(greatest(studied,played) at time zone 'UTC')::date) from a,b
$$;
revoke execute on all functions in schema gma_access from public,anon,authenticated;
-- Existing completed profiles only. A later sign-in also enrolls a newly created profile.
insert into gma_access.roles select u.id,'student',true from auth.users u join academy.players p on p.id='u:'||u.id::text
 where u.email_confirmed_at is not null and u.deleted_at is null and not coalesce(u.is_anonymous,false);

create function public.academy_learning244(op text default 'read', args jsonb default '{}')
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); strong boolean:=coalesce(auth.jwt()->>'aal'='aal2',false);
 staff boolean; recent boolean; k text:=args->>'kind'; v_person uuid; child uuid;
 rel gma_access.links%rowtype; lesson_id text:=args->>'lesson'; deadline date;
begin
 if not gma_access.valid_user() or gma_access.name_of(me) is null then raise exception 'Verified profile required'; end if;
 select exists(select from gma_access.staff) into staff;
 select exists(select from jsonb_array_elements(auth.jwt()->'amr') a where a->>'method' in ('totp','mfa/totp')
   and to_timestamp((a->>'timestamp')::double precision)>now()-interval '15 minutes') into recent;
 insert into gma_access.roles values(me,'student',true) on conflict do nothing;
 if op='request' then
   if not strong or k not in ('coach','parent') then raise exception 'Verification required'; end if;
   insert into gma_access.roles values(me,k,false) on conflict do nothing;
   if not found then raise exception 'Already requested'; end if;
   v_person:=me;
 elsif op in ('approve','remove','invite') then
   if not staff or not recent or k not in ('coach','parent') then raise exception 'Fresh verification required'; end if;
   select r.person into v_person from gma_access.roles r where r.person=(args->>'person')::uuid and r.kind=k and r.person<>me for update;
   if v_person is null then raise exception 'No matching request'; end if;
   if op='remove' then
     delete from gma_access.roles r where r.person=v_person and r.kind=k;
   else
     if args->>'reviewed' is distinct from 'true' then raise exception 'Review required'; end if;
     if op='approve' then
       update gma_access.roles r set approved=true where r.person=v_person and r.kind=k and not approved;
       if not found then raise exception 'Already approved'; end if;
     else
       if not exists(select from gma_access.roles r where r.person=v_person and r.kind=k and approved) then raise exception 'Approval required'; end if;
       select u.id into strict child from auth.users u join academy.players p on p.id='u:'||u.id::text
        where u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false) and u.deleted_at is null
        and lower(p.handle)=lower(trim(args->>'student')) and u.id not in (me,v_person);
       insert into gma_access.roles values(child,'student',true) on conflict do nothing;
       delete from gma_access.links where adult=v_person and pupil=child and kind=k and expires<=now() and not(adult_ok and pupil_ok);
       insert into gma_access.links(adult,kind,pupil) values(v_person, k,child);
     end if;
   end if;
 elsif op in ('accept','unlink','assign','edit') then
   select * into rel from gma_access.links l where l.id=(args->>'id')::uuid and
    (l.pupil=me or (l.adult=me and strong) or (op='unlink' and staff and recent)) for update;
   if not found then raise exception 'Unavailable'; end if;
   v_person:=rel.adult; child:=rel.pupil; k:=rel.kind;
   if op='unlink' then delete from gma_access.links where id=rel.id;
   elsif op='accept' then
     if rel.expires<=now() or (me=child and rel.pupil_ok) or (me=v_person and rel.adult_ok) then raise exception 'Invitation unavailable'; end if;
     update gma_access.links set adult_ok=adult_ok or me=adult,pupil_ok=pupil_ok or me=pupil where id=rel.id;
   else
     if not strong or me<>rel.adult or k<>'coach' or not(rel.adult_ok and rel.pupil_ok) then raise exception 'Coach link required'; end if;
     deadline:=(args->>'due')::date;
     if deadline not between current_date-1 and current_date+366 then raise exception 'Invalid date'; end if;
     if op='assign' then
       insert into gma_access.tasks(link,lesson,due) values(rel.id,lesson_id,deadline)
       on conflict(link,lesson) do update set issued=now(),due=excluded.due,done=null where gma_access.tasks.done is not null;
     else
       update gma_access.tasks set due=deadline,lesson=lesson_id where id=(args->>'task')::uuid and link=rel.id and done is null;
     end if;
     if not found then raise exception 'Assignment unavailable'; end if;
   end if;
 elsif op='solve' then
   if not exists(select from gma_access.lessons where slug=lesson_id and move=args->>'move' and answer=args->>'answer') then raise exception 'Check lesson'; end if;
   insert into gma_access.results(pupil,lesson) values(me,lesson_id) on conflict(pupil,lesson) do update set studied=now();
   update gma_access.tasks t set done=now() from gma_access.links l where t.link=l.id and l.pupil=me
    and l.adult_ok and l.pupil_ok and t.lesson=lesson_id and t.done is null;
   return '{"saved":true}';
 elsif op is distinct from 'read' then raise exception 'Unknown operation';
 end if;
 if op<>'read' then insert into gma_access.history(actor,event,subject,kind,pupil) values(me,op,v_person,k,child); end if;
 return jsonb_build_object('name',gma_access.name_of(me),'strong',strong,'staff',staff,'recent',recent,
 'roles',coalesce((select jsonb_agg(jsonb_build_object('kind',r.kind,'approved',r.approved,'person',r.person,'name',gma_access.name_of(r.person),'mine',r.person=me))
  from gma_access.roles r where r.kind<>'student' and (r.person=me or staff)),'[]'),
 'summary',gma_access.summary(me),
 'links',coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'kind',l.kind,'adult',gma_access.name_of(l.adult),
  'student',gma_access.name_of(l.pupil),'mine',me=l.pupil,'owner',me=l.adult,
  'accepted',case when me=l.adult then l.adult_ok else l.pupil_ok end,'active',l.adult_ok and l.pupil_ok,'expires',l.expires,
  'summary',case when l.adult_ok and l.pupil_ok and me=l.adult and strong then gma_access.summary(l.pupil) end,
  'tasks',case when l.kind='coach' and l.adult_ok and l.pupil_ok and (me=l.pupil or (me=l.adult and strong)) then
    (select jsonb_agg(jsonb_build_object('id',t.id,'lesson',t.lesson,'due',t.due,'done',t.done is not null) order by t.done nulls first,t.due)
      from gma_access.tasks t where t.link=l.id) end))
  from gma_access.links l where (l.pupil=me or (strong and l.adult=me) or staff)
    and ((l.adult_ok and l.pupil_ok) or l.expires>now())),'[]'));
end $$;
revoke all on function public.academy_learning244(text,jsonb) from public,anon;
grant execute on function public.academy_learning244(text,jsonb) to authenticated;

-- Require a verified session for existing privileged branches. Change only the
-- first registry lookup (in chat112, the second one) to preserve founder lookups.
do $gate$
declare f record; definition text; marker text; at_pos integer;
begin
 for f in select p.oid,p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where (n.nspname||'.'||p.proname) = any(array[
 'public.academy_admin_summary','public.sprint_flags','public.academy_discord_admin',
 'public.academy_pick','public.academy_events','public.academy_card','public.academy_server130',
 'academy.study140_api','academy.analytics115','academy.can_manage_streams','academy.lobby113',
 'academy.academy_contact','academy.chat112','academy.room96','academy.club117','academy.health123',
 'academy.retention125','academy.fair126','academy_beta.manage100','academy_beta_view115.dashboard','academy_push.settings'])
 and p.prosrc like '%academy.dashboard_admins%'
 loop
  definition:=pg_get_functiondef(f.oid);
  marker:='academy.dashboard_admins';
  at_pos:=strpos(definition,marker);
  if f.proname='chat112' then
    at_pos:=at_pos+length(marker)-1;
    at_pos:=at_pos+strpos(substr(definition,at_pos+1),marker);
    if substr(definition,at_pos,length(marker))<>marker then raise exception 'Unexpected chat definition'; end if;
  end if;
  execute overlay(definition placing 'gma_access.staff' from at_pos for length(marker));
 end loop;
end $gate$;
