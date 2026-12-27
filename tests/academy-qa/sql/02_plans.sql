-- P1. Replace the UUID once with a populated disposable owner on staging.
-- Runs real bounded reads. A privileged editor plan is a physical baseline only.
-- For the RLS comparison, execute the same reads from an existing authenticated
-- test connection with its normal claims. Do not manufacture a session here.
begin read only;
set local statement_timeout='5s';
set local lock_timeout='1s';
set local qa.owner='00000000-0000-4000-8000-000000000001';
select current_user, current_setting('row_security') as rls_setting,
  row_security_active('public.academy_progress'::regclass) as progress_rls_active,
  row_security_active('gm.games'::regclass) as games_rls_active,
  row_security_active('gm.feedback'::regclass) as feedback_rls_active;
-- P1 game history. Match the online filter and stable descending tie break.
explain (analyze, buffers, settings, timing off, summary on)
select id,finished_at,side,result,time_control from gm.games
where user_id=current_setting('qa.owner')::uuid and mode='online'
order by finished_at desc,id desc limit 10;
-- P1 revision probe and full progress sync. Network and JSON serialization cost are separate.
explain (analyze,buffers,timing off)
select revision,modified,owner from public.academy_progress
where owner=current_setting('qa.owner')::uuid;
explain (analyze,buffers,timing off)
select revision,modified,payload,owner from public.academy_progress
where owner=current_setting('qa.owner')::uuid;
-- P1 actual review notes and due recommendations used by academy_records245.
explain (analyze,buffers,timing off)
select advice,created_at from gm.feedback
where user_id=current_setting('qa.owner')::uuid order by created_at desc limit 3;
explain (analyze,buffers,timing off)
select jsonb_agg(l.slug order by p.next_review_at)
from gm.lesson_progress p join gm.lessons l on l.id=p.lesson_id
where p.user_id=current_setting('qa.owner')::uuid and p.next_review_at<=now() and l.published;
-- P1 local My Coach pattern input size, not a server-side ranking call.
explain (analyze,buffers,timing off)
select pg_column_size(payload),pg_column_size(payload #> '{training85,patterns}')
from public.academy_progress where owner=current_setting('qa.owner')::uuid;
-- P1 recent plans
explain (analyze,buffers,timing off)
select * from public.review_plans289 where owner=current_setting('qa.owner')::uuid
order by modified desc limit 40;
rollback;
