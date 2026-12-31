# GM Academy imports, sharing, guides and measurement

This branch combines the GMA v0.4 WASM engine from `feature/gma-engine-m4` with the Stockfish APIs on `main`. Both run through the existing engine adapter. No model key or training dataset belongs in a browser build. The branch adds no runtime package dependencies.

## Build and verify locally

Use Node 24, npm, stable Rust with rustup, and wasm-pack 0.13.1. From the repository root, run the following commands. Skip the cargo install if wasm-pack is already installed.

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-pack --version 0.13.1 --locked
npm ci
npm run build
npm run generate-guides
git diff --exit-code -- lessons sitemap.xml robots.txt _redirects
npm run test:engine
npm install --no-save --package-lock=false --ignore-scripts @electric-sql/pglite@0.6.4 playwright@1.62.1
npx playwright install chromium
npm run test:growth
node --test tests/analysis144.mjs tests/cache142.mjs tests/review145.mjs tests/comeback-db.mjs
```

The build compiles the SIMD WASM, runs the WASM tests, builds the existing assets, generates the lessons and updates the sitemap and route files. Running the generator a second time checks reproducibility. The browser suite uses local files with fixtures for provider, Supabase and model responses. The engine, Chessground, touch input and Stockfish daily game are real. Set `GROWTH_BROWSER` to an existing Chromium executable to skip the browser download. For WebKit, install it with Playwright and run `ENGINE=webkit node tests/growth-web.cjs` without that override.

The database tests start an empty PGlite instance, create synthetic roles and apply only the two growth migrations. No production access is needed. The coach test imports the TypeScript handler under Node 24 and simulates its upstream calls. For a separate Deno type check, run `deno check supabase/functions/review-coach/index.ts`.

## 1. Import games

Open Review a Game or Comeback Challenge on the home page. The same controls appear beside the member PGN field and at `/game-review/`. Select a site, enter a public username and choose Find games. The browser requests only the selected public provider.

- Chess.com uses `https://api.chess.com/pub/player/{username}/games/archives` and walks monthly JSON archives newest first until ten eligible games are found.
- Lichess uses `https://lichess.org/api/games/user/{username}` with `max=10`, `pgnInJson=true`, a standard time-control filter and the NDJSON Accept header.

Review Game evaluates the selected player's turns locally. Try Comeback opens the position before the largest estimated loss on that player's turn. The user plays the original color. The app leaves the existing Stockfish analysis and PGN controls in place. The GMA quick scan uses a depth limit of 5 and 65 ms per position. These are approximate training recommendations. The browser reads one game of up to 65,536 characters and 600 half-moves. PGN input remains available if a provider blocks the request or rate-limits the browser.

## 2. Deploy review links and cards

Use a project that already has the Academy schema and daily comeback migration. Apply just these two files in order through Supabase SQL Editor or run each once with psql using a protected connection configuration. Verify the target before applying. The queries run in transactions.

```sh
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/migrations/20261231110000_public_reviews.sql
psql "$DATABASE_URL" -X -v ON_ERROR_STOP=1 -f supabase/migrations/20261231110100_growth_funnel.sql
```

For AI prompts, put `OPENAI_API_KEY` in the target project's Edge Function secrets dashboard. An optional `REVIEW_COACH_MODEL` secret selects a model supporting strict JSON Schema. The default is `gpt-4.1-mini`. Use the authenticated Supabase CLI with the intended project reference in `SUPABASE_PROJECT_REF`.

```sh
supabase functions deploy review-coach --project-ref "$SUPABASE_PROJECT_REF"
```

Keep JWT verification enabled. The user explicitly requests AI Coach prompts. The Edge Function sends up to three pairs of SAN moves to OpenAI and accepts only one enumerated topic per pair. Board data and move suggestions come from the engine. The returned topics select written practice questions. A separate account quota allows ten requests per UTC day, including upstream failures. Local notes and link sharing work without the optional model.

After the database and function are ready, serve the built repository with the existing static publisher. Keep the generated WASM and its snippets together. Serve WASM as `application/wasm`. The public project and publishable client key in `config.js` must reference the same deployment. Use HTTPS. A local static server can be started with `python3 -m http.server 8130 --bind 127.0.0.1`. Existing client configuration points at the live project, so use the isolated tests for write checks.

- As a member, choose Review Game, then Add AI Coach prompts if desired. Click Share Review Link. The app publishes a stripped main line, initial turning point, engine version and up to three notes. Repeated copies of the same result reuse its URL.
- Open `/game-review/?id=<slug>` in a signed-out tab. Compare the board, orientation, notes and turning-point buttons. Previous and Next traverse the saved game. The viewer replays legal moves and never requests new analysis. Locally, replace the production origin in the copied link with the origin serving this build.
- The lookup RPC accepts only an exact random slug. Public and member roles have no table browsing access. Anyone with the URL can pass it on. A link is a permanent publication, independent of the private account archive.
- Save today's UTC Daily Comeback by winning or drawing. Copy Result Card appears after the result RPC succeeds. It counts the player's own moves and uses the daily game's real starting evaluation and opponent. Day 1 is December 31, 2026. Restart hides the button. The daily link opens the current UTC challenge.

## 3. Generate lessons

Edit `src/growth/guides-data.json` and run `npm run generate-guides`. The generator validates each FEN and replays the SAN line, rejects duplicate slugs and metadata, and refuses to overwrite a hand-written lesson. Each page includes static teaching text, Article JSON-LD, a canonical URL, related guides and a practice board. The example line is one possible continuation. The bot calculates its own replies. Update the curriculum links when adding more guides.

## 4. Read the funnel

Run `supabase/queries/growth-funnel.sql` in the SQL Editor as the database operator. It reports counts and percentages by UTC date. Each tab sends each milestone at most once per day. Prior steps are flags for import (1), review (2), save (4) and sharing (8). A signup is counted only when a verified user completes new profile creation. A share counts the click even if clipboard access fails.

The browser omits account tokens, cookies, referrers, usernames, moves and identifiers. The RPC combines counters by day, event and earlier steps. It never stores raw events. DNT, Global Privacy Control and the existing analytics opt-out disable this tracker. Cross-tab, next-day or blocked requests cannot be linked. Treat these figures as estimates. An open write RPC can receive fabricated counts, so do not use it for rewards or billing.
