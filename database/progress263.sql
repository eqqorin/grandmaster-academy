-- Academy v264. Apply once as a single transaction after records245, sync246,
-- coach255 and recall258. No backfill of student data or permissions.
-- Keep gma_next out of the exposed schemas and Realtime publications.
create schema gma_next;
revoke all on schema gma_next from public,anon,authenticated,service_role;

-- Raw records remain private. Linked adults read only checked projections
-- through the family, learning and desk RPCs. Preserve separate admin policies.
create or replace function gma_access.readable_pupils() returns setof uuid
language sql stable security definer set search_path='' as $$
 select auth.uid() where gma_access.valid_user()
$$;
revoke execute on function gma_access.readable_pupils() from public,anon;
grant execute on function gma_access.readable_pupils() to authenticated;

create table gma_next.position_families(
 family text primary key, skill text not null, answers text[] not null check(cardinality(answers)>0),
 unique(family,skill)
);
insert into gma_next.position_families values
 ('fm1','finish.mate','{d1d8}'),('fm2','finish.mate','{f3f1,f3d1}'),('fm3','finish.mate','{f7g7}'),
 ('dm1','defend.mate','{f2f3,f2f4,g2g3,g2g4,h2h3,h2h4}'),('dm2','defend.mate','{g7g6,g7g5}'),
 ('dm3','defend.mate','{d8e7,e8e7,d7d5,g7g6,f6h5,f6d5}'),
 ('wm1','win.material','{e3b6}'),('wm2','win.material','{e5f3}'),('wm3','win.material','{e2e6}'),
 ('pp1','promote.pawn','{c7c8q}'),('pp2','promote.pawn','{b2b1q}'),('pp3','promote.pawn','{b7c8q}'),
 ('ip1','improve.piece','{g1f3}'),('ip2','improve.piece','{b8c6}'),('ip3','improve.piece','{g1f3}'),
 ('kf1','knight.fork','{c5d7}'),('kf2','knight.fork','{e4f2}'),('kf3','knight.fork','{e5f7}');

create table gma_next.family_exposures(
 pupil uuid references auth.users(id) on delete cascade,
 family text references gma_next.position_families,
 seen timestamptz not null default now(),
 primary key(pupil,family)
);
create table gma_next.transfer_checks(
 pupil uuid not null, ticket text not null, game_id uuid not null, ply integer,
 skill text not null, family text not null,
 reviewed timestamptz not null default now(),
 opens timestamptz not null default now()+interval '48 hours',
 closes timestamptz not null default now()+interval '168 hours',
 started timestamptz, hinted boolean not null default false,
 outcome text check(outcome in ('clean','miss','assisted','expired')),
 correct boolean, resolved timestamptz,
 primary key(pupil,ticket), unique(pupil,game_id),
 foreign key(pupil,game_id) references gm.games(user_id,id) on delete cascade,
 foreign key(game_id,ply) references gm.game_moves(game_id,ply) on delete cascade,
 foreign key(family,skill) references gma_next.position_families(family,skill),
 check (opens<closes and (outcome is null)=(resolved is null)),
 check (started is null or (started>=opens and started<=closes))
);
create unique index reserved263 on gma_next.transfer_checks(pupil,family) where outcome is null;
create index source263 on gma_next.transfer_checks(game_id,ply);
create index history263 on gma_next.transfer_checks(pupil,reviewed desc);

-- Functional decision before supply selection. Reanalysis cannot replace an
-- earlier registration or turn a missing task into a different denominator.
create table gma_next.review_registrations(
 pupil uuid not null, game_id uuid not null, registered timestamptz not null default now(),
 supported boolean not null, first_review boolean not null, first_eligible boolean not null,
 analytics boolean not null default false,
 primary key(pupil,game_id),
 foreign key(pupil,game_id) references gm.games(user_id,id) on delete cascade,
 check (not first_eligible or supported)
);
create unique index first_review264 on gma_next.review_registrations(pupil) where first_review;
create unique index first_eligible264 on gma_next.review_registrations(pupil) where first_eligible;
create index cohort264 on gma_next.review_registrations(registered,pupil)
 where analytics and (first_review or first_eligible);

-- Opt-in is distinct from the earned ledger, so toggling never reissues points.
create table gma_next.xp_preferences(
 pupil uuid primary key references auth.users(id) on delete cascade,
 enabled boolean not null default false
);
create table gma_next.xp_events(
 pupil uuid references auth.users(id) on delete cascade, source_key text,
 study_day date not null default (now() at time zone 'UTC')::date,
 points integer not null check(points in (5,10)),
 primary key(pupil,source_key)
);
create index xp_day263 on gma_next.xp_events(pupil,study_day);
create function gma_next.award(who uuid, source_id text, amount integer)
returns void language plpgsql set search_path='' as $$
declare spent integer;
begin
 -- The same learner lock serializes concurrent XP events and preference changes.
 perform pg_advisory_xact_lock(hashtextextended(who::text,263));
 if not exists(select from gma_next.xp_preferences where pupil=who and enabled) then return; end if;
 select coalesce(sum(points),0) into spent from gma_next.xp_events
 where pupil=who and study_day=(now() at time zone 'UTC')::date;
 if spent+amount<=25 then
  insert into gma_next.xp_events(pupil,source_key,points)
  values(who,source_id,amount) on conflict do nothing;
 end if;
end $$;

create function gma_next.award_practice() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name='results' then
  perform gma_next.award(new.pupil,'lesson:'||new.lesson,5);
 elsif tg_table_name='recall258' and tg_op='UPDATE' then
  if old.due<=now() and new.hits=old.hits+1 and new.tries=old.tries+1 then
   perform gma_next.award(new.pupil,'recall:'||new.card||':'||new.tries,5);
  end if;
 end if;
 return null;
end $$;
create trigger lesson_xp263 after insert on gma_access.results for each row execute function gma_next.award_practice();
create trigger recall_xp263 after update on gm.recall258 for each row execute function gma_next.award_practice();

create function gma_next.available(who uuid, theme text) returns text
language sql stable set search_path='' as $$
 select f.family from gma_next.position_families f where f.skill=theme
 and not exists(select from gma_next.family_exposures x where x.pupil=who and x.family=f.family)
 and not exists(select from gma_next.transfer_checks t where t.pupil=who and t.family=f.family and t.outcome is null)
 order by f.family limit 1
$$;

-- One durable registration per owned, saved game. The browser never decides
-- an answer, release time or award. A retry returns the original verdict.
create function public.academy_progress263(op text,args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' as $$
declare
 me uuid:=auth.uid(); k text:=args->>'key'; f text:=args->>'family'; theme text:=args->>'skill';
 gid uuid; move_no integer; rec gma_next.transfer_checks; available_family text;
 picked text; blocked text[]; ok boolean; accepted boolean:=false; rows_json jsonb;
 new_registration boolean:=false;
begin
 if me is null or not gma_access.valid_user() or (args->>'owner')::uuid is distinct from me
    or octet_length(args::text)>70000 then raise exception 'Check session'; end if;
 if op is null or op not in ('read','xp','review','expose','start','hint','result') then raise exception 'Unknown action';end if;
 perform pg_advisory_xact_lock(hashtextextended(me::text,263));
 update gma_next.transfer_checks set outcome='expired',resolved=now()
 where pupil=me and outcome is null and closes<now();
 if op='xp' then
  if jsonb_typeof(args->'enabled') is distinct from 'boolean' then raise exception 'Check preference'; end if;
  insert into gma_next.xp_preferences values(me,(args->>'enabled')::boolean)
   on conflict(pupil) do update set enabled=excluded.enabled;
 elsif op in ('review','expose') then
  if op='review' then
   if coalesce(k,'') !~ '^[A-Za-z0-9_-]{1,96}$' or (theme is distinct from 'unsupported' and not exists(select from gma_next.position_families where skill=theme))
    then raise exception 'Check review'; end if;
   -- Match the existing records245 content key and recheck exact ownership,
   -- side, source and saved feedback. Do not save a second copy of the PGN.
   move_no:=(args->>'ply')::integer;
   select g.id into gid from gm.games g where g.user_id=me and g.mode='import'
    and g.match_key='review:'||md5(args->>'pgn')||(args->>'side')
    and g.side=args->>'side' and g.pgn=args->>'pgn'
    and exists(select from gm.feedback b where b.user_id=me and b.game_id=g.id)
    and (move_no is null or exists(select from gm.game_moves m where m.game_id=g.id and m.ply=move_no));
   if gid is null then raise exception 'Saved review required'; end if;
   if exists(select from gma_next.transfer_checks t where t.pupil=me and t.ticket=k and t.game_id<>gid)
    then raise exception 'Review key in use';end if;
   insert into gma_next.review_registrations(pupil,game_id,supported,first_review,first_eligible,analytics)
   values(me,gid,theme<>'unsupported',
     not exists(select from gma_next.review_registrations r where r.pupil=me and r.first_review),
     theme<>'unsupported' and not exists(select from gma_next.review_registrations r where r.pupil=me and r.first_eligible),
     coalesce((args->'analytics')='true'::jsonb,false))
   on conflict(pupil,game_id) do nothing;
   new_registration:=found;
   select coalesce(array_agg(value),'{}') into blocked from jsonb_array_elements_text(coalesce(args->'exclude','[]'));
  else
   if not exists(select from gma_next.position_families where family=f) then raise exception 'Check family'; end if;
   blocked:=array[f];
  end if;
  -- A family seen in ordinary study cannot become a new test. Retire or
  -- replace unstarted reservations without changing the review timestamp.
  insert into gma_next.family_exposures(pupil,family)
   select me,p.family from gma_next.position_families p where p.family=any(blocked) on conflict do nothing;
  for rec in select * from gma_next.transfer_checks where pupil=me and family=any(blocked)
     and outcome is null and started is null order by reviewed,ticket loop
    available_family:=gma_next.available(me,rec.skill);
    if available_family is null then
     update gma_next.transfer_checks set outcome='expired',resolved=now() where pupil=me and ticket=rec.ticket;
    else
     update gma_next.transfer_checks set family=available_family where pupil=me and ticket=rec.ticket;
    end if;
  end loop;
  if new_registration and theme<>'unsupported' then
   available_family:=gma_next.available(me,theme);
   if available_family is not null then
    insert into gma_next.transfer_checks(pupil,ticket,game_id,ply,skill,family)
    values(me,k,gid,move_no,theme,available_family);
   end if;
  end if;
 elsif op in ('start','hint','result') then
  select * into rec from gma_next.transfer_checks where pupil=me and ticket=k and family=f for update;
  if not found or now()<rec.opens or rec.outcome='expired' then raise exception 'Check unavailable'; end if;
  if rec.resolved is not null then
   if op<>'result' then raise exception 'Already answered';end if;
   ok:=rec.correct;
  elsif op='start' then
   if rec.started is null then
    insert into gma_next.family_exposures(pupil,family) values(me,f) on conflict do nothing;
    if not found then raise exception 'Already seen'; end if;
    update gma_next.transfer_checks set started=now() where pupil=me and ticket=k;
   end if;
   accepted:=true;
  elsif rec.started is null then raise exception 'Open the check first';
  elsif op='hint' then
   update gma_next.transfer_checks set hinted=true where pupil=me and ticket=k;
   accepted:=true;
  else
   picked:=args->>'move';
   if coalesce(picked,'') !~ '^[a-h][1-8][a-h][1-8][qrbn]?$' then raise exception 'Check move';end if;
   select picked=any(p.answers) into strict ok from gma_next.position_families p where p.family=f;
   rec.hinted:=rec.hinted or coalesce((args->>'hint')::boolean,false);
   update gma_next.transfer_checks set hinted=rec.hinted,correct=ok,resolved=now(),
    outcome=case when rec.hinted then 'assisted' when ok then 'clean' else 'miss' end
    where pupil=me and ticket=k;
   if ok and not rec.hinted then perform gma_next.award(me,'transfer:'||f,10);end if;
   accepted:=true;
  end if;
 end if;
 select coalesce(jsonb_agg(to_jsonb(q) order by q.reviewed desc),'[]') into rows_json from (
  select t.ticket as key,t.game_id as game,t.ply,t.skill,t.reviewed,t.opens,t.closes,t.family,
   t.started,t.hinted,t.outcome,t.resolved,t.correct from gma_next.transfer_checks t
   where t.pupil=me order by (t.resolved is null) desc,t.reviewed desc limit 64
 ) q;
 return jsonb_build_object('game',gid,'accepted',accepted,'correct',ok,'checks',rows_json,'now',now(),
 'enabled',exists(select from gma_next.xp_preferences where pupil=me and enabled),
 'xp',(select coalesce(sum(points),0) from gma_next.xp_events where pupil=me),
 'today',(select coalesce(sum(points),0) from gma_next.xp_events where pupil=me and study_day=(now() at time zone 'UTC')::date));
end $$;
revoke all on function public.academy_progress263(text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_progress263(text,jsonb) to authenticated;

-- Fixed UTC window and no filters, IDs, dates of individual activity or
-- per-student detail. The original review must also appear in the existing
-- consent-aware organic analytics view, on its original save timestamp.
create function public.academy_outcomes264() returns jsonb
language plpgsql stable security definer set search_path='' set timezone='UTC' as $$
declare cutoff date:=(now() at time zone 'UTC')::date-7; counts record; shape jsonb;
begin
 if not exists(select from gma_access.staff where user_id=auth.uid())
  or auth.jwt()->>'aal' is distinct from 'aal2' or not gma_access.valid_user()
  then raise insufficient_privilege;end if;
 with cohort as (
  select r.first_review,r.first_eligible,r.supported,
    t.reviewed=r.registered and not (t.outcome is not distinct from 'expired' and t.resolved<t.opens) as delivered,
    t.started>=r.registered+interval '48 hours' and t.started<=r.registered+interval '168 hours'
    and t.resolved>=t.started and t.resolved<=r.registered+interval '168 hours'
    and t.outcome in ('clean','miss','assisted') as attempted,
    t.outcome='clean' and not t.hinted and t.correct as clean
  from gma_next.review_registrations r
  join gm.games g on g.user_id=r.pupil and g.id=r.game_id
  left join gma_next.transfer_checks t on t.pupil=r.pupil and t.game_id=r.game_id
  where r.analytics and (r.first_review or r.first_eligible)
   and r.registered>=(cutoff-28)::timestamptz and r.registered<cutoff::timestamptz
   and exists(select from gma_stats.fact a where a.uid=r.pupil and a.ts=g.finished_at
    and a.kind='review' and a.segment='organic')
 )
 select count(*) filter(where first_review) reviewers,
  count(*) filter(where first_review and supported) covered,
  count(*) filter(where first_eligible) eligible,
  count(*) filter(where first_eligible and delivered) available,
  count(*) filter(where first_eligible and attempted) attempted,
  count(*) filter(where first_eligible and attempted and clean) clean
 into counts from cohort;
 shape:=jsonb_build_object('from',cutoff-28,'through',cutoff-1,'minimum',10);
 if counts.reviewers<10 or counts.eligible<10 then
  return shape||jsonb_build_object('suppressed',true);
 end if;
 return shape||jsonb_build_object('suppressed',false)||to_jsonb(counts);
end $$;
revoke all on function public.academy_outcomes264() from public,anon,authenticated;
grant execute on function public.academy_outcomes264() to authenticated;

-- Optional scopes. A new revision is issued on every change, and a closed
-- relationship cascades through consent history, acknowledgments and grants.
create table gma_next.link_scopes(
 link_id uuid references gma_access.links(id) on delete cascade,
 revision uuid default gen_random_uuid(), changed timestamptz not null default now(),
 revoked timestamptz, primary key(link_id,revision)
);
create unique index active_scope263 on gma_next.link_scopes(link_id) where revoked is null;

-- A coach may only see a selected, redacted game report for up to 30 days.
-- Link and learner are compared on each read as well as before each grant.
create table gma_next.game_grants(
 link_id uuid references gma_access.links(id) on delete cascade,
 pupil uuid not null, game_id uuid not null, expires timestamptz not null,
 primary key(link_id,game_id),
 foreign key(pupil,game_id) references gm.games(user_id,id) on delete cascade
);
create index shared_game263 on gma_next.game_grants(pupil,game_id);

-- Record only changes to the authoritative pool counter going forward.
-- Ignore initialization, resets and rating-only corrections as study events.
create table gma_next.rating_snapshots(
 player text, pool text, played integer, rating integer not null,
 captured timestamptz not null default now(),
 primary key(player,pool,played),
 foreign key(player,pool) references academy.clock_ratings(player,pool) on delete cascade
);
create function gma_next.capture_rating() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.player like 'u:%' and new.played>0 and new.rating is not null
   and (tg_op='INSERT' or new.played>old.played) then
  insert into gma_next.rating_snapshots(player,pool,played,rating)
   values(new.player,new.pool,new.played,new.rating) on conflict do nothing;
 end if;
 return null;
end $$;
create trigger pool_history263 after insert or update of played on academy.clock_ratings
 for each row execute function gma_next.capture_rating();

-- A reused task ID has a fresh issue each time its lesson is reassigned.
-- Editing an open lesson or its due date requires renewed acknowledgment.
create table gma_next.assignment_events(
 task_id uuid references gma_access.tasks(id) on delete cascade,
 issue uuid default gen_random_uuid(), lesson text not null, due date not null,
 issued timestamptz not null, acknowledged timestamptz, completed timestamptz,
 primary key(task_id,issue)
);
create unique index open_assignment263 on gma_next.assignment_events(task_id) where completed is null;
create function gma_next.record_task() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' and old.done is null then
  update gma_next.assignment_events set
   acknowledged=case when (lesson,due) is distinct from (new.lesson,new.due) then null else acknowledged end,
   lesson=new.lesson,due=new.due,completed=new.done
   where task_id=new.id and completed is null;
  if found then return null;end if;
 end if;
 insert into gma_next.assignment_events(task_id,lesson,due,issued,completed)
 values(new.id,new.lesson,new.due,new.issued,new.done);
 return null;
end $$;
create trigger task_history263 after insert or update on gma_access.tasks
 for each row execute function gma_next.record_task();

-- Closed-month totals are calculated on read from source events. No
-- permanently shareable reports, no external messages and no public URLs.
create function gma_next.period(who uuid, from_ts timestamptz, until_ts timestamptz)
returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object(
  'month',to_char(from_ts at time zone 'UTC','YYYY-MM'),
  'attempted',a.attempted,'solved',a.solved,'transfers',t.answered,'clean',t.clean,
  'lessons',(select count(*) from gm.lesson_progress where user_id=who and completed_at>=from_ts and completed_at<until_ts),
  'reviews',(select count(*) from gm.games where user_id=who and mode='import' and finished_at>=from_ts and finished_at<until_ts),
  'games',(select count(*) from gm.games where user_id=who and mode='online' and finished_at>=from_ts and finished_at<until_ts))
 from (select count(*) attempted,count(*) filter(where solved) solved from gm.attempts
        where user_id=who and attempted_at>=from_ts and attempted_at<until_ts) a,
      (select count(*) answered,count(*) filter(where outcome='clean') clean from gma_next.transfer_checks
        where pupil=who and resolved>=from_ts and resolved<until_ts and outcome in ('clean','assisted','miss')) t
$$;

-- Each aggregate excludes raw notes, moves, names, IDs and unscored sessions.
create function gma_next.report(who uuid) returns jsonb
language sql stable set search_path='' as $$
 with dates as (select date_trunc('month',now() at time zone 'UTC') at time zone 'UTC' as first_day),
 recent as (
   select puzzle_id,solved from gm.attempts where user_id=who and attempted_at>=now()-interval '90 days'
   order by attempted_at desc,id desc limit 120
 ), themes as (
   select substring(p.source_key from 8) as slug,count(*) as seen,count(*) filter(where a.solved) as solved
   from recent a join gm.puzzles p on p.id=a.puzzle_id
   join gma_access.lessons l on p.source_key='lesson:'||l.slug
   group by p.source_key
 ), rates as (
   select r.pool,r.played,r.rating,(r.captured at time zone 'UTC')::date as day,
    row_number() over(partition by r.pool order by r.played desc) as n
   from gma_next.rating_snapshots r where r.player='u:'||who::text and r.captured>=now()-interval '90 days'
 )
 select jsonb_build_object('current',gma_next.period(who,first_day,now()+interval '1 microsecond'),
   'closed',gma_next.period(who,first_day-interval '1 month',first_day),
   'earlier',gma_next.period(who,first_day-interval '2 months',first_day-interval '1 month'),
   'themes',coalesce((select jsonb_agg(to_jsonb(t) order by
     (seen>=5) desc,(solved+1.0)/(seen+2),seen desc,slug) from themes t),'[]'),
   'rates',coalesce((select jsonb_agg(to_jsonb(r)-'n' order by pool,played) from rates r where r.n<=12),'[]'))
 from dates
$$;

create function public.academy_family263(op text,args jsonb default '{}') returns jsonb
language plpgsql security definer set search_path='' set timezone='UTC' as $$
declare
 me uuid:=auth.uid(); rel gma_access.links; student boolean; enabled_now boolean;
 granted boolean; g_id uuid; card gma_access.tasks; result jsonb; selected jsonb;
begin
 if me is null or not gma_access.valid_user() or (args->>'owner')::uuid is distinct from me
    or octet_length(args::text)>1500 then raise exception 'Check session';end if;
 select l.* into rel from gma_access.links l
 join gma_access.roles r on r.person=l.adult and r.kind=l.kind and r.approved
 where l.id=(args->>'id')::uuid and l.adult_ok and l.pupil_ok
   and (me=l.pupil or (me=l.adult and auth.jwt()->>'aal'='aal2')) for update of l;
 if not found then raise exception 'Verified connection required';end if;
 student:=rel.pupil=me;
 if op in ('scope','share') then
  if not student or jsonb_typeof(args->'enabled') is distinct from 'boolean' then raise exception 'Student confirmation required';end if;
  granted:=(args->>'enabled')::boolean;
  if op='scope' then
   if granted then
    insert into gma_next.link_scopes(link_id) values(rel.id) on conflict do nothing;
   else
    update gma_next.link_scopes set revoked=now() where link_id=rel.id and revoked is null;
   end if;
  elsif op='share' and rel.kind='coach' then
   g_id:=(args->>'game')::uuid;
   if granted then
    insert into gma_next.game_grants(link_id,pupil,game_id,expires)
    select rel.id,me,g.id,now()+interval '30 days' from gm.games g
     where g.user_id=me and g.id=g_id and g.mode in ('online','import')
     on conflict(link_id,game_id) do update set expires=excluded.expires;
    if not found then raise exception 'Game unavailable';end if;
   else
    delete from gma_next.game_grants where link_id=rel.id and pupil=me and game_id=g_id;
   end if;
  else raise exception 'Wrong permission';end if;
 elsif op='ack' then
  if not student or rel.kind<>'coach' then raise exception 'Student confirmation required';end if;
  select * into card from gma_access.tasks where id=(args->>'task')::uuid and link=rel.id and done is null for update;
  if not found or card.lesson is distinct from args->>'lesson' or card.due is distinct from (args->>'due')::date then raise exception 'Refresh assignment';end if;
  insert into gma_next.assignment_events(task_id,lesson,due,issued,acknowledged)
  values(card.id,card.lesson,card.due,card.issued,now())
  on conflict(task_id) where completed is null do update set acknowledged=coalesce(gma_next.assignment_events.acknowledged,excluded.acknowledged);
 elsif op='game' then
  if student or rel.kind<>'coach' then raise exception 'Verified coach required';end if;
  select jsonb_build_object('side',g.side,'mode',g.mode,'date',g.finished_at::date,'result',g.result,
    'clock',g.time_control,'skill',t.skill,'ply',t.ply,
    'moves',(select jsonb_agg(m.uci order by m.ply) from gm.game_moves m where m.game_id=g.id and m.ply<=600))
    into selected from gma_next.game_grants x join gm.games g on g.user_id=x.pupil and g.id=x.game_id
    left join gma_next.transfer_checks t on t.pupil=g.user_id and t.game_id=g.id
    where x.link_id=rel.id and x.pupil=rel.pupil and x.game_id=(args->>'game')::uuid and x.expires>now();
  if selected is null then raise exception 'Game unavailable';end if;
  return selected;
 elsif op is distinct from 'read' then raise exception 'Unknown action';end if;

 select exists(select from gma_next.link_scopes where link_id=rel.id and revoked is null) into enabled_now;
 result:=jsonb_build_object('monthly',enabled_now);
 if not student and enabled_now then
   result:=result||jsonb_build_object('report',gma_next.report(rel.pupil));
 end if;
 if rel.kind='coach' then
  result:=result||jsonb_build_object(
   'acks',coalesce((select jsonb_agg(a.task_id) from gma_next.assignment_events a
      join gma_access.tasks t on t.id=a.task_id where t.link=rel.id and t.done is null and a.completed is null and a.acknowledged is not null),'[]'),
   'games',coalesce((select jsonb_agg(to_jsonb(v) order by v.expires desc nulls last,v.day desc,v.id)
     from (select g.id,g.mode,g.side,g.finished_at::date as day,g.result,g.time_control as clock,x.expires
         from gm.games g left join gma_next.game_grants x on x.pupil=g.user_id and x.game_id=g.id
          and x.link_id=rel.id and x.expires>now()
         where g.user_id=rel.pupil and g.mode in ('online','import') and (student or x.link_id is not null)
         order by x.expires desc nulls last,g.finished_at desc,g.id limit 40) v),'[]'));
 end if;
 return result;
end $$;
revoke all on function public.academy_family263(text,jsonb) from public,anon,authenticated;
grant execute on function public.academy_family263(text,jsonb) to authenticated;

alter table gma_next.position_families enable row level security;
alter table gma_next.family_exposures enable row level security;
alter table gma_next.transfer_checks enable row level security;
alter table gma_next.review_registrations enable row level security;
alter table gma_next.xp_preferences enable row level security;
alter table gma_next.xp_events enable row level security;
alter table gma_next.link_scopes enable row level security;
alter table gma_next.game_grants enable row level security;
alter table gma_next.assignment_events enable row level security;
alter table gma_next.rating_snapshots enable row level security;
revoke all on all functions in schema gma_next from public,anon,authenticated,service_role;
revoke all on all tables in schema gma_next from public,anon,authenticated,service_role;
