-- P1 EXAMPLES ONLY. These three public tables were NOT observed on GM Academy.
-- Run only against a separate schema that actually has these exact names and types.
-- Assumes user_id uuid, id uuid, *_at timestamptz and theme text.
begin read only;
set local statement_timeout='5s';
set local qa.owner='00000000-0000-4000-8000-000000000001';
explain (analyze,buffers,timing off)
select id,finished_at from public.games
where user_id=current_setting('qa.owner')::uuid
order by finished_at desc,id desc limit 20;
explain (analyze,buffers,timing off)
select id,updated_at from public.user_progress
where user_id=current_setting('qa.owner')::uuid
order by updated_at desc,id desc limit 30;
explain (analyze,buffers,timing off)
select theme,count(*) as occurrences from public.my_coach_patterns
where user_id=current_setting('qa.owner')::uuid
  and last_seen_at>=now()-interval '30 days'
group by theme order by count(*) desc,theme limit 5;
rollback;
-- Compare existing B-tree definitions before considering a staging migration.
-- games (user_id,finished_at desc,id desc)
-- user_progress (user_id,updated_at desc,id desc)
-- my_coach_patterns (user_id,last_seen_at desc) include (theme)
