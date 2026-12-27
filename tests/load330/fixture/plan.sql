\set ON_ERROR_STOP 1
BEGIN;
SET LOCAL ROLE authenticated;
SET LOCAL request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000001","session_id":"10000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}';
SELECT current_user, current_setting('row_security') as rls, row_security_active('public.academy_progress') as active;
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
 SELECT revision,modified,owner FROM public.academy_progress WHERE owner='00000000-0000-4000-8000-000000000001';
ROLLBACK;
