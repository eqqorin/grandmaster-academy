# GM Academy engine release runbook

Use a private Linux build machine, a clean checkout and a disposable Academy database first. This branch ships the existing v1 network. A release candidate becomes v2 only after H1 and a successful isolated release build. No command below publishes the website.

## Crownforge search

The default starter network orders quiet moves at the root. The tapered positional evaluator scores leaves. New candidate weights use the incremental neural evaluator so a weight promotion must outperform the actual starter search. The three-piece queen and rook endings reward driving the bare king toward the edge and bringing the stronger king closer. Mate scores still require a searched mate.

Check engine changes using reversed colors and matched time controls. Keep the opponent executable outside the web root. Use the paired runner with the fixed smoke positions to investigate regressions. These five pairs cannot certify playing strength or assign an Elo.

```sh
cargo build --manifest-path engine-core/Cargo.toml --release --locked --bin uci
python3 engine-core/scripts/tactics.py "$BASELINE_UCI" engine-core/target/release/uci
node tools/uci-pairs.mjs --baseline "$BASELINE_UCI" --candidate engine-core/target/release/uci --pairs 5 --ms 100 --smoke --replay engine-core/tests/openings.txt
```

## 1. Enable the disagreement collector

Install Git, a C++20 compiler, Make, PostgreSQL client tools, Python 3.11 with venv, Node 24 with npm, Rust stable with rustup, tar, util-linux and coreutils. Run from the project root after cloning.

```bash
git clone --branch release/crownforge https://github.com/eqqorin/grandmaster-academy.git
cd grandmaster-academy
rustup target add wasm32-unknown-unknown
cargo install wasm-pack --version 0.13.1 --locked
cargo install wasm-bindgen-cli --version 0.2.100 --locked
npm ci
node tests/engine-rls.mjs
node --test tests/engine-telemetry.mjs
```

The tests use isolated PostgreSQL via PGlite. For staging use a PostgreSQL 15+ Academy database with the account and game schema, rate limits, `gma_access` helpers, and `20261231103611_engine_evaluations.sql`. The coach archive requires `20261231120000_coach_games.sql`. Apply any missing prerequisites first. Use the normal migration runner or the following once with a libpq service configured for the staging migration owner. Skip migrations already applied. Keep schema history consistent if using the Supabase CLI.

```bash
PGSERVICE=gma_staging_owner psql -X -v ON_ERROR_STOP=1 \
  -f supabase/migrations/20261231112914_engine_active_learning.sql \
  -f supabase/migrations/20261231113115_engine_performance_stats.sql
```

Sign in and check **Help improve GM Academy** in Game Review. The option starts unchecked, applies in that tab and resets on an identity change. Review a finished game or finish an online game or saved coach game. The extra worker operates after play. Collection stops if the tab is hidden, a match starts or the account changes. It is best effort, with no persisted client backlog.

The collector checks both scores on the same board and converts side-to-move scores to White's perspective. The threshold includes exactly 120 cp. Deep GMA results must complete at least two plies beyond the shallow search. Check, captures, promotions, mate scores and terminal positions are skipped. SQL also rejects pseudo-captures and en passant targets conservatively. The first accepted label wins. The unique key retains board, turn, castling and en passant fields and resets move clocks. Unknown game results use `*`. Stockfish pairs also populate the existing side-to-move evaluation store. The training queue carries no account, game ID, chat, URL, PGN or profile fields.

## 2. Check live engine performance

Use **Admin → Engine performance**. Refresh the dashboard for current aggregates and filter by student rating band. Each saved game must match the signed-in player's unrated archive entry, persona, color and result. A digest of its UUID suppresses duplicate reports. Raw tables and the security-invoker view are inaccessible to browser roles. Only an authenticated admin can read the aggregate RPC. Test that a regular account sees no panel and cannot call `admin_engine_stats`.

A database administrator can also run the following query.

```sql
select * from academy.engine_performance_stats
order by engine_version, bot_persona, tier_min;
```

Results use Crownforge’s perspective. The practice room offers one engine. Only populated bands appear. Estimated Elo uses mean opponent band midpoints plus 400 times the base-10 logarithm of smoothed score odds. Draws count half and each side gets a half-point prior. ACPL divides total centipawn loss by scored engine moves using a fixed five-ply root and four-ply child, skipping mate scores and unfinished searches. Unavailable ACPL stays null. Opt-in sampling, band rounding and client measurements make these figures provisional. They never adjust student ratings or promote a model.

## 3. Retrain and run the paired SPRT

Provision one dedicated login once per training database. As a role administrator, in an interactive psql session, run the following and set the password at the prompt.

```sql
create role gma_training_login login inherit;
grant gma_trainer to gma_training_login;
\password gma_training_login
```

Configure a private `[gma_training]` section in `~/.pg_service.conf` with the direct database host, port, dbname, user `gma_training_login`, `sslmode=verify-full` and the provider CA path in `sslrootcert`. Put the matching host, port, database, username and password in `~/.pgpass` with mode 0600. The group only needs SELECT on the queue. Never put a database password or service-role key in web config, a repository or a workflow argument.

```bash
python3 -m venv ../gma-training-venv
source ../gma-training-venv/bin/activate
python3 -m pip install -r engine-core/trainer/requirements.txt
git clone https://github.com/Disservin/fastchess.git ../gma-fastchess
git -C ../gma-fastchess checkout --detach 3d2abf715aaa6420eb5a6810610390be1e9f8743
make -C ../gma-fastchess -j2
export PATH="$(realpath ../gma-fastchess):$PATH"
python3 engine-core/scripts/test_release.py
python3 engine-core/scripts/openings.py
```

Install a standalone Stockfish UCI executable on the private runner’s PATH or set `GMA_TEACHER_UCI` to its absolute path. It is used only for offline labels and optional opening generation. Nothing is loaded from the website.

Use a trusted White-perspective anchor EPD with one `fen | score_cp | result` per line. To generate a new file once with the offline labeler, run the following. For an existing file set `GMA_ANCHOR` to its absolute path and skip generation.

```bash
npm run generate:training -- --out engine-core/data/anchor.epd --count 100000 --jobs 4 --depth 10
export GMA_ANCHOR="$PWD/engine-core/data/anchor.epd"
```

Run with a clean checkout and the current approved baseline. Keep enough CPU capacity for two engines per game and use a quiet, dedicated host for the match.

```bash
PGSERVICE=gma_training psql -X -w -v ON_ERROR_STOP=1 -c 'select count(*) from academy.active_learning_queue'
PGSERVICE=gma_training GMA_CONCURRENCY=2 GMA_EPOCHS=12 npm run retrain:engine
```

The script reads up to 60,000 new rows in ID order. It filters and deduplicates, re-scores up to 30,000 positions locally with Stockfish at depth 15, then blends three fresh rows per seven independent anchors without replacement. At least three eligible new rows are required. Use a representative batch for a real run. Unconsumed rows remain eligible. The cursor advances only in a promoted receipt. Unknown outcomes rely on the teacher score. Temporary samples, candidates and match files are removed on exit.

The initial baseline is `engine-core/net/gma-net-v1.nnue`. Later runs use `engine-core/weights/gma-net-prod.nnue` verified against `release.json`. The trainer warm-starts from the quantized baseline and emits `gma-net-candidate.nnue`. The two native UCI builds use identical engine source, independent targets and verified embedded weights. Both play the same openings with colors reversed. The 256 distinct eight-move lines from the Academy masters archive were filtered at depth 10 within ±35 cp. Rebuild only when intentionally changing the benchmark with `python3 engine-core/scripts/openings.py --build`.

Fastchess uses 5 seconds plus 50 ms per move, logistic Elo bounds 0 and 10, and alpha and beta of 0.05 each. The cap is 100,000 pairs. A complete H1 event from the pinned Fastchess build is required. H0, truncation, an inconclusive cap, engine failures and build failures leave production files unchanged. H1 is evidence favoring the alternative under these test conditions. It does not guarantee a gain of ten Elo in student games.

After H1 a clean staged checkout receives the candidate, version, receipt and new PWA cache generation. It must pass `npm run verify-release` before copying back the release set. Review the complete diff, including generated WASM, and commit the set together. The first successful version is `gma-engine-v2.0-nnue`. Subsequent accepted runs increment the major version. A no-data or identical-net run exits 75 and produces no release.

For CI, use a protected `gma-training` environment and a dedicated self-hosted Linux runner labeled `gma-training`. Install the same tools and Python packages on the runner's PATH and provision its read-only libpq files outside the checkout. Set repository variables `GMA_ANCHOR` to the private absolute path, `GMA_CONCURRENCY` to a suitable game count and `GMA_TRAINING_ENABLED=true` only when ready. After merge, the workflow supports manual dispatch on main and Mondays at 08:17 UTC. It has read-only repository permission. Download the H1 artifact into the exact source commit, review and verify again before merging a release. The workflow never pushes or deploys.

## 4. Verify and release the site

```bash
npm run verify-release
npm run test:coaches
node --test tests/cache142.mjs
git diff --check
```

The release command runs locked Rust release tests including perft and tactics, telemetry and SQL role tests, the complete static build, browser engine tests, model identity checks and a clean asset staging pass. The two GMA WASM modules combined must be below 3,000,000 gzip bytes. The scanner rejects recognized private key formats, non-public JWTs, database passwords and matching private environment values. Pattern checks cannot prove the absence of every possible credential.

For an optional Chromium check, install Playwright in the private venv and run the loopback fixture.

```bash
python3 -m pip install playwright
python3 -m playwright install chromium
python3 tests/telemetry-browser.py
```

Before enabling production, apply the same reviewed migrations through the deployment process, repeat the admin and student checks, and publish only the verified `release-site/` directory to the static host. Keep Supabase functions, training data, tools and CI files outside the web root. Check Game Review, a completed coach game and PWA refresh at mobile and desktop widths on gmacademy.app. Compare aggregate counts with the secured SQL view. If rollback is needed, disable scheduled retraining, revert the entire promoted release commit, advance the PWA cache generation, verify again and redeploy the previous model and version together. Keep the queue and its RLS protections intact.
