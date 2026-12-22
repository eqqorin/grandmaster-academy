# Automatic private review

Automated checks and manual review share the same chess.js replay, single-threaded Stockfish 19 Lite (Stockfish.js 19.0.2), 8 MiB hash setting, two candidate lines, depth and comparison criteria. The server uses an embedded copy of the same pinned WebAssembly file. The build verifies both upstream files and replaces their browser transport with an in-process adapter. Each job uses a fresh engine instance. Only immutable compiled code can be shared between jobs.

## Release checks

Run `node supabase/worker129/build.mjs` and `node --disallow-code-generation-from-strings supabase/worker129/smoke.mjs`. Run `deno check --no-lock supabase/worker129/index.ts` and `deno eval --no-lock 'import {probe133} from "./supabase/worker129/scan133.mjs"; await probe133()'`. Package index.ts, plan130.mjs, scan133.mjs, engine.mjs, stockfish.mjs and assets/chess.mjs together as the academy-fair-worker129 Edge Function. The wrapper retains the GPL notice in the existing engine. No credentials belong in the bundle.

Run `node tests/calibration133.mjs` to compare the old and new engines on the same nine historical games. The legacy file stays in the repository for this regression test. The site and server never load it for new reviews. Run `psql -X -v ON_ERROR_STOP=1 -f tests/fair126.sql` only in a disposable PostgreSQL database. The browser integration test `python tests/fair133.py` uses Playwright Chromium and WebKit with local mock sessions and real engine searches.

## Deployment and access

The deployment uses function-level authentication instead of gateway JWT verification. Each dispatch must redeem a single-use UUID against a service-role-only RPC. The receipt used to checkpoint the result is separate from the dispatch ticket. The server passes no player identities to the engine. No request can specify a game, supply a score or read the analysis through the HTTP endpoint.

For an existing installation with migrations through 202612220030, apply 20261222013300_fair133.sql atomically with the worker upgrade. Deploy the corresponding admin module after the worker check. Existing installations keep the same scheduler. For a fresh install, set the project URL in 202612220028, apply the migrations in order and run enable.sql as the scheduler owner only after verification.

The worker calls the three-argument fair_worker129 RPC with the exact build string stockfish-19.0.2-lite-single on each claim and save. Older clients must reload before saving an admin comparison. The migration invalidates unfinished leases and restarts partial scans. Completed comparisons and review decisions stay intact. Aggregated engine results are grouped by version. Rechecking a finished game replaces its prior result. Reports and timing trends span all versions.

## Queue

The minute job looks for completed, unreviewed, unscanned rated games from the last 30 days with 32–600 half-moves. There are no Edge calls when the queue is empty. At most three games start or resume per minute. A completed step dispatches the next position immediately. Searches run at depth 9, with up to 18 positions per side. The service retries with a node budget after timeouts and excludes truncated searches. After the first checkpoint, the worker reuses the verified sample of ply numbers while the game revision stays unchanged. The plan is deleted with the queue entry. A failed step stays queued. Six consecutive failures stop retries for that game and leave it available for manual comparison.

The scheduler never changes a game, account, rating or penalty. The existing admin dashboard receives only the same aggregate counts as manual review. A racing review or completed comparison takes precedence. Administrators can rerun comparisons locally, including positions that exceeded the worker budget.

To verify the deployed adapter, an owner can issue a one-use probe from privileged SQL. A successful HTTP 204 means the expected Stockfish ID and a fixed depth-9 comparison passed. No player, game or review record is created. Check the returned request ID in net._http_response. If delivery fails, remove expired entries from academy.fair_probe133.

```sql
with probe as (
  insert into academy.fair_probe133(ticket,expires_at)
  values(gen_random_uuid(),clock_timestamp()+interval '60 seconds') returning ticket
)
select net.http_post(
  url:='https://oernkxmknkwxsiibtqbn.supabase.co/functions/v1/academy-fair-worker129',
  headers:=jsonb_build_object('Content-Type','application/json','x-academy-dispatch',ticket),
  body:='{}'::jsonb,timeout_milliseconds:=25000) as request_id from probe;
```

Check scheduler health and exhausted retries with the privileged database connection.

```sql
select active, schedule from cron.job where jobname='academy-fair-worker129';
select count(*) as pending, count(*) filter(where attempt>=6 and ready_at<=now()) as stalled
from academy.fair_queue129;
```

To stop new dispatches, unschedule `academy-fair-worker129`. A running game can still complete. Keep the review tables for the admin dashboard.
