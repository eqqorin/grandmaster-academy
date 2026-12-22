-- One bounded first-visit summary, never an event stream. The daily table and
-- original API remain usable by installed clients throughout the upgrade.
alter table academy.usage_window115 add column session_start125 timestamptz not null default now();
create table academy.first_session125 (
  player text primary key references academy.players(id) on delete cascade,
  day date not null,
  last_seen timestamptz not null,
  stage smallint not null check(stage between 0 and 3),
  area text not null
);
create index first_session125_day on academy.first_session125(day);
alter table academy.first_session125 enable row level security;
revoke all on academy.first_session125 from public,anon,authenticated;

-- The legacy daily prune runs on the first authenticated write or report.
create function academy.prune_session125() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  delete from academy.first_session125 where day<new.pruned-89;
  return new;
end $$;
revoke all on function academy.prune_session125() from public,anon,authenticated;
create trigger prune_session125 after update of pruned on academy.usage_window115
  for each row when (new.pruned > old.pruned) execute function academy.prune_session125();

create function academy.retention125(op text,payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor text:='u:'||auth.uid()::text;
  today date:=(now() at time zone 'UTC')::date;
  boundary timestamptz:=now()-interval '30 minutes';
  installed timestamptz;
  launched timestamptz;
  since_day date;
  cohort_key text;
  code text;
  daily_code text;
  step_no smallint;
  result jsonb;
begin
  if jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>80 then
    raise invalid_parameter_value;
  end if;
  if op='track' then
    code:=payload->>'feature';
    if code is null or payload<>jsonb_build_object('feature',code) then raise invalid_parameter_value; end if;
    -- Reuse the signed-in, non-admin check, closed code list, daily dedup &
    -- expiry. Navigation and milestones do not inflate feature rankings.
    daily_code:=case when code in ('completed','puzzlelist','training','playmenu') then 'active' else code end;
    if academy.analytics115('track',jsonb_build_object('feature',daily_code)) is distinct from 'true'::jsonb then
      return '{"open":false}';
    end if;
    step_no:=case when code='completed' then 3
      when code in ('match','practice','puzzles','daily','rush','lessons','openings','youtube') then 2
      when code='active' then 0 else 1 end;
    -- Seed only a genuinely new profile. An existing first visit can cross
    -- midnight. Later sessions cannot reopen it or advance its milestones.
    insert into academy.first_session125 as s (player,day,last_seen,stage,area)
      select p.id,(p.created_at at time zone 'UTC')::date,now(),step_no,code
      from academy.players p cross join academy.usage_window115 w
      where p.id=actor and p.created_at>=w.session_start125
        and ((p.created_at>=boundary and (p.created_at at time zone 'UTC')::date=today)
          or exists(select from academy.first_session125 x where x.player=actor and x.last_seen>boundary))
    on conflict(player) do update set
      last_seen=greatest(s.last_seen,excluded.last_seen),
      area=case when excluded.stage>s.stage or
                (excluded.stage=s.stage and excluded.last_seen>=s.last_seen)
                then excluded.area else s.area end,
      stage=greatest(s.stage,excluded.stage)
    where s.last_seen>boundary;
    return jsonb_build_object('open',found);
  end if;
  if op is distinct from 'report' or not exists (
    select from academy.dashboard_admins a join auth.users u on u.id=a.user_id
      join auth.sessions s on s.user_id=u.id
    where a.user_id=auth.uid() and s.id::text=auth.jwt()->>'session_id'
      and u.email_confirmed_at is not null and u.deleted_at is null
      and not coalesce(u.is_anonymous,false) and (u.banned_until is null or u.banned_until<=now())
  ) then raise insufficient_privilege; end if;
  cohort_key:=payload->>'group';
  if cohort_key is null or cohort_key not in ('all','organic','beta','applicants')
    or jsonb_typeof(payload->'days') is distinct from 'number'
    or payload->>'days' not in ('1','7','30','90')
    or payload<>jsonb_build_object('days',payload->'days','group',cohort_key) then
    raise invalid_parameter_value;
  end if;
  update academy.usage_window115 set pruned=today where pruned<today;
  if found then delete from academy.usage115 where day<today-89; end if;
  select started,session_start125 into strict installed,launched from academy.usage_window115;
  since_day:=greatest((installed at time zone 'UTC')::date,today-(payload->>'days')::integer+1);

  -- Group whole profiles by current enrollment, including pre-approval days.
  -- Pending/declined applications cannot contaminate either comparison group.
  with activity as (
    select a.player,a.day,a.feature,p.created_at,(p.created_at at time zone 'UTC')::date joined
    from academy.usage115 a join academy.players p on p.id=a.player
    left join academy_beta.applications b on 'u:'||b.applicant::text=p.id
    where a.day between greatest(today-89,(installed at time zone 'UTC')::date) and today
      and not exists(select from academy.dashboard_admins m where 'u:'||m.user_id::text=a.player)
      and (cohort_key='all' or cohort_key=case when b.applicant is null then 'organic'
                when b.status='accepted' then 'beta' else 'applicants' end)
  ), people as (
    select player,joined,created_at,min(day) first_day,max(day) last_day,
      bool_or(day=joined and feature in
       ('match','practice','puzzles','daily','rush','lessons','openings','youtube')) started_play,
      bool_or(day=joined+1) d1,bool_or(day=joined+7) d7,bool_or(day=joined+30) d30
    from activity group by player,joined,created_at having max(day)>=since_day
  ), cohort as (
    select * from people where created_at>=installed and joined>=since_day and first_day=joined
  ), ranked as (
    select a.feature,count(distinct a.player) n,
      count(distinct a.player) filter(where a.day>p.first_day) repeaters
    from activity a join people p using(player)
    where a.day>=since_day and a.feature<>'active' group by a.feature
  ), visits as (
    select s.stage,s.area,s.last_seen>boundary ongoing
    from academy.first_session125 s join cohort c using(player)
    where s.day=c.joined and c.created_at>=launched
  ), exits as (
    select area,stage,count(*) n from visits where not ongoing and stage in (1,2)
    group by area,stage
  )
  select jsonb_build_object(
    'from',since_day,'to',today,'sessionFrom',(launched at time zone 'UTC')::date,
    'active',(select count(*) from people),
    'today',(select count(*) from people where last_day=today),
    'returning',(select count(*) from people where last_day>first_day),
    'features',(select coalesce(jsonb_agg(jsonb_build_object('code',feature,'players',n)
      order by n desc,feature),'[]'::jsonb) from ranked),
    'returnFeatures',(select coalesce(jsonb_agg(jsonb_build_object('code',feature,'players',repeaters)
      order by repeaters desc,feature),'[]'::jsonb) from ranked where repeaters>0),
    'session',(select jsonb_build_object('ongoing',count(*) filter(where ongoing),
      'home',count(*) filter(where not ongoing and stage=0),
      'browsed',count(*) filter(where not ongoing and stage=1),
      'started',count(*) filter(where not ongoing and stage=2),
      'completed',count(*) filter(where not ongoing and stage=3)) from visits),
    'exits',(select coalesce(jsonb_agg(jsonb_build_object('code',area,'players',n,'stage',stage)
       order by n desc,area),'[]'::jsonb) from exits),
    'new',count(*),'started',count(*) filter(where started_play),
    'back',count(*) filter(where started_play and last_day>joined),
    'eligible1',count(*) filter(where joined+1<today),'back1',count(*) filter(where joined+1<today and d1),
    'eligible7',count(*) filter(where joined+7<today),'back7',count(*) filter(where joined+7<today and d7),
    'eligible30',count(*) filter(where joined+30<today),'back30',count(*) filter(where joined+30<today and d30)
  ) into result from cohort;
  return result;
end $$;
revoke all on function academy.retention125(text,jsonb) from public,anon;
grant execute on function academy.retention125(text,jsonb) to authenticated;
create function public.academy_retention125(op text,payload jsonb default '{}') returns jsonb
language sql security invoker set search_path='' as $$ select academy.retention125(op,payload) $$;
revoke all on function public.academy_retention125(text,jsonb) from public,anon;
grant execute on function public.academy_retention125(text,jsonb) to authenticated;
