-- Apply atomically after progress263. Enrolment starts on deployment and
-- closes after 28 days. D1 and D7 are completed UTC days after assignment.
-- D7 is the sole decision endpoint. Each account enters at most one test.
create table gma_next.retention_runs265 (
 test text primary key check(test in ('review','practice')),
 opened timestamptz not null default now(),
 closes timestamptz not null default now()+interval '672 hours',
 stopped timestamptz, final_metrics jsonb,
 check(closes>opened)
);
insert into gma_next.retention_runs265(test) values('review'),('practice');
create table gma_next.retention_people265 (
 pupil uuid primary key references auth.users(id) on delete cascade,
 test text not null references gma_next.retention_runs265(test),
 arm text not null check(arm in ('A','B')), assigned timestamptz not null
);
create table gma_next.retention_off265(
 pupil uuid primary key references auth.users(id) on delete cascade,
 ended boolean not null
);
-- Anonymous counts preserve the randomized denominator after removal. No key,
-- exact time, activity, role, profile or answer links a count back to a member.
create table gma_next.retention_removed265(
 test text references gma_next.retention_runs265(test), arm text, day date,
 n integer not null default 1, primary key(test,arm,day)
);
create index retention_group265 on gma_next.retention_people265(test,arm,assigned);
alter table gma_next.retention_runs265 enable row level security;
alter table gma_next.retention_people265 enable row level security;
alter table gma_next.retention_off265 enable row level security;
alter table gma_next.retention_removed265 enable row level security;
revoke all on gma_next.retention_runs265,gma_next.retention_people265,
 gma_next.retention_off265,gma_next.retention_removed265 from public,anon,authenticated,service_role;

-- Recorded return = at least one category-matched organic learning event.
-- The approved analytics view excludes administrators, applicants and
-- missing usage. No action after opt-out is attributed. Assignment stays
-- in the denominator even if a cue was never opened or the user withdrew.
create function gma_next.retention_metrics265(which text) returns jsonb
language sql stable set search_path='' set timezone='UTC' as $$
 with participants as (
  select pupil,arm,assigned::date as day
  from gma_next.retention_people265 where test=which
 ), outcomes as (
  select p.pupil,p.arm,p.day,
   bool_or(f.ts::date=p.day+1) as one_day,
   bool_or(f.ts::date=p.day+7) as seven_days
  from participants p left join gma_stats.fact f
   on f.uid=p.pupil and f.segment='organic'
   and f.kind in ('lesson','drill','review','game')
   and f.ts::date in (p.day+1,p.day+7)
  group by p.pupil,p.arm,p.day
 ), removed as (
  select arm,sum(n) withdrawn, sum(n) filter(where day+1<current_date) r1,
   sum(n) filter(where day+7<current_date) r7
  from gma_next.retention_removed265 where test=which group by arm
 ), totals as (
  select v.arm,count(o.pupil)+coalesce(r.withdrawn,0) assigned,
    coalesce(r.withdrawn,0) withdrawn,
    count(*) filter(where o.day+1<current_date)+coalesce(r.r1,0) n1,
    count(*) filter(where o.day+7<current_date)+coalesce(r.r7,0) n7,
    count(*) filter(where o.day+1<current_date and o.one_day) y1,
    count(*) filter(where o.day+7<current_date and o.seven_days) y7
  from (values('A'),('B')) v(arm) left join outcomes o on o.arm=v.arm
    left join removed r on r.arm=v.arm group by v.arm,r.withdrawn,r.r1,r.r7
 ), masked as (
  select *,min(assigned) over()>=10 visible,min(n1) over()>=10 show1,min(n7) over()>=10 show7
  from totals
 )
 select jsonb_object_agg(arm,jsonb_build_object(
   'assigned',case when visible then assigned end,
   'n1',case when show1 then n1 end,'y1',case when show1 then y1 end,
   'n7',case when show7 then n7 end,'y7',case when show7 then y7 end,
   'withdrawals',case when visible then withdrawn>0 end))
 from masked
$$;
revoke all on function gma_next.retention_metrics265(text) from public,anon,authenticated,service_role;

create function public.academy_retention265(op text,args jsonb)
returns jsonb language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
 me uuid:=auth.uid(); selected text; member gma_next.retention_people265;
 run gma_next.retention_runs265; results jsonb:='[]'; metrics jsonb; phase text; unlock_day date;
begin
 if me is null or not gma_access.valid_user() or (args->>'owner')::uuid is distinct from me
    or octet_length(args::text)>512 then raise exception 'Check session';end if;
 if op in ('stats','stop') then
  if auth.jwt()->>'aal' is distinct from 'aal2' or not exists(select from gma_access.staff where user_id=me)
   then raise insufficient_privilege;end if;
  if op='stop' then
   update gma_next.retention_runs265 set stopped=now()
   where test=args->>'test' and stopped is null and now()<closes;
   if not found then raise exception 'Experiment already closed';end if;
  end if;
  for run in select * from gma_next.retention_runs265 order by test loop
   unlock_day:=coalesce(run.stopped,run.closes)::date+8;
   phase:=case when run.stopped is not null then 'stopped'
    when now()<run.closes then 'open'
    when current_date<unlock_day then 'maturing'
    else 'final' end;
   metrics:=run.final_metrics;
   if metrics is null then
    -- The source view retains only completed days in its rolling window.
    -- Never report expired observations as failures.
    if current_date>run.opened::date+89 then phase:='expired';
    else
     metrics:=gma_next.retention_metrics265(run.test);
     if current_date>=unlock_day then
      update gma_next.retention_runs265 set final_metrics=metrics where test=run.test and final_metrics is null;
     end if;
    end if;
   end if;
   results:=results||jsonb_build_array(jsonb_build_object('test',run.test,'phase',phase,
    'opened',run.opened,'closes',run.closes,'stopped',run.stopped,'unlock',unlock_day,'arms',metrics));
  end loop;
  return jsonb_build_object('runs',results,'day',current_date);
 end if;
 if op is null or op not in ('assign','leave','resume') then raise exception 'Unknown request';end if;
 perform pg_advisory_xact_lock(hashtextextended(me::text,265));
 if op='leave' then
  delete from gma_next.retention_people265 where pupil=me returning * into member;
  if found then
   insert into gma_next.retention_removed265(test,arm,day) values(member.test,member.arm,member.assigned::date)
   on conflict(test,arm,day) do update set n=gma_next.retention_removed265.n+1;
  end if;
  insert into gma_next.retention_off265 values(me,member.test is not null) on conflict do nothing;
  return jsonb_build_object('state','off','ended',(select ended from gma_next.retention_off265 where pupil=me));
 end if;
 if args->'analytics' is distinct from 'true'::jsonb then return '{"state":"disabled"}';end if;
 if op='resume' then
  -- A pre-enrolment opt-out can be reversed. Never re-randomize a former participant.
  delete from gma_next.retention_off265 where pupil=me and not ended;
 end if;
 if exists(select from gma_next.retention_off265 where pupil=me) then
  return jsonb_build_object('state','off','ended',(select ended from gma_next.retention_off265 where pupil=me));
 end if;
 select * into member from gma_next.retention_people265 where pupil=me;
 if exists(select from academy.dashboard_admins where user_id=me)
   or exists(select from academy_beta.applications where applicant=me)
   or not exists(select from academy.players where id='u:'||me::text)
   then return '{"state":"inactive"}';end if;
 selected:=coalesce(member.test,case when exists(select from gm.activity246 where owner=me and kind='review')
  then 'practice' else 'review' end);
 select * into run from gma_next.retention_runs265 where test=selected for share;
 if not found or run.stopped is not null or now()<run.opened or now()>=run.closes then
  if member.test is not null then return '{"state":"observing"}';end if;
  return '{"state":"inactive"}';
 end if;
 if member.test is null then
  insert into gma_next.retention_people265(pupil,test,arm,assigned)
  values(me,selected,case when random()<0.5 then 'A' else 'B' end,now()) returning * into member;
 end if;
 -- One cue per assignment day. Later visits do not switch tracks.
 return jsonb_build_object('state','active','test',member.test,'show',
   member.arm='B' and member.assigned::date=current_date);
end $$;
revoke all on function public.academy_retention265(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.academy_retention265(text,jsonb) to authenticated;
