# Automatic private review

This worker uses the same chess.js replay, Stockfish build and comparison criteria as manual review. Run `node supabase/worker129/build.mjs` and `node --disallow-code-generation-from-strings supabase/worker129/smoke.mjs`. Package index.ts, plan130.mjs, engine.mjs, stockfish.mjs and assets/chess.mjs together as the academy-fair-worker129 Edge Function. The wrapper retains the GPL notice in the existing engine. No credentials belong in the bundle.

The deployment uses function-level authentication instead of gateway JWT verification. Each dispatch must redeem a single-use UUID against a service-role-only RPC. The receipt used to checkpoint the result is separate from the dispatch ticket. The server passes no player identities to the engine. No request can specify a game, supply a score or read the analysis through the HTTP endpoint.

Apply migrations 202612220028 to 202612220030 after setting the project URL, check permissions, then run enable.sql as the scheduler owner after verifying the deployment. The minute job looks for completed, unreviewed, unscanned rated games from the last 30 days with 32–600 half-moves. There are no Edge calls when the queue is empty. At most three games start or resume per minute. A completed step dispatches the next position immediately. Searches run at depth 9, with up to 18 positions per side. The service retries with a node budget after timeouts and excludes truncated searches. After the first checkpoint, the worker reuses the verified sample of ply numbers while the game revision stays unchanged. The plan is deleted with the queue entry. A failed step stays queued. Six consecutive failures stop retries for that game and leave it available for manual comparison.

The scheduler never changes a game, account, rating or penalty. The existing admin dashboard receives only the same aggregate counts as manual review. A racing review or completed comparison takes precedence. Administrators can rerun comparisons locally, including positions that exceeded the worker budget.

Check scheduler health and exhausted retries with the privileged database connection.

```sql
select active, schedule from cron.job where jobname='academy-fair-worker129';
select count(*) as pending, count(*) filter(where attempt>=6 and ready_at<=now()) as stalled
from academy.fair_queue129;
```

To stop new dispatches, unschedule `academy-fair-worker129`. A running game can still complete. Keep the review tables for the admin dashboard.
