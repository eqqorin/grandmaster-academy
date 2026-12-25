# Grandmaster Academy | Arena

Standalone staging implementation for standard chess. Keep the existing Academy deployment and records separate until the integration checks pass.

## Components

- React and Vite serve the browser at the site root. The two endpoints are Supabase Auth and a dedicated WebSocket process. The current site's static Chessground bundles are independent of this client.
- The game server authenticates the first frame using Supabase, derives both seats from verified accounts, serializes mutations per game, checks turn, legal move and server deadline, then persists a versioned snapshot before publishing. A stale version triggers a fresh snapshot. Disconnects do not pause clocks. A restart restores unfinished games and clears search tickets.
- A private Postgres schema contains player IDs, tickets, seats, snapshots, rating pools, a history ledger and manual review evidence. The primary key on seats permits one active game per account. Every game JSON contains UCI moves, clocks, result and final PGN. Full history is replayed for repetition detection. Benchmark long games before scaling.
- The server calls update-rating when games end and retries outstanding work every 15 seconds. The Edge Function authenticates an internal secret, reads finished results directly, uses a transaction lock, updates both ratings from their prior values and records history. PGN exports use a separate retryable step and one private object per player. No client sends a result or rating.
- Rated pairing searches the same clock within 150 points. Casual pairing ignores rating. Wait time breaks ties. Tickets expire after two minutes. Each clock is its own Glicko-2 pool. One game constitutes a rating period. There is no inactivity adjustment. A one-day clock means one day per side for the entire game.
- Lessons and one-move practice positions use public-schema tables with authenticated read policies. Progress is append-only, scoped to the current account and synchronized through Supabase Realtime. Offline practice requires a previously loaded production build and saved account session. Puzzle answers are available locally. Practice credit is advisory and cannot affect ratings.
- After play, the Stockfish 19 Lite worker compares positions at depth 10, identifies a missed candidate and generates a replay exercise with authored coaching. The engine worker stops when the review unmounts. No external AI calls or per-game fees. This is a small coaching sample, not a migration of the existing curriculum.
- Timing flags and optional engine agreement counts go to arena.reviews for human assessment only. Neither signals nor duplicate connections cause penalties. The app cannot detect another device's analysis software.

## Staging setup

1. Use a fresh Supabase project with Realtime and Storage. Install Node 24 with npm, Supabase CLI and Deno 2. Run npm install at the project root. Commit a reviewed lockfile after dependency resolution.
2. Link the isolated project with supabase link --project-ref YOUR_STAGING_REF. Review the migration and run supabase db push. Set independent strong passwords for arena_worker and arena_rating using a secure database administration session. Use direct database connections or the appropriate pooler usernames for these roles. Use verified TLS in hosted environments.
3. Copy .env.example to .env and apps/web/.env.example to apps/web/.env.local. Set DATABASE_URL for arena_worker. Use the same project URL and publishable key on both sides. Generate a random 32-byte secret encoded as hex for RATING_TOKEN. Never expose privileged values in VITE variables.
4. Configure RATING_DATABASE_URL for arena_rating and the same RATING_TOKEN as Edge Function secrets. The function uses the hosted SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY for PGN storage. Deploy using supabase functions deploy update-rating. JWT gateway verification is disabled for this internal endpoint. The function rejects requests without the independent secret. Restrict ingress and rate-limit at the gateway.
5. Set the Auth site URL to http://localhost:5173 for local staging and provision two confirmed adult test accounts. The form sends existing-account magic links only. Keep normal age and username onboarding on the existing platform. Run npm start and npm run dev in separate terminals. Match ORIGIN exactly. Use HTTPS and WSS outside localhost.
6. Run npm test, npm run build and deno check supabase/functions/update-rating/index.ts. The production static output is apps/web/dist. Host its worker and WASM with correct MIME types. Stockfish is GPLv3. Supply its license, notices and corresponding source for the exact distributed version from https://github.com/nmrugg/stockfish.js with any changes. Review dependency licenses before distribution.
7. Use one server process and one replica only. Terminate TLS at a WebSocket-capable proxy and limit connections per IP. Never overlap two game servers during restarts. Before horizontal scaling, implement room ownership, distributed fan-out and connection routing. A separate host may incur operating costs.

## Acceptance checks

Run npm run smoke only with an isolated empty queue and two dedicated test accounts. Set TEST_A, TEST_B, TEST_PASSWORD and ALLOW_ISOLATED_TEST=yes in .env. It creates a persistent casual game, rejects an out-of-turn move, reconnects Black and resigns. Do not run against production.

- Repeat manually in rated mode. Verify one pair of history rows, two PGN objects and unchanged ratings after a second settlement call. Try reading another user's progress and PGN with the browser client. Both should return no private data.
- Restart midgame, suspend a mobile tab, send concurrent moves from two devices and test clock expiry. Verify committed moves survive, clocks continue and stale requests never advance the game. Test offline puzzle replay and account switching.
- Use npm run audit -- GAME_UUID on a completed game to record unusually high engine agreement. Audit output is a lead for human review. Forced lines, practice puzzle results and a single game cannot establish misconduct.
- Test Safari and Chromium at phone and desktop sizes. Measure input latency, time to opponent render and reconnection under 100, 500 and 1,000 simulated players before any rollout. No throughput or latency results are claimed.
- Known limits include automatic threefold and fifty-move draws, timeout draws only against a bare king, no lag compensation, no server-enforced age onboarding in this standalone client, no premoves and no migration of existing player ratings. Before competitive rollout, choose a complete timeout material policy, validate account eligibility, and implement a reversible account and rating import. The current app remains the rollback target.

## References

Glicko-2 reference example by Mark Glickman, https://www.glicko.net/glicko/glicko2.pdf

Supabase token verification, https://supabase.com/docs/reference/javascript/auth-getuser
