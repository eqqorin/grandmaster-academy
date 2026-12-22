-- Read-only admin report. Keep the payout and application RPCs separate. A
-- dedicated private schema avoids granting access to other beta functions.
create schema academy_beta_view115;
revoke all on schema academy_beta_view115 from public, anon, authenticated;
grant usage on schema academy_beta_view115 to authenticated;

create function academy_beta_view115.dashboard(view_key text, search_term text, page_number integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  cohort academy_beta.cohort%rowtype;
  page_size constant integer := 15;
  result jsonb;
begin
  if not exists (
    select from academy.dashboard_admins a
      join auth.users u on u.id=a.user_id
      join auth.sessions s on s.user_id=u.id
    where u.id=auth.uid() and s.id::text=auth.jwt()->>'session_id'
      and u.email_confirmed_at is not null and u.deleted_at is null
      and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
  ) then
    raise exception 'Admin session required' using errcode='42501';
  end if;
  if page_number is null or page_number<1 or search_term is null or length(search_term)>64
     or view_key is null or view_key not in ('all','registered','older','none','applied','pending',
       'declined','not_selected','enrolled','active','completed','feedback','review','ready','sending','paid') then
    raise exception 'Invalid report request' using errcode='22023';
  end if;
  select * into strict cohort from academy_beta.cohort where singleton;

  -- Use signup time just as the application form does. Registration alone
  -- creates neither an application nor a reward. Only accepted tests have stages.
  with accounts as (
    select u.id, u.created_at, p.handle, a.id application_id, a.submitted, a.device,
           a.level, a.reason, a.decided_at,
           case when a.status='pending' and cohort.availability='full' then 'not_selected'
                else coalesce(a.status,'none') end as status
      from auth.users u
      left join academy.players p on p.id='u:'||u.id::text
      left join academy_beta.applications a on a.applicant=u.id
      where u.email_confirmed_at is not null and not coalesce(u.is_anonymous,false)
        and u.deleted_at is null and not exists(select from academy.dashboard_admins d where d.user_id=u.id)
  ), roster as (
    -- Preserve the payment count when an account is deleted. Do not recover a
    -- former player's name, contact details, application or written feedback.
    select a.*, a.created_at>=cohort.opened_at as recent,
           coalesce(a.id,p.application_id) sort_id,
           case when p.recorded_at is not null then 'paid'
                when p.application_id is not null then 'sending'
                when a.status='accepted' then coalesce(r.stage,'active') end as stage,
           r.reviewed_game is not null as reviewed, cardinality(r.puzzles) as puzzles,
           r.feedback, r.title, r.submitted_at, r.approved_at, p.started_at, p.recorded_at, p.amount_cents
      from accounts a
      full join academy_beta.payments p on p.application_id=a.application_id
      left join academy_beta.rewards r on r.application_id=a.application_id and a.status='accepted'
  ), totals as (
    select count(*) filter(where recent) registered,
           count(application_id) applied,
           count(*) filter(where status='pending') pending,
           count(*) filter(where status='accepted') enrolled,
           count(*) filter(where stage in ('review','ready','sending','paid')) completed,
           count(feedback) feedback,
           count(*) filter(where stage='review') review,
           count(*) filter(where stage='ready') ready,
           count(*) filter(where stage='sending') sending,
           count(*) filter(where stage='paid') paid,
           coalesce(sum(amount_cents) filter(where stage='paid'),0) as "paidCents"
      from roster
  ), matches as (
    select * from roster where
      (btrim(search_term)='' or strpos(lower(handle),lower(btrim(search_term)))>0)
      and case view_key
        when 'all' then true
        when 'registered' then recent
        when 'older' then not recent
        when 'applied' then application_id is not null
        when 'enrolled' then status='accepted'
        when 'completed' then stage in ('review','ready','sending','paid')
        when 'feedback' then feedback is not null
        when 'active' then stage='active'
        when 'review' then stage='review'
        when 'ready' then stage='ready'
        when 'sending' then stage='sending'
        when 'paid' then stage='paid'
        else status=view_key
      end
  ), paging as (
    select count(*) as matched,
           least(page_number,greatest(1,(count(*)+page_size-1)/page_size)) as page from matches
  ), entries as (
    select m.*, case when stage='sending' then 1 when stage='ready' then 2
        when stage='review' then 3 when status='pending' then 4 when stage='active' then 5 else 6 end priority,
        coalesce(recorded_at,started_at,approved_at,submitted_at,decided_at,submitted,created_at) as last_event
      from matches m
      order by priority,last_event desc,sort_id
      limit page_size offset (select (page-1)*page_size from paging)
  )
  select jsonb_build_object(
    'state',cohort.availability,'openedAt',cohort.opened_at,'capacity',cohort.capacity,'accepted',cohort.accepted,
    'counts',to_jsonb(t),'matched',q.matched,'page',q.page,'size',page_size,
    'items',coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'handle',e.handle,'registered',e.created_at,'closed',e.id is null,
        'status',e.status,'applied',e.submitted,'decided',e.decided_at,'device',e.device,'level',e.level,
        'reason',regexp_replace(e.reason,'[^[:space:]@]+@[^[:space:]@]+','[email removed]','g'),
        'stage',e.stage,'title',e.title,'submitted',e.submitted_at,
        'game',case when e.status='accepted' then e.reviewed or exists(
          select from academy.games g where ('u:'||e.id::text) in (g.w,g.b) and g.stamp>=e.decided_at
            and academy_beta.eligible_game(g,'u:'||e.id::text,e.decided_at)) end,
        'reviewed',case when e.status='accepted' then e.reviewed end,'puzzles',e.puzzles,
        'feedback',regexp_replace(e.feedback,'[^[:space:]@]+@[^[:space:]@]+','[email removed]','g'),
        'approved',e.approved_at,'started',e.started_at,'paid',e.recorded_at,
        'paidCents',case when e.recorded_at is not null then e.amount_cents end
      )) order by e.priority,e.last_event desc,e.sort_id) from entries e
    ),'[]'::jsonb)
  ) into result from totals t cross join paging q;
  return result;
end $$;
revoke all on function academy_beta_view115.dashboard(text,text,integer) from public,anon,authenticated;
grant execute on function academy_beta_view115.dashboard(text,text,integer) to authenticated;

create function public.academy_beta_dashboard115(view_key text default 'all', search_term text default '', page_number integer default 1)
returns jsonb language sql stable security invoker set search_path='' as $$
  select academy_beta_view115.dashboard(view_key,search_term,page_number)
$$;
revoke all on function public.academy_beta_dashboard115(text,text,integer) from public,anon,authenticated;
grant execute on function public.academy_beta_dashboard115(text,text,integer) to authenticated;
