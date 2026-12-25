-- Reduced schema for isolated planner, authorization and workload tests.
-- Use only in a fresh disposable CI database. No external services.
create role authenticated;
create schema academy;
create schema academy_shorts;
create schema gm;
create schema gma_access;
create schema gma_next;
create schema auth;
grant usage on schema gm,auth,gma_access to authenticated;
create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
create table auth.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,is_anonymous bool,banned_until timestamptz);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create index on auth.sessions(user_id);
create table academy.dashboard_admins(user_id uuid primary key);
create table academy.event117(singleton boolean, id uuid, host text, starts timestamp with time zone, ends timestamp with time zone);
create table academy.games(id uuid, w text, b text, reserved text, kind text, rated boolean, seconds integer, inc integer, moves text[], white_ms bigint, black_ms bigint, stamp timestamp with time zone, result text, reason text, delta integer, offer text, version integer);
create table academy.pin112(singleton boolean, author text, body text, sent timestamp with time zone);
create table academy.presence(device text, who text, seen timestamp with time zone, away boolean);
create table academy.reactions113(actor_id text, dm uuid, post uuid, emoji text);
create table academy.views240(visitor uuid, test integer, arm integer, device text, source text, campaign text, seen timestamp with time zone, member uuid, steps jsonb);
create table academy.wait_samples(matched timestamp with time zone, seconds integer, inc integer, rated boolean, elapsed integer);
create table academy.welcome_messages111(recipient text, sender text, body text, sent_at timestamp with time zone, read_at timestamp with time zone);
create table academy_shorts.publisher(singleton boolean, uid uuid);
create table gm.attempts(id uuid, user_id uuid, puzzle_id uuid, moves_uci text[], solved boolean, elapsed_ms integer, attempted_at timestamp with time zone);
create table gm.enrollments(user_id uuid, curriculum_id uuid, enrolled_at timestamp with time zone);
create table gm.feedback(id uuid, user_id uuid, game_id uuid, ply integer, attempt_id uuid, curriculum_id uuid, lesson_id uuid, model text, prompt_version text, rating_snapshot smallint, advice text, created_at timestamp with time zone);
create table gm.game_moves(game_id uuid, ply integer, uci text, san text, clock_ms integer, eval_cp integer, mate_in integer);
create table gm.games(id uuid, user_id uuid, match_key text, opponent_id uuid, side text, mode text, rated boolean, time_control text, result text, pgn text, finished_at timestamp with time zone);
create table gm.lesson_progress(user_id uuid, curriculum_id uuid, lesson_id uuid, step_index integer, mastery smallint, last_studied_at timestamp with time zone, completed_at timestamp with time zone, next_review_at timestamp with time zone);
create table gm.lesson_puzzles(lesson_id uuid, puzzle_id uuid, position integer);
create table gm.profiles(user_id uuid, handle text, training_rating smallint, time_zone text, created_at timestamp with time zone);
create table gm.puzzles(id uuid, fen text, rating smallint, themes text[], source_key text, published boolean);
create table gm.recall258(pupil uuid, card smallint, tries integer, hits integer, streak integer, due timestamp with time zone, answered timestamp with time zone);
create table gm.subscriptions(user_id uuid, topic text, channel text, opted_in_at timestamp with time zone, opted_out_at timestamp with time zone);
create table gma_access.history(actor uuid, event text, subject uuid, kind text, pupil uuid, happened timestamp with time zone);
create table gma_access.links(id uuid, adult uuid, kind text, pupil uuid, adult_ok boolean, pupil_ok boolean, expires timestamp with time zone);
create table gma_access.results(pupil uuid, lesson text, studied timestamp with time zone);
create table gma_access.tasks(id uuid, link uuid, lesson text, due date, issued timestamp with time zone, done timestamp with time zone);
create table gma_next.adults265(pupil uuid, state text, asked timestamp with time zone, checked timestamp with time zone, reviewer uuid, expires timestamp with time zone, token uuid);
create table gma_next.family_exposures(pupil uuid, family text, seen timestamp with time zone);
create table gma_next.league_entries265(week date, pupil uuid, alias text, sharing boolean, attempts integer, score integer);
create table gma_next.transfer_checks(pupil uuid, ticket text, game_id uuid, ply integer, skill text, family text, reviewed timestamp with time zone, opens timestamp with time zone, closes timestamp with time zone, started timestamp with time zone, hinted boolean, outcome text, correct boolean, resolved timestamp with time zone);
create table public.academy_progress(owner uuid, revision bigint, payload jsonb, modified timestamp with time zone);
create table public.coach_signal255(coach uuid, revision uuid);
CREATE INDEX wait_sample_time ON academy.wait_samples USING btree (matched);
CREATE UNIQUE INDEX welcome_messages111_pkey ON academy.welcome_messages111 USING btree (recipient);
CREATE INDEX welcome_messages111_sender_recipient149 ON academy.welcome_messages111 USING btree (sender, recipient);
CREATE UNIQUE INDEX academy_progress_pkey ON public.academy_progress USING btree (owner);
CREATE UNIQUE INDEX games_pkey ON academy.games USING btree (id);
CREATE INDEX game_white ON academy.games USING btree (w, stamp DESC);
CREATE INDEX game_black ON academy.games USING btree (b, stamp DESC);
CREATE INDEX game_pending ON academy.games USING btree (stamp) WHERE (result IS NULL);
CREATE INDEX game_rated ON academy.games USING btree (stamp) WHERE (rated AND (result IS NOT NULL));
CREATE INDEX finished_rated ON academy.games USING btree (stamp) WHERE (rated AND (result = ANY (ARRAY['1-0'::text, '0-1'::text, '1/2-1/2'::text])));
CREATE INDEX academy_watch_active ON academy.games USING btree (stamp DESC) WHERE ((kind = 'queue'::text) AND (b IS NOT NULL) AND (result IS NULL));
CREATE INDEX player_archive_white ON academy.games USING btree (w, stamp DESC, id DESC) WHERE ((kind = 'queue'::text) AND (result = ANY (ARRAY['1-0'::text, '0-1'::text, '1/2-1/2'::text])));
CREATE INDEX player_archive_black ON academy.games USING btree (b, stamp DESC, id DESC) WHERE ((kind = 'queue'::text) AND (result = ANY (ARRAY['1-0'::text, '0-1'::text, '1/2-1/2'::text])));
CREATE INDEX open_search_v69 ON academy.games USING btree (stamp DESC) WHERE ((kind = 'queue'::text) AND (b IS NULL) AND (reserved IS NULL) AND (result IS NULL));
CREATE UNIQUE INDEX views240_pkey ON academy.views240 USING btree (visitor);
CREATE UNIQUE INDEX views240_member_key ON academy.views240 USING btree (member);
CREATE INDEX views240_seen ON academy.views240 USING btree (seen);
CREATE UNIQUE INDEX pin112_pkey ON academy.pin112 USING btree (singleton);
CREATE UNIQUE INDEX presence_pkey ON academy.presence USING btree (device);
CREATE INDEX presence_seen ON academy.presence USING btree (seen);
CREATE UNIQUE INDEX reactions113_dm_actor_id_key ON academy.reactions113 USING btree (dm, actor_id);
CREATE UNIQUE INDEX reactions113_post_actor_id_key ON academy.reactions113 USING btree (post, actor_id);
CREATE INDEX reactions113_by_actor ON academy.reactions113 USING btree (actor_id);
CREATE UNIQUE INDEX event117_pkey ON academy.event117 USING btree (singleton);
CREATE UNIQUE INDEX event117_id_key ON academy.event117 USING btree (id);
CREATE UNIQUE INDEX results_pkey ON gma_access.results USING btree (pupil, lesson);
CREATE UNIQUE INDEX links_pkey ON gma_access.links USING btree (id);
CREATE UNIQUE INDEX links_adult_kind_pupil_key ON gma_access.links USING btree (adult, kind, pupil);
CREATE INDEX links_pupil ON gma_access.links USING btree (pupil);
CREATE UNIQUE INDEX tasks_pkey ON gma_access.tasks USING btree (id);
CREATE UNIQUE INDEX tasks_link_lesson_key ON gma_access.tasks USING btree (link, lesson);
CREATE INDEX history_actor ON gma_access.history USING btree (actor, happened);
CREATE UNIQUE INDEX profiles_pkey ON gm.profiles USING btree (user_id);
CREATE INDEX profiles_handle ON gm.profiles USING btree (lower(handle));
CREATE UNIQUE INDEX enrollments_pkey ON gm.enrollments USING btree (user_id, curriculum_id);
CREATE INDEX enrollment_roster ON gm.enrollments USING btree (curriculum_id);
CREATE UNIQUE INDEX lesson_progress_pkey ON gm.lesson_progress USING btree (user_id, curriculum_id, lesson_id);
CREATE INDEX progress_lesson ON gm.lesson_progress USING btree (curriculum_id, lesson_id);
CREATE INDEX progress_due ON gm.lesson_progress USING btree (user_id, next_review_at) WHERE (next_review_at IS NOT NULL);
CREATE UNIQUE INDEX puzzles_pkey ON gm.puzzles USING btree (id);
CREATE UNIQUE INDEX puzzles_source_key_key ON gm.puzzles USING btree (source_key);
CREATE INDEX puzzles_band ON gm.puzzles USING btree (rating, id) WHERE published;
CREATE INDEX puzzles_themes ON gm.puzzles USING gin (themes) WHERE published;
CREATE UNIQUE INDEX lesson_puzzles_pkey ON gm.lesson_puzzles USING btree (lesson_id, puzzle_id);
CREATE UNIQUE INDEX lesson_puzzles_lesson_id_position_key ON gm.lesson_puzzles USING btree (lesson_id, "position");
CREATE INDEX lesson_puzzles_reverse ON gm.lesson_puzzles USING btree (puzzle_id);
CREATE UNIQUE INDEX attempts_pkey ON gm.attempts USING btree (id);
CREATE UNIQUE INDEX attempts_user_id_id_key ON gm.attempts USING btree (user_id, id);
CREATE INDEX attempts_history ON gm.attempts USING btree (user_id, attempted_at DESC, id DESC);
CREATE INDEX attempts_puzzle ON gm.attempts USING btree (puzzle_id, user_id, attempted_at DESC);
CREATE UNIQUE INDEX games_pkey ON gm.games USING btree (id);
CREATE UNIQUE INDEX games_user_id_match_key_key ON gm.games USING btree (user_id, match_key);
CREATE UNIQUE INDEX games_user_id_id_key ON gm.games USING btree (user_id, id);
CREATE INDEX games_history ON gm.games USING btree (user_id, finished_at DESC, id DESC);
CREATE INDEX games_opponent ON gm.games USING btree (opponent_id) WHERE (opponent_id IS NOT NULL);
CREATE INDEX games_source245 ON gm.games USING btree (match_key);
CREATE UNIQUE INDEX game_moves_pkey ON gm.game_moves USING btree (game_id, ply);
CREATE UNIQUE INDEX feedback_pkey ON gm.feedback USING btree (id);
CREATE INDEX feedback_history ON gm.feedback USING btree (user_id, created_at DESC, id DESC);
CREATE INDEX feedback_move ON gm.feedback USING btree (game_id, ply) WHERE (game_id IS NOT NULL);
CREATE INDEX feedback_attempt ON gm.feedback USING btree (attempt_id) WHERE (attempt_id IS NOT NULL);
CREATE INDEX feedback_lesson ON gm.feedback USING btree (user_id, curriculum_id, lesson_id) WHERE (lesson_id IS NOT NULL);
CREATE UNIQUE INDEX feedback_review245 ON gm.feedback USING btree (user_id, game_id, model, prompt_version) WHERE ((game_id IS NOT NULL) AND (ply IS NULL));
CREATE UNIQUE INDEX coach_signal255_pkey ON public.coach_signal255 USING btree (coach);
CREATE UNIQUE INDEX subscriptions_pkey ON gm.subscriptions USING btree (user_id, topic, channel);
CREATE INDEX subscriptions_active ON gm.subscriptions USING btree (topic, channel, user_id) WHERE (opted_out_at IS NULL);
CREATE UNIQUE INDEX recall258_pkey ON gm.recall258 USING btree (pupil, card);
CREATE UNIQUE INDEX family_exposures_pkey ON gma_next.family_exposures USING btree (pupil, family);
CREATE UNIQUE INDEX transfer_checks_pkey ON gma_next.transfer_checks USING btree (pupil, ticket);
CREATE UNIQUE INDEX transfer_checks_pupil_game_id_key ON gma_next.transfer_checks USING btree (pupil, game_id);
CREATE UNIQUE INDEX reserved263 ON gma_next.transfer_checks USING btree (pupil, family) WHERE (outcome IS NULL);
CREATE INDEX source263 ON gma_next.transfer_checks USING btree (game_id, ply);
CREATE INDEX history263 ON gma_next.transfer_checks USING btree (pupil, reviewed DESC);
CREATE UNIQUE INDEX adults265_pkey ON gma_next.adults265 USING btree (pupil);
CREATE UNIQUE INDEX adults265_token_key ON gma_next.adults265 USING btree (token);
CREATE INDEX adults_queue265 ON gma_next.adults265 USING btree (state, asked);
CREATE UNIQUE INDEX league_entries265_pkey ON gma_next.league_entries265 USING btree (week, pupil);
CREATE UNIQUE INDEX league_entries265_week_alias_key ON gma_next.league_entries265 USING btree (week, alias);
CREATE UNIQUE INDEX publisher_pkey ON academy_shorts.publisher USING btree (singleton);
CREATE OR REPLACE FUNCTION gma_access.valid_user()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select exists(select from auth.users u join auth.sessions s on s.user_id=u.id
 where u.id=auth.uid() and s.id::text=auth.jwt()->>'session_id' and (s.not_after is null or s.not_after>now())
 and u.email_confirmed_at is not null and u.deleted_at is null and not coalesce(u.is_anonymous,false)
 and (u.banned_until is null or u.banned_until<=now()))
$function$
;
create view gma_access.staff as select user_id from academy.dashboard_admins where user_id=auth.uid() and auth.jwt()->>'aal'='aal2' and gma_access.valid_user();
CREATE OR REPLACE FUNCTION gma_access.record_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists(select 1 from gma_access.staff where user_id=auth.uid())
$function$
;
CREATE OR REPLACE FUNCTION gma_access.readable_task_links()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select l.id from gma_access.links l
  where l.kind='coach' and l.adult_ok and l.pupil_ok
    and l.pupil in (select gma_access.readable_pupils())
$function$
;
CREATE OR REPLACE FUNCTION gma_access.readable_pupils()
 RETURNS SETOF uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
 select auth.uid() where gma_access.valid_user()
$function$
;
alter table gma_access.links enable row level security;
create policy own_link on gma_access.links for SELECT to authenticated using (((pupil = ( SELECT auth.uid() AS uid)) OR ((adult = ( SELECT auth.uid() AS uid)) AND (( SELECT (auth.jwt() ->> 'aal'::text)) = 'aal2'::text))));
alter table public.coach_signal255 enable row level security;
create policy own_signal255 on public.coach_signal255 for SELECT to authenticated using (((coach = ( SELECT auth.uid() AS uid)) AND (( SELECT (auth.jwt() ->> 'aal'::text)) = 'aal2'::text)));
alter table gm.profiles enable row level security;
create policy record_management on gm.profiles for ALL to authenticated using (( SELECT gma_access.record_admin() AS record_admin)) with check (( SELECT gma_access.record_admin() AS record_admin));
alter table gm.profiles enable row level security;
create policy record_visibility on gm.profiles for SELECT to authenticated using ((user_id IN ( SELECT gma_access.readable_pupils() AS readable_pupils)));
alter table gm.enrollments enable row level security;
create policy record_management on gm.enrollments for ALL to authenticated using (( SELECT gma_access.record_admin() AS record_admin)) with check (( SELECT gma_access.record_admin() AS record_admin));
alter table gm.enrollments enable row level security;
create policy record_visibility on gm.enrollments for SELECT to authenticated using ((user_id IN ( SELECT gma_access.readable_pupils() AS readable_pupils)));
alter table gm.lesson_progress enable row level security;
create policy record_management on gm.lesson_progress for ALL to authenticated using (( SELECT gma_access.record_admin() AS record_admin)) with check (( SELECT gma_access.record_admin() AS record_admin));
alter table gm.lesson_progress enable row level security;
create policy record_visibility on gm.lesson_progress for SELECT to authenticated using ((user_id IN ( SELECT gma_access.readable_pupils() AS readable_pupils)));
alter table gm.attempts enable row level security;
create policy record_management on gm.attempts for ALL to authenticated using (( SELECT gma_access.record_admin() AS record_admin)) with check (( SELECT gma_access.record_admin() AS record_admin));
alter table gm.attempts enable row level security;
create policy record_visibility on gm.attempts for SELECT to authenticated using ((user_id IN ( SELECT gma_access.readable_pupils() AS readable_pupils)));
alter table gm.games enable row level security;
create policy record_management on gm.games for ALL to authenticated using (( SELECT gma_access.record_admin() AS record_admin)) with check (( SELECT gma_access.record_admin() AS record_admin));
alter table gm.games enable row level security;
create policy record_visibility on gm.games for SELECT to authenticated using ((user_id IN ( SELECT gma_access.readable_pupils() AS readable_pupils)));
alter table gm.game_moves enable row level security;
create policy record_management on gm.game_moves for ALL to authenticated using (( SELECT gma_access.record_admin() AS record_admin)) with check (( SELECT gma_access.record_admin() AS record_admin));
alter table gm.game_moves enable row level security;
create policy record_visibility on gm.game_moves for SELECT to authenticated using ((EXISTS ( SELECT 1
   FROM gm.games g
  WHERE (g.id = game_moves.game_id))));
alter table gm.feedback enable row level security;
create policy record_management on gm.feedback for ALL to authenticated using (( SELECT gma_access.record_admin() AS record_admin)) with check (( SELECT gma_access.record_admin() AS record_admin));
alter table gm.feedback enable row level security;
create policy record_visibility on gm.feedback for SELECT to authenticated using ((user_id IN ( SELECT gma_access.readable_pupils() AS readable_pupils)));
alter table gm.subscriptions enable row level security;
create policy record_management on gm.subscriptions for ALL to authenticated using (( SELECT gma_access.record_admin() AS record_admin)) with check (( SELECT gma_access.record_admin() AS record_admin));
alter table gm.subscriptions enable row level security;
create policy record_visibility on gm.subscriptions for SELECT to authenticated using (((user_id = ( SELECT auth.uid() AS uid)) AND ( SELECT gma_access.valid_user() AS valid_user)));
alter table gma_access.results enable row level security;
create policy record_management on gma_access.results for ALL to authenticated using (( SELECT gma_access.record_admin() AS record_admin)) with check (( SELECT gma_access.record_admin() AS record_admin));
alter table gma_access.results enable row level security;
create policy record_visibility on gma_access.results for SELECT to authenticated using ((pupil IN ( SELECT gma_access.readable_pupils() AS readable_pupils)));
alter table gma_access.tasks enable row level security;
create policy record_management on gma_access.tasks for ALL to authenticated using (( SELECT gma_access.record_admin() AS record_admin)) with check (( SELECT gma_access.record_admin() AS record_admin));
alter table gma_access.tasks enable row level security;
create policy record_visibility on gma_access.tasks for SELECT to authenticated using ((link IN ( SELECT gma_access.readable_task_links() AS readable_task_links)));
alter table public.academy_progress enable row level security;
create policy record_management on public.academy_progress for ALL to authenticated using (( SELECT gma_access.record_admin() AS record_admin)) with check (( SELECT gma_access.record_admin() AS record_admin));
alter table public.academy_progress enable row level security;
create policy record_visibility on public.academy_progress for SELECT to authenticated using (((owner = ( SELECT auth.uid() AS uid)) AND ( SELECT gma_access.valid_user() AS valid_user)));
alter table gm.recall258 enable row level security;
create policy record_management on gm.recall258 for ALL to authenticated using (( SELECT gma_access.record_admin() AS record_admin)) with check (( SELECT gma_access.record_admin() AS record_admin));
alter table gm.recall258 enable row level security;
create policy record_visibility on gm.recall258 for SELECT to authenticated using ((pupil IN ( SELECT gma_access.readable_pupils() AS readable_pupils)));
grant INSERT,SELECT,UPDATE,DELETE on gm.attempts to authenticated;
grant INSERT,SELECT,UPDATE,DELETE on gm.enrollments to authenticated;
grant DELETE,UPDATE,SELECT,INSERT on gm.feedback to authenticated;
grant SELECT,INSERT,UPDATE,DELETE on gm.game_moves to authenticated;
grant INSERT,DELETE,UPDATE,SELECT on gm.games to authenticated;
grant INSERT,SELECT,UPDATE,DELETE on gm.lesson_progress to authenticated;
grant SELECT on gm.lesson_puzzles to authenticated;
grant DELETE,UPDATE,SELECT,INSERT on gm.profiles to authenticated;
grant SELECT on gm.puzzles to authenticated;
grant DELETE,INSERT,SELECT,UPDATE on gm.recall258 to authenticated;
grant INSERT,DELETE,UPDATE,SELECT on gm.subscriptions to authenticated;
grant INSERT,DELETE,UPDATE,SELECT on gma_access.results to authenticated;
grant INSERT,DELETE,UPDATE,SELECT on gma_access.tasks to authenticated;
grant DELETE,INSERT,SELECT,UPDATE on public.academy_progress to authenticated;
grant SELECT on public.coach_signal255 to authenticated;
create function ident(i int) returns uuid language sql immutable as $$select md5(i::text)::uuid$$;
