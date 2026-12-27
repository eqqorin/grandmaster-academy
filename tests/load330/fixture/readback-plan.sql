-- Diagnostic on a disposable populated fixture. This is the inner "pull" lookup with a sample cursor.
-- Execute as the fixture owner because academy_sync246 is SECURITY DEFINER.
\set ON_ERROR_STOP 1
EXPLAIN (ANALYZE, BUFFERS, COSTS OFF)
SELECT coalesce(jsonb_agg(x ORDER BY x.seq),'[]') FROM
 (SELECT seq,kind,body FROM gm.activity246
 WHERE owner='00000000-0000-4000-8000-000000000001' AND seq>10000
 AND kind in ('game','puzzle','plan','drill','library') ORDER BY seq LIMIT 16) x;
