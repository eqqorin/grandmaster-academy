-- Daily sets, never an event stream. No client identifiers, clocks, paths,
-- chess data or text are accepted. A profile deletion removes its whole set.
create table academy.usage115 (
  player text not null references academy.players(id) on delete cascade,
  day date not null,
  feature text not null check (feature in (
    'active','online','match','practice','puzzles','daily','rush','lessons','openings',
    'youtube','friends','watch','review','chat','weekly','referrals','rewards'
  )),
  primary key(player,day,feature)
);
create index usage115_day on academy.usage115(day);
-- Keep the collection boundary even if every profile is subsequently deleted.
create table academy.usage_window115 (
  singleton boolean primary key default true check (singleton),
  started timestamptz not null default now(),
  pruned date not null default (now() at time zone 'UTC')::date
);
insert into academy.usage_window115 default values;
alter table academy.usage115 enable row level security;
alter table academy.usage_window115 enable row level security;
revoke all on academy.usage115,academy.usage_window115 from public,anon,authenticated;

create function academy.analytics115(op text,payload jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  uid uuid:=auth.uid();
  actor text:='u:'||uid::text;
  is_admin boolean;
  today date:=(now() at time zone 'UTC')::date;
  cutoff date:=today-89;
  since_date date;
  installed timestamptz;
  code text;
  report jsonb;
begin
  if uid is null or not exists (
    select from auth.users u where u.id=uid and u.email_confirmed_at is not null
      and u.deleted_at is null and not coalesce(u.is_anonymous,false)
      and (u.banned_until is null or u.banned_until<=now())
  ) then raise insufficient_privilege; end if;
  is_admin:=exists(select from academy.dashboard_admins a where a.user_id=uid);
  if op='track' then
    if is_admin or not exists(select from academy.players p where p.id=actor) then return 'false'; end if;
  elsif op is distinct from 'report' or not is_admin then
    raise insufficient_privilege;
  end if;
  if jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>64 then
    raise invalid_parameter_value;
  end if;
  -- Prune once on the first authorized request each UTC day. Reports also
  -- enforce the cutoff independently of garbage collection.
  update academy.usage_window115 set pruned=today where pruned<today;
  if found then delete from academy.usage115 where day<cutoff; end if;

  if op='track' then
    code:=payload->>'feature';
    if code is null or payload<>jsonb_build_object('feature',code) then
      raise invalid_parameter_value;
    end if;
    -- The table constraint is the server-side allowlist. One row per code
    -- suffices even when multiple tabs, retries or devices send it.
    insert into academy.usage115(player,day,feature) values(actor,today,code)
      on conflict do nothing;
    return 'true';
  end if;

  if payload->>'days' is null or payload->>'days' not in ('1','7','30','90')
    or payload<>jsonb_build_object('days',payload->'days') then
    raise invalid_parameter_value;
  end if;
  select started into installed from academy.usage_window115;
  since_date:=greatest((installed at time zone 'UTC')::date,today-(payload->>'days')::integer+1);

  with activity as (
    select a.player,a.day,a.feature,p.created_at,
      (p.created_at at time zone 'UTC')::date as joined
    from academy.usage115 a join academy.players p on p.id=a.player
    where a.day between greatest(cutoff,(installed at time zone 'UTC')::date) and today
      and not exists(select from academy.dashboard_admins m where 'u:'||m.user_id::text=a.player)
  ), people as (
    select player,joined,created_at,min(day) as first_day,max(day) as last_day,
      bool_or(day=joined and feature in
        ('match','practice','puzzles','daily','rush','lessons','openings','youtube')) as started_play,
      bool_or(day=joined+1) as day_one, bool_or(day=joined+7) as day_seven
    from activity group by player,joined,created_at having max(day)>=since_date
  ), cohort as (
    -- Only profiles observed on their creation day. No inference about
    -- unobserved signups, opted-out devices or pre-launch days.
    select * from people where created_at>=installed and joined>=since_date and first_day=joined
  ), ranked as (
    select feature,count(distinct player) as n from activity
    where day>=since_date and feature<>'active' group by feature
  )
  select jsonb_build_object(
    'from',since_date,'to',today,
    'active',(select count(*) from people),
    'returning',(select count(*) from people where first_day<last_day),
    'today',(select count(*) from people where last_day=today),
    'features',(select coalesce(jsonb_agg(jsonb_build_object('code',feature,'players',n)
      order by n desc,feature),'[]'::jsonb) from ranked),
    'new',count(*),
    'started',count(*) filter(where started_play),
    'back',count(*) filter(where started_play and last_day>joined),
    'eligible1',count(*) filter(where joined+1<today),
    'back1',count(*) filter(where joined+1<today and day_one),
    'eligible7',count(*) filter(where joined+7<today),
    'back7',count(*) filter(where joined+7<today and day_seven)
  ) into report from cohort;
  return report;
end $$;

revoke all on function academy.analytics115(text,jsonb) from public,anon;
grant execute on function academy.analytics115(text,jsonb) to authenticated;
create function public.academy_analytics115(op text,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$select academy.analytics115(op,payload)$$;
revoke all on function public.academy_analytics115(text,jsonb) from public,anon;
grant execute on function public.academy_analytics115(text,jsonb) to authenticated;
