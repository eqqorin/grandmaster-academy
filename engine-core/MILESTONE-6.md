# GMA Engine v1.1 · Lazy SMP and six-piece Syzygy

The Study Room uses `gma-engine-v1.1-smp-tb` for unrated practice. Game Review continues to use its existing Stockfish adapter. Run all shell commands from the repository root.

## 1. Shared table and Lazy SMP

[The search](src/search.rs) keeps the board, repetitions, PV, move ordering, NNUE stack and heap private to each worker. The [pool](../src/engine/smpPool.js) runs thread zero in the original module worker so the page stays responsive. Helpers use the same FEN and history, start at depth 1 or 2, add `thread_id % 2` to the iteration depth up to 64 and widen the initial aspiration radius by 5 cp per helper ID. Only thread zero chooses the move and returns its last completed PV. A helper sends back just a node count.

[The table](src/tt.rs) uses [two atomic words per slot](src/tt/slot.rs). One packs a signed score, move, depth, bound and halfmove clock. The other stores `key ^ data`. Readers check the full key and recheck the signature. Each word is atomic. A competing replacement can cause a miss, and XOR validation has the usual residual hash-collision risk. Search uses a hash move only to order generated candidates. Zero depth means empty.

[The small Rust module](src/shared.rs) imports a fixed four-MiB shared WebAssembly memory. Two MiB hold 131,072 slots. Each worker instantiates the same compiled module against the same memory before linking the WASM search module. Only the table and aggregate node budget are shared. The main engine remains usable without WASM threads, shared Rust allocators or a rebuilt standard library.

Thread zero clears the table once between joined jobs, sets a shared cap of up to 8 million nodes and sets an absolute deadline using the browser time origin. Workers claim at most 64 nodes per reservation. Unused reservations can leave the count below the cap. Search checks time between reservations and iterations. Thread zero stops helpers and joins them before the next root. Scheduling pauses can extend elapsed time. The returned `nps` divides **all** visited nodes by the single wall-clock interval including the join. Extra nodes can duplicate work. Compare depth and PV as well as throughput.

`init({threads: 4})` requests four total workers. Valid values are 1–8. The default leaves one logical processor free where possible and caps at four. A non-isolated page, missing SharedArrayBuffer, unsupported shared memory, missing shared module or failed helper startup selects a private table with one worker. An error from an active helper disables the pool for later jobs. `terminate()` aborts pending probes and tears down the worker tree.

## 2. Static hosting and isolation

The root [\_headers](../_headers) file applies these headers to `/study-room/`, `/study-room/index.html` and `/src/engine/*`, including both worker scripts. This keeps changes away from sign-in and popup flows.

```http
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: credentialless
```

A static host that processes [Cloudflare Pages header rules](https://developers.cloudflare.com/pages/configuration/headers/) can serve the repository root directly. The GitHub Pages origin for gmacademy.app needs a response-header layer. If the domain already uses a proxied Cloudflare zone and the routes are free, the included [Worker](../deploy/engine-headers/index.mjs) can forward origin responses with both headers. Review existing routes before installing it. A DNS change is a separate deployment decision.

```sh
npx wrangler deploy --config deploy/engine-headers/wrangler.toml
```

For another proxy use the same response headers on the same paths. Preserve JavaScript and `application/wasm` MIME types. Serve the engine files and generated snippet together. Publish the complete branch atomically, then hard reload or update any old service worker. The Study Room CSP permits same-origin workers and WASM compilation, the existing support endpoint, and the exact Syzygy function URL. Same-origin Chessground, pieces, and Web Audio scripts require no external image or audio CDN. Cross-origin fetch still requires CORS.

## 3. Supabase Edge Function and Postgres cache

The [SQL migration](../supabase/migrations/20261231113249_syzygy_probe_cache.sql) enables RLS and restricts PostgREST cache reads and writes to the service role. Apply it once to the intended project using a migration connection. Use the usual migration runner instead of psql if tracking migrations through the CLI. The deployment example uses Supabase CLI 3.8.0, a logged-in account and the project's existing server-only secrets.

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -1 -f supabase/migrations/20261231113249_syzygy_probe_cache.sql
supabase functions deploy syzygy-probe --remote=oernkxmknkwxsiibtqbn --no-verify-jwt --use-api
```

This is an intentionally public, read-only GET interface for anonymous chess positions. Never send a service key to the browser. The function accepts no upstream URL from callers. It validates two-to-six-piece positions with chess.js, rejects castling rights, terminal positions and impossible turns, preserves legal en passant and halfmove counts, and normalizes fullmove to 1. It sends only the normalized position to [Lichess tablebase](https://github.com/lichess-org/lila-tablebase). No user, game ID, access token, or history goes upstream. Keep public traffic within provider limits. Apply rate limiting at the gateway if usage grows.

The function deduplicates in-flight requests, limits concurrent misses per isolate, keeps 256 local entries and reuses Postgres entries for 365 days. A successful response has `Cache-Control: public, max-age=31536000`. Failures use `no-store`. A cache outage leaves the upstream available. Expired rows are ignored and overwritten on demand. For space reclamation, periodically delete expired rows with a maintenance role.

The [adapter](../src/engine/engineAdapter.js) defaults to `tablebase: true` for GMA roots. A hit uses the upstream's best-first DTZ ranking, rechecks legality and verifies the child category from the opposite perspective. It returns one UCI move, zero search nodes, `tablebase: 'syzygy'`, signed `dtz`, `category` and `wdl` (1, 0 or −1). A draw has zero cp. Decisive results have null cp and mate distance. A cursed win or blessed loss counts as drawn under the fifty-move rule. Ambiguous results, repetitions, an offline connection, errors and timeouts fall back to local search with the remaining budget. The probe gets up to 65% of the requested time, capped at three seconds. Use `tablebase: false` to keep the root local.

`interiorWdl: true` opts into a snapshot of up to 128 previously probed positions and legal children with five or fewer pieces. Rust consults these bounds only at non-PV interior nodes outside synthetic passes, after repetition and draw checks, with a matching halfmove clock. No search node performs HTTP. Cold entries are searched normally. There are no tablebase files in either WASM module.

## 4. Build, test and benchmark

Use Node 22.12 or newer. The tested toolchain is Rust 1.101.0, wasm-pack 0.13.1 and wasm-bindgen CLI 0.2.100. The sidecar alone uses the experimental `+atomics` flag. Pin the tested Rust release for reproducibility. The main binary retains the repository's SIMD128 target. The following commands require the checked-in Milestone 5 network.

```sh
rustup toolchain install 1.101.0 --profile minimal --target wasm32-unknown-unknown
export RUSTUP_TOOLCHAIN=1.101.0
cargo install wasm-pack --version 0.13.1 --locked
cargo install wasm-bindgen-cli --version 0.2.100 --locked
npm ci
REQUIRE_NNUE=1 npm run build:engine:smp
npm run test:engine
node --test tests/cache142.mjs tests/analysis144.mjs
deno check --node-modules-dir=none supabase/functions/syzygy-probe/index.ts
deno test --node-modules-dir=none supabase/functions/syzygy-probe/probe_test.ts
npm install --no-save --package-lock=false playwright@1.56.1
npx playwright install chromium
BENCH_MS=1500 BENCH_RUNS=5 npm run bench:smp
```

The benchmark serves the actual Study Room locally, checks Chessground and a synthesized audio event, warms each engine, disables book and network for timing, replays all PVs, tests small aggregate budgets, and checks both fallback paths. The default tablebase response is a local fixture. To repeat the browser test against a running function, supply `PROBE_URL=https://oernkxmknkwxsiibtqbn.supabase.co/functions/v1/syzygy-probe` before `npm run bench:smp`. The direct browser test below checks the published endpoint without interception.

For a manual local check, run `npm run serve:engine` and open [the local Study Room](http://127.0.0.1:4173/study-room/). To check fallback, restart it with `npm run serve:engine -- --single`. For a release check, open [the deployed Study Room](https://gmacademy.app/study-room/) over HTTPS. Check both responses first.

```sh
for path in study-room/ src/engine/engineWorker.js src/engine/smpHelper.js; do
  curl -fsSI "https://gmacademy.app/$path" | grep -iE '^cross-origin-(opener|embedder)-policy:'
done
```

Paste this in DevTools on the engine page. Check for `true`, a SharedArrayBuffer constructor, the expected worker counts, and no blocked requests in Network.

```js
console.log(crossOriginIsolated, typeof SharedArrayBuffer)
const e = await import('/src/engine/engineAdapter.js')
const fen = 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 4 7'
const options = { depth:64, movetime:1500, useBook:false, tablebase:false }
const medians = []
for (const threads of [1, 4]) {
  const info = await e.init({ threads })
  if (info.threads !== threads || !info.nnue) throw Error(JSON.stringify(info))
  await e.analyzePosition(fen, options)
  const runs = []
  for (let n = 0; n < 5; n++) runs.push(await e.analyzePosition(fen, options))
  console.table(runs.map(({threads,nodes,nps,depth,elapsedMs,threadNodes}) =>
    ({threads,nodes,nps,depth,elapsedMs,threadNodes:threadNodes.join(', ')})))
  medians.push(runs.map(r => r.nps).sort((a,b) => a-b)[2])
  e.terminate()
}
console.log({medians, scaling:medians[1]/medians[0]})
```

The textbook Lucena and Philidor rook-and-pawn endings have five pieces. This six-piece Lucena-style test adds a black pawn on h6. Probe twice and confirm the result is a win with DTZ 5. The reference response ranked `d1h1` first. Tied optimal moves can change order. A second request should show a cache hit in `X-Syzygy-Cache` when the service is warm.

```sh
for n in 1 2; do
  curl -fsSiG 'https://oernkxmknkwxsiibtqbn.supabase.co/functions/v1/syzygy-probe' \
    -H 'Origin: https://gmacademy.app' \
    --data-urlencode 'fen=1K6/1P2k3/7p/8/8/8/r7/3R4 w - - 0 1'
done
```

Run this independently in DevTools on the released Study Room.

```js
const tbEngine = await import('/src/engine/engineAdapter.js')
await tbEngine.init({threads:4})
for (const root of [
  '1K6/1P2k3/7p/8/8/8/r7/3R4 w - - 0 1',
  '1K6/1P3k2/8/8/8/8/2r4p/3R4 w - - 0 1'
]) {
  const r = await tbEngine.analyzePosition(root, {depth:8, movetime:0, interiorWdl:true})
  console.log(r)
  console.assert(r.tablebase === 'syzygy' && r.nodes === 0 && r.bestMove === r.pv[0])
}
tbEngine.terminate()
```

The second FEN should draw with DTZ 0. If the function is unreachable, inspect the request and the remaining local search result. A legal fallback move alone does not verify a tablebase hit.

### Local verification record

The release build used the Milestone 5 network and 410-entry Polyglot book. Gzip level 9 measured 223,037 bytes for the engine and 412 bytes for the shared module, or 223,449 bytes combined. On a shared Linux host in Chromium 158, five warmed 1,500 ms searches per configuration produced these results on the middlegame FEN above.

| Workers | Median aggregate nodes/s | Range | Median completed depth |
| --- | ---: | ---: | ---: |
| 1 | 89,646 | 64,414–157,394 | 7 |
| 4 | 175,660 | 73,413–441,014 | 7 |

The median throughput ratio was 1.96×. Host contention made individual runs variable. This is a local throughput measurement and establishes no Elo increase. The browser returned a legal move with one worker when isolation was disabled and when the shared file was blocked. Both 390 × 844 and 1440 × 900 viewports passed the Study Room checks.

The local suite passed 49 Rust tests, 10 WASM and adapter tests, 26 regression tests and three Deno tests. A disposable Postgres instance verified the cache migration and role permissions. The public Supabase Auth health endpoint and a REST preflight allowed the site origin. Chromium checked the board, Web Audio and cross-origin function responses locally.

The upstream returned `d1h1` (win, DTZ 5) and `d1a1` (draw, DTZ 0) for the examples above. The local Deno runtime could not directly connect to that host. The handler processed live replies through curl, and the browser integration used a local Deno handler with a recorded upstream reply. The checks do not establish deployed function availability. The live GitHub Pages origin lacked the two isolation headers at the time of testing.
