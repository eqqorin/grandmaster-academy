-- Transactional migration for small tables. Reassess lock budget before replay on larger installations.
SET LOCAL lock_timeout='1s';
SET LOCAL statement_timeout='8s';
CREATE INDEX ix_recall258_card ON gm.recall258 (card);
CREATE INDEX ix_results_lesson ON gma_access.results (lesson);
CREATE INDEX ix_tasks_lesson ON gma_access.tasks (lesson);
CREATE INDEX ix_adults265_reviewer ON gma_next.adults265 (reviewer);
CREATE INDEX ix_family_exposures_family ON gma_next.family_exposures (family);
CREATE INDEX ix_league_entries265_pupil ON gma_next.league_entries265 (pupil);
CREATE INDEX ix_transfer_checks_family_skill ON gma_next.transfer_checks (family, skill);


ALTER TABLE academy.reactions113 ADD COLUMN row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY;
ALTER TABLE academy.wait_samples ADD COLUMN row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY;
ALTER TABLE gma_access.history ADD COLUMN row_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY;

-- Split writes from the combined read predicate. Retain staff MFA in record_admin.

DROP POLICY record_management ON gm.attempts;
ALTER POLICY record_visibility ON gm.attempts USING ((user_id IN ( SELECT gma_access.readable_pupils() AS readable_pupils)) OR ( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_add ON gm.attempts FOR INSERT TO authenticated WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_edit ON gm.attempts FOR UPDATE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin)) WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_remove ON gm.attempts FOR DELETE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin));

DROP POLICY record_management ON gm.enrollments;
ALTER POLICY record_visibility ON gm.enrollments USING ((user_id IN ( SELECT gma_access.readable_pupils() AS readable_pupils)) OR ( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_add ON gm.enrollments FOR INSERT TO authenticated WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_edit ON gm.enrollments FOR UPDATE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin)) WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_remove ON gm.enrollments FOR DELETE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin));

DROP POLICY record_management ON gm.feedback;
ALTER POLICY record_visibility ON gm.feedback USING ((user_id IN ( SELECT gma_access.readable_pupils() AS readable_pupils)) OR ( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_add ON gm.feedback FOR INSERT TO authenticated WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_edit ON gm.feedback FOR UPDATE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin)) WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_remove ON gm.feedback FOR DELETE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin));

DROP POLICY record_management ON gm.game_moves;
ALTER POLICY record_visibility ON gm.game_moves USING ((EXISTS ( SELECT 1
   FROM gm.games g
  WHERE (g.id = game_moves.game_id))) OR ( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_add ON gm.game_moves FOR INSERT TO authenticated WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_edit ON gm.game_moves FOR UPDATE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin)) WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_remove ON gm.game_moves FOR DELETE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin));

DROP POLICY record_management ON gm.games;
ALTER POLICY record_visibility ON gm.games USING ((user_id IN ( SELECT gma_access.readable_pupils() AS readable_pupils)) OR ( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_add ON gm.games FOR INSERT TO authenticated WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_edit ON gm.games FOR UPDATE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin)) WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_remove ON gm.games FOR DELETE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin));

DROP POLICY record_management ON gm.lesson_progress;
ALTER POLICY record_visibility ON gm.lesson_progress USING ((user_id IN ( SELECT gma_access.readable_pupils() AS readable_pupils)) OR ( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_add ON gm.lesson_progress FOR INSERT TO authenticated WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_edit ON gm.lesson_progress FOR UPDATE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin)) WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_remove ON gm.lesson_progress FOR DELETE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin));

DROP POLICY record_management ON gm.profiles;
ALTER POLICY record_visibility ON gm.profiles USING ((user_id IN ( SELECT gma_access.readable_pupils() AS readable_pupils)) OR ( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_add ON gm.profiles FOR INSERT TO authenticated WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_edit ON gm.profiles FOR UPDATE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin)) WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_remove ON gm.profiles FOR DELETE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin));

DROP POLICY record_management ON gm.recall258;
ALTER POLICY record_visibility ON gm.recall258 USING ((pupil IN ( SELECT gma_access.readable_pupils() AS readable_pupils)) OR ( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_add ON gm.recall258 FOR INSERT TO authenticated WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_edit ON gm.recall258 FOR UPDATE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin)) WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_remove ON gm.recall258 FOR DELETE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin));

DROP POLICY record_management ON gm.subscriptions;
ALTER POLICY record_visibility ON gm.subscriptions USING (((user_id = ( SELECT auth.uid() AS uid)) AND ( SELECT gma_access.valid_user() AS valid_user)) OR ( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_add ON gm.subscriptions FOR INSERT TO authenticated WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_edit ON gm.subscriptions FOR UPDATE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin)) WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_remove ON gm.subscriptions FOR DELETE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin));

DROP POLICY record_management ON gma_access.results;
ALTER POLICY record_visibility ON gma_access.results USING ((pupil IN ( SELECT gma_access.readable_pupils() AS readable_pupils)) OR ( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_add ON gma_access.results FOR INSERT TO authenticated WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_edit ON gma_access.results FOR UPDATE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin)) WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_remove ON gma_access.results FOR DELETE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin));

DROP POLICY record_management ON gma_access.tasks;
ALTER POLICY record_visibility ON gma_access.tasks USING ((link IN ( SELECT gma_access.readable_task_links() AS readable_task_links)) OR ( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_add ON gma_access.tasks FOR INSERT TO authenticated WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_edit ON gma_access.tasks FOR UPDATE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin)) WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_remove ON gma_access.tasks FOR DELETE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin));

DROP POLICY record_management ON public.academy_progress;
ALTER POLICY record_visibility ON public.academy_progress USING (((owner = ( SELECT auth.uid() AS uid)) AND ( SELECT gma_access.valid_user() AS valid_user)) OR ( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_add ON public.academy_progress FOR INSERT TO authenticated WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_edit ON public.academy_progress FOR UPDATE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin)) WITH CHECK (( SELECT gma_access.record_admin() AS record_admin));
CREATE POLICY record_remove ON public.academy_progress FOR DELETE TO authenticated USING (( SELECT gma_access.record_admin() AS record_admin));

-- Keep the JWT itself in the initplan.

ALTER POLICY own_link ON gma_access.links USING (
 pupil=(SELECT auth.uid()) OR
 (adult=(SELECT auth.uid()) AND ((SELECT auth.jwt())->>'aal')='aal2'));
ALTER POLICY own_signal255 ON public.coach_signal255 USING (
 coach=(SELECT auth.uid()) AND ((SELECT auth.jwt())->>'aal')='aal2');
