-- The signup dialog needs availability only. Neither guest nor member
-- requests have access to the seat counts, even through direct column reads.
alter table academy_beta.cohort add column availability text generated always as (
  case when accepted >= capacity then 'full' when active then 'open' else 'closed' end
) stored;
revoke select (singleton,capacity,accepted,active) on academy_beta.cohort from public,anon,authenticated;
grant select (availability) on academy_beta.cohort to anon,authenticated;

create or replace function public.academy_beta_status100() returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('state',availability) from academy_beta.cohort
$$;

-- Keep member responses limited to availability and their own application.
-- CREATE OR REPLACE preserves the existing execution grants.
create or replace function academy_beta.manage(op text, payload jsonb) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  joined timestamptz;
  handle_name text;
  manager boolean;
  cohort_row academy_beta.cohort%rowtype;
  current_status text;
  eligible boolean;
  result jsonb;
  note text;
begin
  if uid is null or op is null or op not in ('mine','apply','admin','open','pause','accept','decline') then
    raise exception 'Invalid beta request';
  end if;
  select u.created_at, p.handle into joined, handle_name
    from auth.users u join auth.sessions s on s.user_id=u.id
    left join academy.players p on p.id='u:'||u.id::text
    where u.id=uid and u.email_confirmed_at is not null and u.deleted_at is null
      and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
      and s.id=(auth.jwt()->>'session_id')::uuid;
  if not found then raise exception 'Verified session required'; end if;
  manager := exists(select 1 from academy.dashboard_admins a where a.user_id=uid);
  if op not in ('mine','apply') and not manager then raise exception 'Administrator required'; end if;

  if op in ('mine','admin') then
    select * into strict cohort_row from academy_beta.cohort where singleton;
  else
    select * into strict cohort_row from academy_beta.cohort where singleton for update;
  end if;
  if op='open' then
    if cohort_row.active or cohort_row.accepted>=cohort_row.capacity then raise exception 'Cannot open this cohort'; end if;
    update academy_beta.cohort set active=true,opened_at=coalesce(opened_at,clock_timestamp()) where singleton;
  elsif op='pause' then
    if not cohort_row.active then raise exception 'Already closed'; end if;
    update academy_beta.cohort set active=false where singleton;
  elsif op in ('accept','decline') then
    if not cohort_row.active or cohort_row.accepted>=cohort_row.capacity then raise exception 'Applications closed'; end if;
    update academy_beta.applications a set
      status=case when op='accept' then 'accepted' else 'declined' end,
      decided_at=clock_timestamp(),reviewer=uid
      where a.id=(payload->>'id')::uuid and a.status='pending' and a.applicant<>uid;
    if not found then raise exception 'No pending application'; end if;
    if op='accept' then
      update academy_beta.cohort set accepted=accepted+1, active=(accepted+1<capacity)
        where singleton and active and accepted<capacity;
      if not found then raise exception 'Applications closed'; end if;
    end if;
  elsif op in ('mine','apply') then
    eligible := coalesce(cohort_row.active and joined>=cohort_row.opened_at and
      handle_name is not null and not manager,false);
    if op='apply' then
      if not eligible then raise exception 'Applications unavailable'; end if;
      note := btrim(regexp_replace(payload->>'reason','[[:space:]]+',' ','g'));
      if jsonb_typeof(payload->'reason') is distinct from 'string' or
        char_length(note) not between 10 and 300 then raise exception 'Invalid reason'; end if;
      insert into academy_beta.applications(applicant,device,level,reason)
        values(uid,payload->>'device',payload->>'level',note)
        on conflict (applicant) do nothing;
      if not found then raise exception 'Already applied'; end if;
    end if;
    select a.status into current_status from academy_beta.applications a where a.applicant=uid;
    result:=public.academy_beta_status100();
    if current_status='pending' and result->>'state'='full' then current_status:='not_selected'; end if;
    return result || jsonb_build_object('status',current_status,'eligible',eligible and current_status is null);
  end if;
  -- Only the verified administrator operations above reach this point.
  select jsonb_build_object('state',c.availability,'capacity',c.capacity,
    'accepted',c.accepted,'remaining',c.capacity-c.accepted)
    into strict result from academy_beta.cohort c where c.singleton;
  return result || jsonb_build_object(
    'pending',case when result->>'state'='full' then 0 else
      (select count(*) from academy_beta.applications a where a.status='pending') end,
    'entries',(select coalesce(jsonb_agg(to_jsonb(q) order by q.status desc,q.submitted,q.id),'[]'::jsonb)
      from (
        select a.id,p.handle,a.device,a.level,a.reason,a.status,a.submitted
        from academy_beta.applications a left join academy.players p on p.id='u:'||a.applicant::text
        where a.status='accepted' or (a.status='pending' and result->>'state'<>'full')
        order by a.status,a.submitted,a.id limit 60
      ) q)
  );
end; $$;
