-- The first Cup starts on the Monday of launch week. Earlier Rush history
-- remains available on the regular leaderboard without granting Cup titles.
create table academy.weekly_launch115 (
  singleton boolean primary key default true check(singleton),
  monday date not null check(extract(isodow from monday)=1)
);
alter table academy.weekly_launch115 enable row level security;
revoke all on academy.weekly_launch115 from public,anon,authenticated;
insert into academy.weekly_launch115(monday)
  values(date_trunc('week',now() at time zone 'America/Los_Angeles')::date);

-- Follow rush_board's definition of a completed run. A ranked player who
-- closes the app still finishes at the deadline, even if ended remains null.
create index rush_weekly115 on academy.rush_runs
  (least(ended,deadline),player) include(score)
  where mode='3' and phase='mixed' and score>0;

-- Half-open local calendar boundaries also work on 23- and 25-hour days.
-- No client score, submission, scheduled task or winner login is required.
create function academy.weekly_scores115(first_day date,after_day date)
returns table(monday date,player text,points bigint,days integer,bests jsonb,place bigint)
language sql stable security invoker set search_path='' as $$
  with daily as (
    select r.player,(least(r.ended,r.deadline) at time zone 'America/Los_Angeles')::date as day,
           max(r.score) as best
      from academy.rush_runs r
     where r.mode='3' and r.phase='mixed' and r.score>0
       and least(r.ended,r.deadline)>=
         (greatest(first_day,(select monday from academy.weekly_launch115))::timestamp at time zone 'America/Los_Angeles')
       and least(r.ended,r.deadline)<(after_day::timestamp at time zone 'America/Los_Angeles')
       and least(r.ended,r.deadline)<=now()
     group by 1,2
  ), totals as (
    select date_trunc('week',d.day::timestamp)::date as monday,d.player,sum(d.best) as points,
           count(*)::int as days,jsonb_object_agg(extract(isodow from d.day)::int,d.best) as bests
      from daily d
     group by 1,2
  )
  select t.*,rank() over(partition by t.monday order by t.points desc) from totals t
$$;

-- A nested reward lookup can count all titles without exposing the player's
-- internal identifier or providing a way to ask for arbitrary private scores.
create function academy.weekly_wins115(player_id text) returns integer
language sql stable security invoker set search_path='' as $$
  select count(*)::int from academy.weekly_scores115(
    (select monday from academy.weekly_launch115),
    date_trunc('week',now() at time zone 'America/Los_Angeles')::date
  ) s where s.player=player_id and s.place=1
$$;
revoke all on function academy.weekly_scores115(date,date),academy.weekly_wins115(text)
  from public,anon,authenticated;

create function academy.weekly115() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare
  me text:='u:'||auth.uid()::text;
  today date:=(now() at time zone 'America/Los_Angeles')::date;
  monday115 date:=date_trunc('week',today::timestamp)::date;
  result jsonb;
begin
  if not exists (
    select from auth.users u join academy.players p on p.id=me
     where u.id=auth.uid() and u.email_confirmed_at is not null and p.handle is not null
       and u.deleted_at is null and not coalesce(u.is_anonymous,false)
       and (u.banned_until is null or u.banned_until<=now())
  ) then return '{"error":"membership"}'; end if;

  with standings as (
    select s.*,p.handle,s.player=me as mine
      from academy.weekly_scores115(monday115-7,monday115+7) s
      join academy.players p on p.id=s.player and p.handle is not null
  ), boards as (
    select s.monday,jsonb_agg(jsonb_build_object(
      'handle',s.handle,'mine',s.mine,'points',s.points,'days',s.days,'place',s.place
    ) order by s.place,lower(s.handle),s.handle) as leaders
      from standings s where s.place<=25 or s.mine group by s.monday
  )
  select jsonb_build_object(
    'monday',monday115,'day',extract(isodow from today)::int,
    'refreshMs',ceil(extract(epoch from (((today+1)::timestamp at time zone 'America/Los_Angeles')-now()))*1000),
    'active',(select case when mode='3' and phase='mixed' then 'cup' else 'other' end
                from academy.rush_runs where player=me and ended is null and deadline>now() limit 1),
    'bests',coalesce((select bests from standings where mine and monday=monday115),'{}'::jsonb),
    'current',coalesce((select leaders from boards where monday=monday115),'[]'::jsonb),
    'previous',coalesce((select leaders from boards where monday=monday115-7),'[]'::jsonb)
  ) into result;
  return result;
end $$;
create function public.academy_weekly115() returns jsonb
language sql stable security invoker set search_path='' as $$ select academy.weekly115() $$;
revoke all on function academy.weekly115(),public.academy_weekly115() from public,anon,authenticated;
grant usage on schema academy to authenticated;
grant execute on function academy.weekly115(),public.academy_weekly115() to authenticated;
