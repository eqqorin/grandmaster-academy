-- Aggregate only. No new browser identifiers or copies of private activity.
create schema gma_stats;
revoke all on schema gma_stats from public, anon, authenticated, service_role;
create table gma_stats.snapshot(
 ending date not null, segment text not null, report jsonb not null,
 refreshed timestamptz not null default now(), primary key(ending,segment)
);
create table gma_stats.brief(
 ending date primary key, observation text not null check(length(observation) between 1 and 500),
 hypothesis text check(length(hypothesis)<=400), experiment text not null check(length(experiment) between 1 and 500),
 created_at timestamptz not null default now()
);
alter table gma_stats.snapshot enable row level security;
alter table gma_stats.brief enable row level security;

-- Require same-day usage for the relevant feature. No opted-out-only days.
create view gma_stats.fact as
with usage as (
 select u.player,u.day,array_agg(u.feature) features
 from academy.usage115 u where u.day between (now() at time zone 'UTC')::date-89 and (now() at time zone 'UTC')::date-1
 group by 1,2
), activity as (
 select owner uid,received ts,'review' kind,null::boolean correct from gm.activity246 where kind='review'
 union all
 select user_id,attempted_at,'drill',case when not exists(
 select 1 from gm.attempts b where b.user_id=a.user_id and b.puzzle_id=a.puzzle_id and (b.attempted_at,b.id)<(a.attempted_at,a.id)
 ) then solved end from gm.attempts a
 union all select user_id,completed_at,'lesson',null from gm.lesson_progress where completed_at is not null
 union all select user_id,finished_at,'game',null from gm.games
)
select a.uid,a.ts,u.day,a.kind,a.correct,p.created_at joined,
 case when b.applicant is null then 'organic' when b.status='accepted' then 'beta' else 'applicants' end segment
from activity a join usage u on u.player='u:'||a.uid::text and u.day=(a.ts at time zone 'UTC')::date
join academy.players p on p.id=u.player
left join academy_beta.applications b on b.applicant=a.uid
where a.ts>=now()-interval '91 days'
and not exists(select from academy.dashboard_admins d where d.user_id=a.uid)
and case a.kind when 'review' then 'review'=any(u.features)
 when 'lesson' then 'lessons'=any(u.features)
 when 'game' then u.features && array['match','practice']
 else u.features && array['puzzles','daily','rush','lessons','openings'] end;

create function gma_stats.measure(cut date,grp text) returns jsonb
language sql stable set search_path='' as $$
with f as materialized (select * from gma_stats.fact where day>=cut-16 and day<cut and (grp='all' or segment=grp)),
weeks as (select cut-i*7 e from generate_series(0,1) i),
results as (
 select e,
 (select count(distinct uid) from f where day>=e-7 and day<e and kind<>'game') learners,
 (select count(*) from (select uid from f where day>=e-7 and day<e and kind<>'game' group by uid having count(distinct day)>=2) x) returning_count,
 (select count(*) from f where day>=e-7 and day<e and kind='lesson') lessons,
 (select count(*) from f where day>=e-7 and day<e and kind='game') games,
 (select count(correct) from f where day>=e-7 and day<e) graded,
 (select count(*) from f where day>=e-7 and day<e and correct) solved,
 (select count(distinct uid) from f where day>=e-7 and day<e and correct is not null) solvers,
 (select count(distinct uid) from f where day>=e-7 and day<e and kind='review') reviewed,
 r.eligible,r.followed
 from weeks cross join lateral (
 select count(*) eligible,count(*) filter(where exists(
 select from f where f.uid=x.uid and kind='drill' and ts>x.t and ts<=x.t+interval '48 hours')) followed
 from (select uid,min(ts) t from f where kind='review' and day>=e-9 and day<e-2 group by uid) x
 ) r
), members as (
 select distinct p.id,p.created_at from academy.players p join academy.usage115 u on u.player=p.id
 and u.day=(p.created_at at time zone 'UTC')::date
 left join academy_beta.applications b on 'u:'||b.applicant::text=p.id
 where u.day between cut-8 and cut-2 and not exists(select from academy.dashboard_admins d where 'u:'||d.user_id::text=p.id)
 and (grp='all' or grp=case when b.applicant is null then 'organic' when b.status='accepted' then 'beta' else 'applicants' end)
)
select jsonb_build_object('weeks',(select jsonb_agg(to_jsonb(results) order by e desc) from results),
 'joins',count(*),'activated',count(*) filter(where exists(select from f where 'u:'||uid::text=members.id and ts>=created_at and ts<created_at+interval '24 hours')))
 from members
$$;

create function gma_stats.refresh_stats() returns void language plpgsql set search_path='' as $$
declare cut date:=(now() at time zone 'UTC')::date;
begin
 insert into gma_stats.snapshot(ending,segment,report)
 select cut,s,gma_stats.measure(cut,s) from unnest(array['organic','all','beta','applicants']) s
 on conflict(ending,segment) do update set report=excluded.report,refreshed=now();
 delete from gma_stats.snapshot where ending<cut-395;
 delete from gma_stats.brief where ending<cut-395;
end $$;

create function public.academy_learning_stats(player_group text) returns jsonb
language plpgsql security definer stable set search_path='' as $$
declare cut date:=(now() at time zone 'UTC')::date;
begin
 if not exists(select from gma_access.staff where user_id=auth.uid()) then raise insufficient_privilege; end if;
 if player_group is null or player_group not in ('all','organic','beta','applicants') then raise invalid_parameter_value; end if;
 return jsonb_build_object(
 'current',(select report||jsonb_build_object('updated',refreshed) from gma_stats.snapshot where ending=cut and segment=player_group),
 'history',(select jsonb_agg(report->'weeks'->0 order by ending desc) from gma_stats.snapshot where segment=player_group and ending between cut-49 and cut and (cut-ending)%7=0),
 'brief',(select to_jsonb(b) from gma_stats.brief b where ending between cut-7 and cut order by ending desc limit 1),
 'videos',(select jsonb_agg(to_jsonb(v)) from (
 select source,video,count(distinct visitor) browsers,count(distinct account) accounts,
 count(distinct account) filter(where first_touch=1 and created_at between seen and seen+interval '168 hours') signups
 from (select v.*,p.created_at,row_number() over(partition by account order by seen,source,video,visitor) first_touch from academy.video_visits228 v left join academy.players p on p.id='u:'||v.account::text) attributed where seen>=now()-interval '28 days'
 group by 1,2 order by accounts desc,browsers desc,source,video limit 12) v));
end $$;
revoke all on all tables in schema gma_stats from public,anon,authenticated,service_role;
revoke all on all functions in schema gma_stats from public,anon,authenticated,service_role;
revoke all on function public.academy_learning_stats(text) from public,anon,authenticated,service_role;
grant execute on function public.academy_learning_stats(text) to authenticated;
select gma_stats.refresh_stats();
select cron.schedule('gma-learning-snapshot','7 0,6,12,18 * * *','select gma_stats.refresh_stats()');
notify pgrst,'reload schema';

do $test$
begin
 if has_function_privilege('anon','public.academy_learning_stats(text)','execute')
 or has_schema_privilege('authenticated','gma_stats','usage')
 or has_table_privilege('authenticated','gma_stats.snapshot','select') then raise exception 'access'; end if;
 begin
 perform public.academy_learning_stats('all');
 raise exception 'missing auth guard';
 exception when insufficient_privilege then null; end;
 if (select count(*) from gma_stats.snapshot where jsonb_array_length(report->'weeks')=2)<>4
 or exists(select from gma_stats.snapshot s cross join lateral jsonb_array_elements(s.report->'weeks') w
 where (w->>'solved')::int>(w->>'graded')::int or (w->>'returning_count')::int>(w->>'learners')::int or (w->>'followed')::int>(w->>'eligible')::int)
 then raise exception 'bad weekly data'; end if;
end $test$;
