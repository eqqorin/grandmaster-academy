# GMA Engine

Start with the [Milestone 9 release runbook](MILESTONE-9.md) for current builds, opt-in telemetry and model promotion.

## Earlier milestones

See [Milestone 7](MILESTONE-7.md) for coach profiles, the move API, practice records and the rating verification command.

Use the [Milestone 6 build and verification guide](MILESTONE-6.md) for Lazy SMP, isolation headers, Syzygy and browser benchmarks.

Start with the [Milestone 5 guide](MILESTONE-5.md) for neural evaluation, model training, Polyglot, browser practice levels, SIMD builds and benchmarks. The classical evaluator and Texel workflow below remain available with `GMA_NNUE_FILE=none`.

Local, unrated chess practice in the GM Academy Study Room. This branch builds on the Milestone 1 bitboards, legal move generator, FEN parser and perft fixtures. It retains the existing match, review and fair-play engines.

## 1. Classical fallback evaluation

`src/eval.rs` implements Ronald Friederich's [PeSTO evaluation](https://www.chessprogramming.org/PeSTO%27s_Evaluation_Function). It uses separate material values and square bonuses for the middlegame and endgame. Knights and bishops count one phase unit, rooks two and queens four. Phase is capped at 24 even with promotions. The result is signed centipawns for the player on move.

The v0.4 evaluator shares one feature extractor with the native tuner. `EvalParams` has 401 indexed middlegame/endgame pairs including material and PeSTO tables. Search caches pawn material, squares, attacks, passers, protection, connections, doubled, isolated and backward pawns in 4,096 slots keyed by incremental pawn Zobrist keys. It recomputes blockades, king shelter and storm pressure against current occupancy and king positions. Castled shelter is estimated by king location, since FEN has no castling history.

Activity counts destinations outside friendly occupancy and enemy pawn control. It rewards bishop pairs, supported knight outposts, rook files and seventh ranks. Each knight, bishop, rook and queen hit in the enemy king ring contributes a tunable direct term and 2, 2, 3 or 5 pressure units respectively. A capped quadratic lookup adds a tunable danger term. The branch uses seed weights. Training data and trial weights stay outside Git.

### Generate 100,000 positions offline

From the repository root with Node 22.12+ and stable Rust, run these commands in order. No Supabase connection, psql installation or npm install is needed for local training.

```sh
npm run generate:training
cargo run --release --locked --manifest-path engine-core/Cargo.toml --bin texel_tune -- engine-core/data/selfplay.epd --threads 4 --epochs 40 > engine-core/data/candidate.rs
```

The [generator](scripts/generate_dataset.mjs) runs one persistent Stockfish 19 Lite process per worker, using at most eight workers by default. After 12 opening plies from the [attributed broadcast games](../assets/masters142/sources.json), Stockfish plays both colors at depth 5. This shallow depth makes quick pipeline testing possible. For stronger labels, choose a deeper search and a different output path. A native Stockfish executable is optional.

```sh
node engine-core/scripts/generate_dataset.mjs --count 100000 --depth 10 --jobs 4 --stockfish /usr/games/stockfish --out engine-core/data/deeper.epd
```

A row requires an exact centipawn score at the requested depth, a matching principal move and best move, no check in the input position, no capture or promotion and an absolute score at most 800. Each engine receives the move history. The generator deduplicates the first four FEN fields, splits output equally by turn and keeps the natural score distribution. Games ending by ply 160 supply their actual result. Longer games use `*`. The first completed games that fill the quotas determine the sample, so scheduling can change the output. The script creates a private .partial file and publishes the completed file locally without overwriting existing data. After a forced interruption use a new output name or remove the stale partial file once no generator is running.

Keep datasets and candidate constants under `engine-core/data/`, which Git ignores. When using a local web server that serves the entire checkout, keep it bound to localhost or exclude that directory from serving.

### Optional Supabase input

Run from the repository root. Use Node 22.12+, psql on PATH and an existing read-only libpq service with access to the source. Set the service name to your local entry. Keep credentials out of browser code. The scripts only read the database.

```sh
export PGSERVICE=gma_readonly
mkdir -p engine-core/data
cargo run --release --locked --manifest-path engine-core/Cargo.toml --bin texel_tune -- --supabase --threads 4 --epochs 40 > engine-core/data/academy-candidate.rs
```

The direct loader streams the filtered EPD into Rust with no intermediate dataset. To keep a local file instead, run `node tools/export-training-data.mjs --out engine-core/data/training.epd --limit 500000`. Both paths run [the academy query](../supabase/queries/export-training-data.sql) over `academy.engine_evaluations`. The query derives ply from six-field FEN, prefers deeper Stockfish labels and interprets scores from the side to move. Opt-in client labels require independent verification before use in a release. If using [the alternate query](../supabase/queries/export-evaluated-positions.sql) for `public.evaluated_positions`, supply the source perspective explicitly. Use `--pov white` for White-relative scores. Use a Stockfish-only source if no engine column exists.

```sh
node tools/export-training-data.mjs --source public --pov stm --out engine-core/data/public.epd
```

SQL filters ply, score, principal line, promotion syntax and duplicates. The [exporter](../tools/export-training-data.mjs) checks legal quiet best moves, including rejecting en passant, positions in check and invalid positions. SQL alone is insufficient. To process previously exported JSON lines, pipe the raw single-column query output from psql -X -qAt into the exporter with `--stdin`. Six reservoirs balance both turns across White scores below −60, within ±60 and above +60 cp. The smallest group limits output. An empty group fails the export, and an existing output file is never overwritten.

Each line uses `fen | white_cp | game_result`. Results are White-relative PGN tokens. The tuner also accepts 1, 0.5 and 0. Missing results use `*` and receive only the teacher target.

### Compile the local candidate

Start from a clean committed checkout after a successful local tuning run. To use a different candidate, change the source path in the copy command.

```sh
git worktree add --detach ../gma-candidate HEAD
cp engine-core/data/candidate.rs ../gma-candidate/engine-core/src/params.rs
(cd ../gma-candidate && cargo test --locked --manifest-path engine-core/Cargo.toml && cargo build --release --locked --manifest-path engine-core/Cargo.toml --bin uci)
```

The [tuner](src/bin/texel_tune.rs) uses sparse features, threaded batch AdaGrad and sigmoid MSE with p = 1 / (1 + 10^(-cp/400)). For known outcomes `--outcome 0.25` blends 25% result with 75% Stockfish probability. Set it to zero for a teacher-only run. A deterministic position split reserves about 10% for selecting the lowest-error rounded checkpoint, including epoch zero. Positions from the same game can cross this split. Evaluate separately on independent games. Diagnostics go to stderr and stdout contains only Rust. Never redirect directly into the compiled input file. To adopt an approved candidate copy it to `engine-core/src/params.rs` and rebuild.

### SIMD build

The root `.cargo/config.toml` enables SIMD128 only for wasm32-unknown-unknown. Run `npm run build` from the repository root after installing the prerequisites below. The generated module requires a SIMD-capable runtime. Measure speed on the intended devices.

## 2. Position keys

`src/tt.rs` generates a fixed sequence of 64-bit keys at compile time. Every move updates the piece keys, side, castling and en-passant file. Undo restores the previous key with the board. Repetition comparison drops an en-passant file when no legal capture exists. All workers on one root share a 2 MiB, direct-mapped table with full-key checks, 16-byte entries, mate normalization and a separate halfmove-clock check. A packed move uses 6 source bits, 6 destination bits and 3 promotion bits.

## 3. Search

The worker and the native UCI binary share the same iterative deepening search in `src/search.rs`.

- Principal variation search uses a full window for the first legal move, then scouts other moves with a one-point window. An improvement inside the parent window triggers a full-window search.
- Null-move pruning requires a non-PV node, at least four plies, non-pawn material, a legal move, no check and a static score at least beta. The probe costs one ply plus R = 3. A synthetic pass clears en passant, separates repetition history, and cannot nest or write to the table.
- Late move reductions start at the fourth legal move and depth three. The table uses 0.5 + ln(depth) × ln(move number) / 2.25, rounded down and bounded to leave one full ply. Checks, evasions, captures, promotions and killers are exempt. A reduced improvement is verified at full depth.
- Static exchange evaluation follows the least valuable legal attacker, updating rays after each exchange. It orders captures by expected material and resolves ties with MVV-LVA. Quiescence skips losing captures except for checks, promotions and evasions. SEE is a material heuristic and can miss a tactical sacrifice.
- Aspiration starts at ±25 cp after depth one. Failed bounds expand until the score is inside the window. The last completed line survives interruption. Checks extend the search by one ply, capped at eight extensions per path. At depth zero quiescence searches all evasions.
- A second occurrence inside search scores zero. The Study Room uses chess.js threefold adjudication.

The worker uses the monotonic browser performance clock through wasm-bindgen. Native builds use Rust's monotonic clock. Search polls every 64 nodes and between iterations. Browser limits are 1–64 requested plies, 96 total plies including extensions, 8 million nodes and 10 seconds. Search reserves 5% of the requested time, rounded down to whole milliseconds and capped at 40 ms, for scheduling and returning the result. A 650 ms request has a 618 ms internal target. OS or browser pauses can still cause overruns. Zero milliseconds selects the safety limits. An interrupted iteration keeps the last completed principal variation. Depth zero with a legal move indicates a book hit, tablebase hit or time-limited fallback. A proven mate can finish early.

## 4. WASM and browser

Use a current stable Rust toolchain, Node 22.12+ and npm. The only direct Rust dependency is the existing WASM-only wasm-bindgen 0.2.100. There are no new npm dependencies. The Study Room reuses the site's chess.js rules, board art, Chessground and Stockfish 19 Lite worker pool.

From the repository root, install missing prerequisites once.

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-pack --version 0.13.1 --locked
npm ci
```

The existing build script runs this command before the other site assets.

```sh
npm run build:engine:smp
```

The worker calls `search_worker`. Direct single-thread calls still use `search_position`. Serve the JavaScript, WASM and generated snippets together. For a static checkout the runtime files are included on this branch. Rebuild after changing the Rust code. Use the adapter from a browser module.

```js
import { init, analyzePosition, terminate, GMA, STOCKFISH } from '/src/engine/engineAdapter.js';

const fen = '7k/8/5K2/8/8/8/8/5Q2 w - - 0 1';
await init({ engineId: GMA });
try {
  const result = await analyzePosition(fen, { depth: 4, movetime: 650, historyFens: [] });
  console.log(result);
} finally {
  terminate();
}
```

Call `init({ engineId: STOCKFISH })` to switch. In a game, initialize once per engine selection and terminate on reset or exit. Switching cancels pending work. GMA takes up to 1,024 prior FENs in chronological order, with an optional trailing root. Stockfish analyzes the supplied position. The Study Room sends up to 100 prior plies to GMA.

| Field | Meaning |
| --- | --- |
| bestMove, pv | UCI move or null, and a UCI move array |
| scoreCp | Side-to-move centipawns, null for mate, book moves and decisive tablebase results |
| mateIn | Signed moves to mate, zero if already mated, null otherwise |
| nodes, nps | Visited nodes including quiescence and interrupted work, and nodes per second |
| depth | Last completed iteration in plies |
| engineId | gma-engine-v1.1-smp-tb or stockfish |

## 5. Verify and play

From the repository root run the following commands.

```sh
cargo test --manifest-path engine-core/Cargo.toml --locked
npm run build
node --test tests/engine-v04.mjs
python3 -m http.server 8000 --bind 127.0.0.1
```

Open [Study Room practice](http://127.0.0.1:8000/study-room/#engine). Choose GMA Engine or Stockfish. Changing sides starts a new game. Changing engines keeps the position. The practice board requests up to depth 12 and 650 ms per reply.

`tests/tactics.rs` replays mate and fork lines and checks both sides of a poisoned capture, draw handling, and signed mate distances. `tests/perft.rs` retains the original perft counts. The Node tests exercise the built WASM boundary and independently compare move counts and replay lines on 96 positions. Passing these fixtures does not establish an Elo rating or eliminate all horizon effects.

## 6. Native UCI

Run from the repository root. The native executable has no runtime dependency on Node or a browser.

```sh
cargo build --release --locked --manifest-path engine-core/Cargo.toml --bin uci
./engine-core/target/release/uci
```

For Windows, use `engine-core/target/release/uci.exe`. Select the release executable as a UCI engine in the match runner. For an interactive check, send the following commands and wait for `bestmove` before sending `quit`.

```text
uci
isready
ucinewgame
position startpos moves e2e4 c7c5
go movetime 650
```

The driver also accepts `position fen 7k/8/5K2/8/8/8/8/5Q2 w - - 0 1 moves f1g1 h8h7`, `go depth 4`, `go nodes 50000`, `go infinite`, `stop` and clock fields `wtime btime winc binc movestogo`. All times are milliseconds. The search thread reports depth, score, nodes, NPS, elapsed time and PV, then one best move. With no legal move it returns `0000`.

### Compare equal time budgets

Run from the Milestone 4 root after building the candidate above. Fetch full history first if the Milestone 3 commit is missing.

```sh
git worktree add --detach ../gma-m3 81659493775fdd55f8d8b592440e30faa1cba54b
(cd ../gma-m3 && cargo build --release --locked --manifest-path engine-core/Cargo.toml --bin uci)
node tests/engine-depth.mjs ../gma-m3/src/engine/wasm
node tools/uci-pairs.mjs --baseline ../gma-m3/engine-core/target/release/uci --candidate ../gma-candidate/engine-core/target/release/uci --pairs 1000 --ms 650 --margin 0 > ../match.log
tail -1 ../match.log
```

Use the current root's release UCI executable as the candidate to test untuned v0.4, or as the baseline to isolate tuning changes. The WASM benchmark compares the current root with the supplied directory on six positions twice. It measures completed depth and time separately from playing strength.

The [UCI runner](../tools/uci-pairs.mjs) draws openings with replacement from the bundled broadcast sample, reverses colors and treats a pair as one observation. It validates moves, scores games still running after 300 additional plies as draws and logs candidate points. Use `--pairs 3 --ms 20 --smoke` for a protocol check only. For a strength test fix the sample size and engines before play and keep hardware and load stable. At 1,000 independent pairs the one-sided 95% Hoeffding lower bound subtracts about 3.87 percentage points from the observed candidate score before converting to relative Elo. With zero margin the test needs at least 1,078 points in 2,000 games. Exit 2 means non-regression was not established. A tie can be inconclusive. Repeating until a pass invalidates the confidence level. No finite test proves exactly zero loss. Absolute Elo requires calibrated opponents at the same time control.
