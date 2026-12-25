-- Separate selectivity probes. Planner choice is evidence of applicability, not usage frequency.
begin;
create table academy.banners(week date, player text, house text, pledged timestamp with time zone);
CREATE UNIQUE INDEX banners_pkey ON academy.banners USING btree (week, player);
CREATE INDEX banners_player149 ON academy.banners USING btree (player);
insert into academy.banners select current_date-i,i::text,i::text,now()-i*interval '1 minute' from generate_series(1,10000) i;
analyze academy.banners;
create table academy.challenge_progress(player text, elo integer, solved integer, clean integer, streak integer, last_win date, day date, ordinal integer, ticket uuid, seq integer, puzzle text, recent text[], path text[], attempts integer, assisted boolean, done boolean, earned integer);
CREATE UNIQUE INDEX challenge_progress_pkey ON academy.challenge_progress USING btree (player);
CREATE INDEX challenge_progress_puzzle149 ON academy.challenge_progress USING btree (puzzle);
insert into academy.challenge_progress select i::text,i,i,i,i,current_date-i,current_date-i,i,ident(i),i,i::text,array[i::text],array[i::text],i,true,true,i from generate_series(1,10000) i;
analyze academy.challenge_progress;
create table academy.club_members(player text, team uuid);
CREATE UNIQUE INDEX club_members_pkey ON academy.club_members USING btree (player);
CREATE INDEX club_roster ON academy.club_members USING btree (team);
insert into academy.club_members select i::text,ident(i) from generate_series(1,10000) i;
analyze academy.club_members;
create table academy.cup_games(match_id uuid, player text, team uuid, rival text, week_start date, points numeric(2,1));
CREATE UNIQUE INDEX cup_games_pkey ON academy.cup_games USING btree (match_id, player);
CREATE UNIQUE INDEX cup_games_player_week_start_rival_key ON academy.cup_games USING btree (player, week_start, rival);
CREATE INDEX cup_by_week ON academy.cup_games USING btree (week_start, team);
CREATE INDEX cup_games_team149 ON academy.cup_games USING btree (team);
insert into academy.cup_games select ident(i),i::text,ident(i),i::text,current_date-i,null from generate_series(1,10000) i;
analyze academy.cup_games;
create table academy.dm112(id uuid, sender text, recipient text, nonce uuid, body text, kind text, ref text, sent timestamp with time zone, read_at timestamp with time zone, reported boolean);
CREATE UNIQUE INDEX dm112_pkey ON academy.dm112 USING btree (id);
CREATE UNIQUE INDEX dm112_sender_nonce_key ON academy.dm112 USING btree (sender, nonce);
CREATE INDEX dm112_sent ON academy.dm112 USING btree (sender, recipient, sent DESC, id DESC);
CREATE INDEX dm112_received ON academy.dm112 USING btree (recipient, sender, sent DESC, id DESC);
CREATE INDEX dm112_unread ON academy.dm112 USING btree (recipient, sender) WHERE ((read_at IS NULL) AND (NOT reported));
insert into academy.dm112 select ident(i),i::text,i::text,ident(i),case when i%3=1 then 'line' end,i::text,i::text,now()-i*interval '1 minute',now()-i*interval '1 minute',true from generate_series(1,10000) i;
analyze academy.dm112;
create table academy.duel_runs113(duel uuid, player text, started timestamp with time zone, ply integer, failed boolean, ms integer);
CREATE UNIQUE INDEX duel_runs113_pkey ON academy.duel_runs113 USING btree (duel, player);
CREATE INDEX duel_runs113_player149 ON academy.duel_runs113 USING btree (player);
insert into academy.duel_runs113 select ident(i),i::text,now()-i*interval '1 minute',i,true,i from generate_series(1,10000) i;
analyze academy.duel_runs113;
create table academy.fair_reports126(game_id uuid, reporter text, subject text, sent timestamp with time zone);
CREATE UNIQUE INDEX fair_reports126_pkey ON academy.fair_reports126 USING btree (game_id, reporter);
CREATE INDEX fair_subject126 ON academy.fair_reports126 USING btree (subject, sent);
CREATE INDEX fair_sent126 ON academy.fair_reports126 USING btree (sent);
CREATE INDEX fair_reports126_reporter149 ON academy.fair_reports126 USING btree (reporter);
insert into academy.fair_reports126 select ident(i),i::text,i::text,now()-i*interval '1 minute' from generate_series(1,10000) i;
analyze academy.fair_reports126;
create table academy.guess_answers(player text, played_on date, game uuid, w smallint, b smallint, points smallint);
CREATE UNIQUE INDEX guess_answers_pkey ON academy.guess_answers USING btree (player, played_on);
CREATE INDEX guess_answers_game ON academy.guess_answers USING btree (game);
insert into academy.guess_answers select i::text,current_date-i,ident(i),i,i,i from generate_series(1,10000) i;
analyze academy.guess_answers;
create table academy.guests117(event uuid, player text, joined timestamp with time zone);
CREATE UNIQUE INDEX guests117_pkey ON academy.guests117 USING btree (event, player);
CREATE INDEX guests117_player149 ON academy.guests117 USING btree (player);
insert into academy.guests117 select ident(i),i::text,now()-i*interval '1 minute' from generate_series(1,10000) i;
analyze academy.guests117;
create table academy.lobby_lines96(id uuid, author text, nonce uuid, body text, sent timestamp with time zone);
CREATE INDEX chat_recent135 ON academy.lobby_lines96 USING btree (author, sent DESC);
CREATE INDEX global_feed113 ON academy.lobby_lines96 USING btree (sent DESC, id DESC) WHERE (body IS NOT NULL);
CREATE UNIQUE INDEX lobby_lines96_pkey ON academy.lobby_lines96 USING btree (id);
CREATE UNIQUE INDEX lobby_lines96_author_nonce_key ON academy.lobby_lines96 USING btree (author, nonce);
CREATE INDEX lobby_order96 ON academy.lobby_lines96 USING btree (sent DESC, id DESC);
insert into academy.lobby_lines96 select ident(i),i::text,ident(i),case when i%3=1 then 'line' end,now()-i*interval '1 minute' from generate_series(1,10000) i;
analyze academy.lobby_lines96;
create table academy.review_counts204(player text, game uuid, blunders integer);
CREATE UNIQUE INDEX review_counts204_pkey ON academy.review_counts204 USING btree (player, game);
CREATE INDEX review_counts204_game_idx ON academy.review_counts204 USING btree (game);
insert into academy.review_counts204 select i::text,ident(i),i from generate_series(1,10000) i;
analyze academy.review_counts204;
create table academy.rush_runs(id uuid, player text, mode text, started timestamp with time zone, deadline timestamp with time zone, ended timestamp with time zone, touched timestamp with time zone, revision integer, score integer, strikes integer, seen text[], ply integer, phase text);
CREATE UNIQUE INDEX rush_runs_pkey ON academy.rush_runs USING btree (id);
CREATE UNIQUE INDEX rush_one_open ON academy.rush_runs USING btree (player) WHERE (ended IS NULL);
CREATE INDEX rush_history ON academy.rush_runs USING btree (player, started DESC);
CREATE INDEX rush_scores ON academy.rush_runs USING btree (mode, player, score DESC) WHERE (score > 0);
CREATE INDEX rush_weekly115 ON academy.rush_runs USING btree (LEAST(ended, deadline), player) INCLUDE (score) WHERE ((mode = '3'::text) AND (phase = 'mixed'::text) AND (score > 0));
insert into academy.rush_runs select ident(i),i::text,'3',now()-i*interval '1 minute',now()-i*interval '1 minute',now()-i*interval '1 minute',now()-i*interval '1 minute',i,i,i,array[i::text],i,'mixed' from generate_series(1,10000) i;
analyze academy.rush_runs;
create table academy.study141_review(study uuid, player text, ticket uuid, stars smallint, body text, status text, updated timestamp with time zone);
CREATE UNIQUE INDEX study141_review_pkey ON academy.study141_review USING btree (study, player);
CREATE UNIQUE INDEX study141_review_ticket_key ON academy.study141_review USING btree (ticket);
CREATE INDEX study141_queue ON academy.study141_review USING btree (status, updated);
CREATE INDEX study141_review_player149 ON academy.study141_review USING btree (player);
insert into academy.study141_review select ident(i),i::text,ident(i),i,case when i%3=1 then 'line' end,i::text,now()-i*interval '1 minute' from generate_series(1,10000) i;
analyze academy.study141_review;
insert into gm.attempts select ident(i),ident(i),ident(i),array[i::text],true,i,now()-i*interval '1 minute' from generate_series(1,10000) i;
analyze gm.attempts;
insert into gm.enrollments select ident(i),ident(i),now()-i*interval '1 minute' from generate_series(1,10000) i;
analyze gm.enrollments;
insert into gm.feedback select ident(i),ident(i),ident(i),i,ident(i),ident(i),ident(i),i::text,i::text,i,i::text,now()-i*interval '1 minute' from generate_series(1,10000) i;
analyze gm.feedback;
insert into gm.games select ident(i),ident(i),i::text,ident(i),i::text,'3',true,i::text,i::text,i::text,now()-i*interval '1 minute' from generate_series(1,10000) i;
analyze gm.games;
insert into gm.lesson_progress select ident(i),ident(i),ident(i),i,i,now()-i*interval '1 minute',now()-i*interval '1 minute',now()-i*interval '1 minute' from generate_series(1,10000) i;
analyze gm.lesson_progress;
insert into gm.lesson_puzzles select ident(i),ident(i),i from generate_series(1,10000) i;
analyze gm.lesson_puzzles;
insert into gm.puzzles select ident(i),i::text,500+i%2000,array[i::text],i::text,true from generate_series(1,10000) i;
analyze gm.puzzles;
insert into gma_access.history select ident(i),i::text,ident(i),i::text,ident(i),now()-i*interval '1 minute' from generate_series(1,10000) i;
analyze gma_access.history;
insert into gma_next.adults265 select ident(i),'pending',now()-i*interval '1 minute',now()-i*interval '1 minute',ident(i),now()-i*interval '1 minute',ident(i) from generate_series(1,10000) i;
analyze gma_next.adults265;
create table gma_next.game_grants(link_id uuid, pupil uuid, game_id uuid, expires timestamp with time zone);
CREATE UNIQUE INDEX game_grants_pkey ON gma_next.game_grants USING btree (link_id, game_id);
CREATE INDEX shared_game263 ON gma_next.game_grants USING btree (pupil, game_id);
insert into gma_next.game_grants select ident(i),ident(i),ident(i),now()-i*interval '1 minute' from generate_series(1,10000) i;
analyze gma_next.game_grants;
create table gma_next.mail_log265(id uuid, pupil uuid, kind text, source text, state text, reserved timestamp with time zone, attempted timestamp with time zone, done timestamp with time zone);
CREATE UNIQUE INDEX mail_log265_pkey ON gma_next.mail_log265 USING btree (id);
CREATE UNIQUE INDEX mail_log265_pupil_kind_source_key ON gma_next.mail_log265 USING btree (pupil, kind, source);
CREATE INDEX mail_recent265 ON gma_next.mail_log265 USING btree (pupil, reserved DESC);
CREATE INDEX mail_load265 ON gma_next.mail_log265 USING btree (reserved DESC);
insert into gma_next.mail_log265 select ident(i),ident(i),i::text,i::text,'pending',now()-i*interval '1 minute',now()-i*interval '1 minute',now()-i*interval '1 minute' from generate_series(1,10000) i;
analyze gma_next.mail_log265;
create table gma_next.mail_settings265(pupil uuid, topics text[], zone text, destination bytea, consented timestamp with time zone, intro timestamp with time zone, blocked boolean, token uuid, updated timestamp with time zone);
CREATE UNIQUE INDEX mail_settings265_pkey ON gma_next.mail_settings265 USING btree (pupil);
CREATE UNIQUE INDEX mail_settings265_token_key ON gma_next.mail_settings265 USING btree (token);
CREATE INDEX mail_enabled265 ON gma_next.mail_settings265 USING btree (updated) WHERE ((NOT blocked) AND (cardinality(topics) > 0));
insert into gma_next.mail_settings265 select ident(i),array[i::text],i::text,null,now()-i*interval '1 minute',now()-i*interval '1 minute',false,ident(i),now()-i*interval '1 minute' from generate_series(1,10000) i;
analyze gma_next.mail_settings265;
create table gma_next.review_registrations(pupil uuid, game_id uuid, registered timestamp with time zone, supported boolean, first_review boolean, first_eligible boolean, analytics boolean);
CREATE UNIQUE INDEX review_registrations_pkey ON gma_next.review_registrations USING btree (pupil, game_id);
CREATE UNIQUE INDEX first_review264 ON gma_next.review_registrations USING btree (pupil) WHERE first_review;
CREATE UNIQUE INDEX first_eligible264 ON gma_next.review_registrations USING btree (pupil) WHERE first_eligible;
CREATE INDEX cohort264 ON gma_next.review_registrations USING btree (registered, pupil) WHERE (analytics AND (first_review OR first_eligible));
insert into gma_next.review_registrations select ident(i),ident(i),now()-i*interval '1 minute',true,true,true,true from generate_series(1,10000) i;
analyze gma_next.review_registrations;
insert into gma_next.transfer_checks select ident(i),i::text,ident(i),i,i::text,i::text,now()-i*interval '1 minute',now()-i*interval '1 minute',now()-i*interval '1 minute',now()-i*interval '1 minute',true,i::text,true,now()-i*interval '1 minute' from generate_series(1,10000) i;
analyze gma_next.transfer_checks;
\echo PROBE guess_answers_game
explain (analyze,buffers,costs off) select * from academy.guess_answers where game=ident(1);
\echo PROBE rush_weekly115
explain (analyze,buffers,costs off) select * from academy.rush_runs where mode='3' and phase='mixed' and score>0 and least(ended,deadline)>now()-interval '5 minutes';
\echo PROBE chat_recent135
explain (analyze,buffers,costs off) select * from academy.lobby_lines96 where author='1' order by sent desc limit 10;
\echo PROBE global_feed113
explain (analyze,buffers,costs off) select * from academy.lobby_lines96 where body is not null order by sent desc,id desc limit 10;
\echo PROBE banners_player149
explain (analyze,buffers,costs off) select * from academy.banners where player='1';
\echo PROBE dm112_sent
explain (analyze,buffers,costs off) select * from academy.dm112 where sender='1' and recipient='1' order by sent desc,id desc limit 10;
\echo PROBE club_roster
explain (analyze,buffers,costs off) select * from academy.club_members where team=ident(1);
\echo PROBE cup_by_week
explain (analyze,buffers,costs off) select * from academy.cup_games where week_start=current_date-1;
\echo PROBE cup_games_team149
explain (analyze,buffers,costs off) select * from academy.cup_games where team=ident(1);
\echo PROBE challenge_progress_puzzle149
explain (analyze,buffers,costs off) select * from academy.challenge_progress where puzzle='1';
\echo PROBE duel_runs113_player149
explain (analyze,buffers,costs off) select * from academy.duel_runs113 where player='1';
\echo PROBE guests117_player149
explain (analyze,buffers,costs off) select * from academy.guests117 where player='1';
\echo PROBE fair_reports126_reporter149
explain (analyze,buffers,costs off) select * from academy.fair_reports126 where reporter='1';
\echo PROBE study141_review_player149
explain (analyze,buffers,costs off) select * from academy.study141_review where player='1';
\echo PROBE history_actor
explain (analyze,buffers,costs off) select * from gma_access.history where actor=ident(1) order by happened;
\echo PROBE review_counts204_game_idx
explain (analyze,buffers,costs off) select * from academy.review_counts204 where game=ident(1);
\echo PROBE enrollment_roster
explain (analyze,buffers,costs off) select * from gm.enrollments where curriculum_id=ident(1);
\echo PROBE progress_lesson
explain (analyze,buffers,costs off) select * from gm.lesson_progress where curriculum_id=ident(1) and lesson_id=ident(1);
\echo PROBE puzzles_band
explain (analyze,buffers,costs off) select * from gm.puzzles where published and rating between 1100 and 1110 order by rating,id limit 10;
\echo PROBE puzzles_themes
explain (analyze,buffers,costs off) select * from gm.puzzles where published and themes @> array['1'];
\echo PROBE lesson_puzzles_reverse
explain (analyze,buffers,costs off) select * from gm.lesson_puzzles where puzzle_id=ident(1);
\echo PROBE attempts_puzzle
explain (analyze,buffers,costs off) select * from gm.attempts where puzzle_id=ident(1) order by user_id limit 20;
\echo PROBE games_opponent
explain (analyze,buffers,costs off) select * from gm.games where opponent_id=ident(1);
\echo PROBE feedback_attempt
explain (analyze,buffers,costs off) select * from gm.feedback where attempt_id=ident(1);
\echo PROBE feedback_lesson
explain (analyze,buffers,costs off) select * from gm.feedback where user_id=ident(1) and curriculum_id=ident(1) and lesson_id=ident(1);
\echo PROBE source263
explain (analyze,buffers,costs off) select * from gma_next.transfer_checks where game_id=ident(1) and ply=1;
\echo PROBE cohort264
explain (analyze,buffers,costs off) select * from gma_next.review_registrations where analytics and (first_review or first_eligible) and registered>now()-interval '5 minutes';
\echo PROBE shared_game263
explain (analyze,buffers,costs off) select * from gma_next.game_grants where pupil=ident(1) and game_id=ident(1);
\echo PROBE adults_queue265
explain (analyze,buffers,costs off) select * from gma_next.adults265 where state='pending' order by asked limit 10;
\echo PROBE mail_enabled265
explain (analyze,buffers,costs off) select * from gma_next.mail_settings265 where not blocked and cardinality(topics)>0 order by updated limit 10;
\echo PROBE mail_recent265
explain (analyze,buffers,costs off) select * from gma_next.mail_log265 where pupil=ident(1) order by reserved desc limit 10;
\echo PROBE mail_load265
explain (analyze,buffers,costs off) select * from gma_next.mail_log265 where reserved>now()-interval '5 minutes';
rollback;
