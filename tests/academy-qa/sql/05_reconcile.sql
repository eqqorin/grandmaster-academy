-- P0. Use a fixture-only staging database with read access to all QA rows.
-- Enter the exact RUN_ID. No run ID reuse. Totals apply to the entire run, including ramps.
begin read only;
set local statement_timeout='10s';
set local qa.run='REPLACE_RUN_ID';
with fixture as (
  select owner,kind,body from gm.activity246
  where (kind='puzzle' and starts_with(body->>'title','QA mate '||current_setting('qa.run')||'-'))
     or (kind='review' and starts_with(body->>'summary','QA '||current_setting('qa.run')||'-'))
)
select kind,count(*) as events,count(distinct owner) as owners,
  count(distinct (owner,coalesce(body->>'summary',body->>'title'))) as unique_owner_events
from fixture group by kind;
-- Require one member solve, zero incomplete rows and zero duplicate groups.
set local qa.owner='00000000-0000-4000-8000-000000000001';
select count(*) filter(where solution='h5f7') as expected_one_after_member_flow,
       count(*) filter(where solution='h5f7' and (medal is null or solved_at is null)) as incomplete
from public.first_mates where user_id=current_setting('qa.owner')::uuid;
select count(*) as duplicate_groups from
 (select 1 from public.first_mates group by user_id,solution having count(*)>1) q;
-- The normal RPC variant uses distinct game PGNs. Edge reuses one normalized
-- PGN per user and can update one note. For Edge compare the latest note per user.
select count(*) as feedback_rows,count(distinct user_id) as feedback_owners
from gm.feedback where starts_with(advice,'QA '||current_setting('qa.run')||'-');
rollback;
