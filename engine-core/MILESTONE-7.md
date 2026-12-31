# GM Academy sparring coaches

Use the **Play a Coach / Sparring Bot** card on the Quick Play landing page or in the Study Room. Members can open **Coaches** beside the play controls. Choose a profile, color and target, then press **Play coach**. The signed-in lobby is the entry point for saving results. All games here are untimed and unrated.

## 1. Multi-PV search and move selection

[search.rs](src/search.rs) exposes `search_multi_pv(fen, history, depth, movetime_ms, multi_pv)`. Each legal root gets a full-window search. Only a complete depth can replace the previous ranking. If the search expires before depth one, the result reports depth zero and uses static evaluations with immediate terminal checks. The result contains up to K unique moves, each line's full PV, side-to-move score and the completed depth. Scores in the mate band preserve distance. Zero K or invalid input returns an error. Terminal positions produce no candidate.

[personality.rs](src/personality.rs) exposes `select_human_move(fen, history, persona, target_elo, seed)`. History runs from oldest to newest, with an optional final copy of the root. The selector uses an explicit uniform seed and a continuous temperature in centipawns.

```text
x = (targetElo - 600) / 1900
temperature = 285 * exp(-4.65 * x)
weight = exp((moveCp - bestEligibleCp + styleCp) / temperature + naturalness)
```

Normalizing by the sum of weights is implicit in the cumulative draw. Naturalness favors actual recaptures, checks and early minor development. It fades with strength and adds retreat penalties below 1400. From 1200 onward, static exchange evaluation rejects an immediate net queen loss of 400 cp or more, including discoveries and pinned attackers. Search keeps looking past K for safe alternatives. A proven mating attack or the absence of a viable defense can override the filter. This heuristic cannot rule out every tactical blunder.

The four adjustable profiles use the classical evaluator so replacing NNUE weights does not change the intended training curve. Multi-PV analysis and unrestricted GM Boss search use the bundled network. Node limits and a 1200 ms search deadline bound the adjustable profiles. A slower device can complete less depth. The UI subtracts elapsed computation from the suggested think time, then checks the game and turn before applying the move.

| Target | Search depth | Candidates | Node ceiling |
| --- | ---: | ---: | ---: |
| 600–999 | 1 | 18 | 8,000 |
| 1000–1399 | 2 | 12 | 12,000 |
| 1400–1799 | 3 | 8 | 18,000 |
| 1800–2099 | 4 | 7 | 42,000 |
| 2100–2299 | 5 | 6 | 110,000 |
| 2300–2500 | 6 | 5 | 260,000 |

## 2. Profiles and book

| ID | Coach | Suggested target | Learning path | Preferences |
| --- | --- | --- | --- | --- |
| guide | Academy Guide | 800–1200 | Beginner | Classical e4/e5, minor development, center and castling |
| tactical | Tactical Challenger | 1400–1800 | Intermediate | King attacks, open lines, initiative and gambits |
| positional | Positional Strategist | 1600–2100 | Intermediate | d4/c4, pawn integrity, bishop pair, outposts and limiting mobility |
| professor | Endgame Professor | 1800–2300 | Advanced | Trades that retain at least +50 cp, Syzygy when available |
| boss | GM Boss | 2900+ target | Advanced | Full-strength NNUE, Lazy SMP where supported, Polyglot and Syzygy |

The ranges guide selection. Each adjustable profile accepts 600–2500 to cover the whole ladder. Boss uses 2900 as its database marker and has no skill cap, softmax or simulated delay. It inherits the normal browser search safeguards of depth 64, 8 million nodes and ten seconds. Rating labels are design targets. No absolute human rating or grandmaster-level playing strength has been established.

All opening records pass the engine's legal move decoder. The starter book is reweighted by profile. Tactical Challenger additionally reads [gambits.bin](book/gambits.bin), built from the King's Gambit, Evans Gambit, Smith–Morra and Benko. To regenerate this optional book, install the existing trainer's python-chess dependency and run `python3 engine-core/scripts/coach_book.py`.

## 3. Worker API, lobby and persistence

The browser entry point is [engineAdapter.js](../src/engine/engineAdapter.js). No manual initialization is necessary for coach calls.

```js
import { getAvailableBots, getBotMove, cancelBot } from '/src/engine/engineAdapter.js';

const roster = getAvailableBots();
const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const reply = await getBotMove(fen, [], 'guide', 1000);
console.log(roster, reply.bestMove, reply.pv, reply.simulatedThinkMs, reply.source);
cancelBot();
```

`bestMove` is UCI or null for a terminal position. Source can be book, search, syzygy or terminal. A book or tablebase hit need not have a centipawn score. The isolated coach worker is cancellable, allows one active request and leaves the analysis engine selection unchanged. [coachRoom.js](../src/engine/coachRoom.js) uses the Quick Play board renderer for taps, drag, keyboard and promotion. A live game takes priority.

The [migration](../supabase/migrations/20261231120000_coach_games.sql) adds two nullable fields to `academy.games` and extends the existing kind check with `bot`. It leaves existing grants, RLS and multiplayer records in place. The signed-in client uses `academy_save_coach_game` and `academy_coach_record`. Both check the current account. The save operation uses a stable game UUID for retries, rejects invalid ratings and move formats and inserts only finished, unrated rows. The existing archive requires a clock category, so untimed practice uses the 600+0 casual bucket with zero remaining clocks. Practice data is self-reported. Keep it out of competitive ratings, prizes and fair-play decisions. The record displays lifetime wins, draws and losses with recent opponent targets. It does not estimate a player's official rating.

For a disposable Supabase database with GM Academy's existing schema, review the target connection and apply the single new migration from the repository root.

```sh
psql "$TEST_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/migrations/20261231120000_coach_games.sql
```

Use [Milestone 6](MILESTONE-6.md) for the existing shared-memory headers and Syzygy service. Only eligible Professor and Boss positions are sent to the configured Supabase probe. A miss or timeout uses local search. A non-isolated page cannot share memory and runs one thread. The Study Room serves the isolation headers on supported hosts. Verify `crossOriginIsolated` and the reply's `threads` field there.

## 4. Build and verification

Run in a clean checkout with Node 24, npm, Rust 1.101.0 and the WASM toolchain. The checked-in lockfile pins wasm-bindgen 0.2.100. The repository Cargo configuration enables SIMD128 for wasm32. The shared table module also uses the Rust atomics target feature, which emits a toolchain warning.

```sh
rustup toolchain install 1.101.0 --profile minimal --component rustfmt,clippy --target wasm32-unknown-unknown
rustup override set 1.101.0
cargo install wasm-pack --version 0.13.1 --locked
cargo install wasm-bindgen-cli --version 0.2.100 --locked
npm ci
npm ci --prefix tools/quick-play
(cd tools/quick-play && npx playwright install chromium)
REQUIRE_NNUE=1 npm run build
npm run test:engine
REQUIRE_NNUE=1 npm run test:coaches
node --test tests/cache142.mjs tests/analysis144.mjs
cd engine-core
cargo fmt --check
cargo clippy --all-targets --locked -- -D warnings
cargo run --release --bin calibrate_bots
```

Set `CHROMIUM_PATH` to a working system Chromium binary if using one. The coach tests run the migration on an isolated PGlite schema fixture, exercise worker cancellation and independent chess.js replay, and use a simulated Syzygy reply and account RPCs in browser tests. They do not write to production. To try it locally from the repository root run `npm run serve:engine` and visit [the Study Room](http://127.0.0.1:4173/study-room/#coachesguide) or [Quick Play](http://127.0.0.1:4173/).

The calibration binary pairs every tier with every other tier and reverses colors from six opening positions per matchup. The default run plays 72 games. It holds the Academy Guide style fixed to isolate rating, skips presentation delays, validates each UCI move and board state, and treats games reaching 220 plies as draws. A per-move deadline, separate watchdog and nonzero exit on an illegal reply, stall or missing tier separation make it usable in CI. For a larger sample run `GMA_PAIRS=50 cargo run --release --bin calibrate_bots`. The deterministic seeds reproduce choices at a given completed depth. Hardware load can change depth. Self-play establishes relative performance on the sampled openings. Measuring absolute Elo requires independent rated opponents at a defined time control.

### Local verification results

The final 72-game calibration run used the 410-entry Milestone 6 starter book. No game reached the 220-ply cap. The engine played 4,701 legal half-moves with zero stalls. The stronger target scored 71 wins in 72 games.

| Stronger target | Opponent | Wins | Draws | Losses |
| ---: | ---: | ---: | ---: | ---: |
| 1200 | 800 | 12 | 0 | 0 |
| 1600 | 1200 | 11 | 0 | 1 |
| 2000 | 1600 | 12 | 0 | 0 |
| 1600 | 800 | 12 | 0 | 0 |
| 2000 | 1200 | 12 | 0 | 0 |
| 2000 | 800 | 12 | 0 | 0 |

The build also includes 34 tactical book records. The two WASM files total 231,123 bytes at gzip level 9. All 53 Rust tests, the release WASM checks, independent chess.js replays, cache and review regressions, formatting and Clippy passed. Queen safety is covered by position tests. The game watchdog measures execution stalls.

Chromium exercised a 390 × 844 touch viewport on Quick Play and a 1280 × 900 desktop viewport in the Study Room. Both loaded NNUE for GM Boss. The first used one worker and the isolated Study Room used eight. Both exercised play as either color, resignation, an interrupted save and a retry with the same ID. The three Learning Path links opened the expected profiles in the mobile layout. These checks used a local host with simulated account and tablebase responses. No production migration or site deployment was performed.
