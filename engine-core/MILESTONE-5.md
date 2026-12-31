# GMA Engine v1.0 NNUE

Run the commands below from the repository root. The Study Room uses this engine for unrated practice. Game Review keeps the existing Stockfish API and contribution settings. No training or database access occurs in the browser.

## 1. Evaluation and accumulator

[NNUE](src/nnue.rs) uses 768 piece-square features, a shared 256-unit transformer, 32 hidden units and a single side-to-move centipawn output. This is the compact piece-square variant. Classical HalfKP would also index by king square and require refreshing affected features on king moves. The requested fixed width lets king moves use ordinary piece deltas.

Index a1 as 0. Each perspective lists friendly PNBRQK followed by enemy PNBRQK. For Black, exchange colors and mirror ranks with square XOR 56. Each accumulator contains two arrays of 256 signed 16-bit values. The head reads the array for the player on move. The feature transformer and hidden layer clip activations to 0 through 127.

Each search initializes the root once. Its heap stack reserves 97 frames including the root. Tracked moves use the same [board mutation code](src/make_move.rs) as perft, with a callback for each removed or added piece. The stack copies the current frame, then applies capture, relocation, en passant, promotion and rook deltas. Null moves preserve the arrays and switch perspectives. Unmake restores the board and pops in constant time. Legality probes and exchange ordering use scratch boards without evaluating them. There is no NNUE refresh at interior search nodes.

The optional file at `engine-core/net/gma-net-v1.nnue` is copied at build time, embedded by `include_bytes!` and decoded once. The WASM worker reports `nnue` on initialization and each play result. An absent default file or rejected model uses [Milestone 4](src/eval.rs). An explicitly configured missing path fails the build. Use an absolute `GMA_NNUE_FILE` to test another export, or `none` to force classical evaluation. The network is GMA-specific and does not load Stockfish files.

| Binary field in order | Type and layout | Bytes |
|---|---|---:|
| Magic | ASCII GMANET01 | 8 |
| Transformer | i16 little-endian, 768 rows of 256 | 393216 |
| Transformer bias | 256 i16 | 512 |
| Hidden | i8, 32 rows of 256 | 8192 |
| Hidden bias | 32 i32 little-endian | 128 |
| Output | 32 i8 | 32 |
| Output bias | i32 little-endian | 4 |
| Total | | 402092 |

Transformer scale is 127. Dense weights use 64 and dense biases use 8128. Hidden sums round via (sum + 32) shifted right by six before clipping. The final sum is multiplied by 512/8128, rounded to the nearest centipawn with ties away from zero, and bounded to ±20000 to protect mate scores. The file loader checks length, magic and safe integer limits. Two transformer channels and six hidden channels encode a fixed material prior, keeping sparse endgames interpretable. The other channels learn positional corrections.

## 2. Train and export

Install Python 3.11 or newer, Node 22.12 or newer, and a stable Rust toolchain with Cargo. Use the appropriate PyTorch wheel for your machine. CUDA is selected when available. The following example uses a Linux CPU environment.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install torch --index-url https://download.pytorch.org/whl/cpu
python -m pip install -r engine-core/trainer/requirements.txt
python engine-core/trainer/test_nnue.py
npm ci
mkdir -p engine-core/data
# Only run this when selfplay.epd does not exist.
npm run generate:training -- --count 100000 --depth 5 --jobs 4
python engine-core/trainer/train_nnue.py engine-core/data/selfplay.epd \
  --device cpu --threads 1 --batch-size 2048 --epochs 6 --seed 55 \
  --out engine-core/net/gma-net-v1.nnue --parity engine-core/data/parity.json
```

For a CUDA-enabled PyTorch install, use `--device cuda`. The default batch size is 1024. Every improved validation checkpoint replaces the requested output. Use a different output path under `engine-core/data/` when experimenting. That directory is Git-ignored. Do not commit exported positions, raw rows or the parity sample.

The [trainer](trainer/train_nnue.py) accepts one or more EPD or JSONL inputs sharing the same score perspective. The local generator and normalized exporter both produce White-relative centipawns and results.

```text
4k3/8/8/8/8/8/3Q4/4K3 w - - 0 1 | 720 | 1-0
{"fen":"4k3/3q4/8/8/8/8/8/4K3 b - - 0 1","stockfish_cp":-725,"result":"0-1"}
```

For raw exported Academy JSONL use `--pov stm`. The loader accepts `score_cp`, `game_result`, null outcomes, and nested `sample` records. It skips mates, non-primary variations and explicitly non-Stockfish engines. Use the normalizer first to enforce the Milestone 4 quiet-position filters.

```sh
node tools/export-training-data.mjs --stdin --pov stm --out engine-core/data/academy.epd < engine-core/data/academy.jsonl
python engine-core/trainer/train_nnue.py engine-core/data/selfplay.epd engine-core/data/academy.epd --out engine-core/data/candidate.nnue
# Alternatively train directly from raw, side-to-move Academy rows.
python engine-core/trainer/train_nnue.py engine-core/data/academy.jsonl --pov stm --out engine-core/data/raw-candidate.nnue
```

The model predicts expected game points from the side to move. It uses the M4 logistic approximation p = 1 / (1 + 10^(-cp/400)) for Stockfish expected score. The target is 0.7p + 0.3r for a known outcome r. Unknown results (*) use p alone. This is a centipawn conversion, not Stockfish's native three-probability WDL output. AdamW minimizes binary cross-entropy with soft labels and quantization-aware forward passes. Validation uses mean squared error on rounded predictions. The seeded 90/10 split deduplicates identical network inputs first. Positions from one game can appear in both partitions. This measures fitting error, not independent playing strength.

## 3. Polyglot book

The [reader](src/book.rs) uses the standard 781 constants, sorted 16-byte big-endian entries, binary search and a weighted draw from up to four legal moves. It accounts for pseudo-capturable en passant, castling encoded as king-to-rook and promotions. The [starter](book/starter.bin) contains 27 curated opening lines with 410 moves across 384 positions. Lines extend 8–12 moves per side. A deviation can exit the book immediately. Book hits return a one-move PV, zero nodes and depth, and null evaluation fields.

```sh
# Rebuild the bundled book and standard key data.
python engine-core/scripts/build_book.py
# Or build a candidate from one or more standard PGN files.
python engine-core/scripts/build_book.py engine-core/data/games.pgn --out engine-core/data/candidate.bin
```

To bundle an approved custom book, replace `engine-core/book/starter.bin` and recompile. The generator uses python-chess only at generation time. [Polyglot constants](book/polyglot.keys) are serialized from [python-chess](https://github.com/niklasf/python-chess), copyright Niklas Fiekas and contributors, GPL-3.0-or-later. The Rust reader adds no dependencies.

## 4. Integration and verification

```sh
rustup target add wasm32-unknown-unknown
cargo install wasm-pack --version 0.13.1 --locked
cargo install wasm-bindgen-cli --version 0.2.100 --locked
cargo fmt --manifest-path engine-core/Cargo.toml -- --check
cargo clippy --manifest-path engine-core/Cargo.toml --locked --all-targets -- -D warnings
GMA_NNUE_FILE=none cargo test --locked --manifest-path engine-core/Cargo.toml
npm run test:engine
RUSTFLAGS="-C target-feature=+simd128" REQUIRE_NNUE=1 npm run build
node --test tests/analysis144.mjs tests/cache142.mjs
npm run bench:engine -- --require-nnue --depth 6 --ms 250 --per-theme 10
# Run after training with --parity. Use the matching network for this build.
npm run bench:engine -- --require-nnue --parity engine-core/data/parity.json --depth 6 --ms 250 --per-theme 10
```

The root Cargo config already enables SIMD128 for wasm32-unknown-unknown. The explicit flag above makes the release target clear. Use `npm run build:engine` to skip rebuilding other site assets. Native CPU builds use the same integer scales and scalar dot products. The browser build uses i32x4 dot products. The size test fails at 3,000,000 gzip bytes. Run the optional real Worker and layout smoke test in local Chromium with the following commands.

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/engine-browser.py
```

Use this API in a browser module. Initialize once and terminate when the game closes.

```js
import { GMA, init, analyzePosition, getMoveForRating, terminate } from '/src/engine/engineAdapter.js';
await init({engineId: GMA});
const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const practice = await getMoveForRating(fen, 1500, {depth:12, movetime:650});
const full = await getMoveForRating(fen, undefined, {depth:12, movetime:650});
const analysis = await analyzePosition(fen, {depth:8, movetime:1000});
console.log(practice, full, analysis);
terminate();
```

The engine ID is `gma-engine-v1.0-nnue`. Practice defaults to using the opening book. Analysis defaults to no book and no strength limit. Both support `historyFens`, `targetElo` (integer 800–2800), `useBook` and an optional unsigned 32-bit `seed` for deterministic draws. The worker returns bestMove, scoreCp, mateIn, pv, engineId, depth, nodes, nps, nnue and book. Stockfish review continues to expose evaluatePosition, searchLines and submitEvaluation.

| Study Room choice | Requested target | Maximum search depth before extensions |
|---|---:|---:|
| Beginner | 800 | 1 |
| Club | 1500 | 4 |
| Master | 2300 | 8 |
| Full strength | unset | Requested depth |

The limiter evaluates all legal roots with full windows and samples a complete iteration via softmax. Lower settings use higher temperatures and occasional bounded mistakes. The selected line, score and move stay together. Omitting the rating restores normal PVS search. Time and node budgets still apply. The labels are uncalibrated practice settings.

The [benchmark](scripts/bench.mjs) samples the first ten entries per theme in GM Academy's CC0 Lichess puzzle bank. It counts exact first-move matches and checks legality across returned PVs. Equivalent alternatives can count as misses. Use `--misses` to inspect them, `--per-theme 9999` for the full bank, or `--wasm-dir /absolute/path/to/other/wasm` for a baseline. Search NPS divides total nodes by total timed WASM calls after warmup. This includes per-search allocation and excludes PGN/FEN replay. Run comparable builds on the same idle machine.

For paired games with colors reversed, first build the native candidate. Set BASELINE_UCI to a separate calibrated UCI executable. The existing local runner estimates a relative score, not an absolute rating.

```sh
cargo build --release --locked --manifest-path engine-core/Cargo.toml --bin uci
node tools/uci-pairs.mjs --baseline "$BASELINE_UCI" --candidate ./engine-core/target/release/uci --pairs 1000 --ms 650 --margin 0 > engine-core/data/match.log
```

Confirm strength independently against a calibrated pool with fixed time controls and hardware before publishing an Elo claim. The training loss, the tactical benchmark and the setting names cannot establish 2900–3100 Elo.

### Measured candidate results

The bundled network was trained locally on 100,000 quiet Stockfish 19 Lite self-play positions from 1,704 games at depth 5, seeded by the existing [attributed broadcast collection](../assets/masters142/sources.json). No production database rows were used. The generator recorded 15,948 White wins, 12,454 Black wins, 15,952 draws and 55,646 unknown outcomes, counted by position. After 14 duplicate network inputs were discarded, 44,349 retained labels had known outcomes. The training set contained 89,988 positions and the validation set 9,998. Six CPU epochs with batch size 2048, learning rate 0.0015, seed 55 and one training thread produced a best validation WDL MSE of 0.010529 at epoch six. The exact 64 held-out quantized centipawn values exported by PyTorch matched the browser WASM module. These are position-level validation results. They do not measure playing strength.

Rust 1.101.0, wasm-pack 0.13.1 and wasm-bindgen 0.2.100 produced a 557,031-byte module including the network and book. Node 24.24.0 gzip at level 9 yielded 219,514 bytes. Both benchmarks used the same 100 first moves, ten per theme, under shared CPU load. Timed runs took place separately. Wall-clock speed is sensitive to scheduling. Neither mode used the book or rating limiter.

| Search budget | Engine | First moves matched | Nodes | Wall nodes/s |
|---|---|---:|---:|---:|
| Up to depth 6 and 250 ms | Milestone 4 | 92/100 | 1,305,845 | 166,811 |
| Up to depth 6 and 250 ms | Milestone 5 | 88/100 | 575,552 | 31,335 |
| Fixed depth 5, alternating order | Milestone 4 | 90/100 | 679,973 | 75,207 |
| Fixed depth 5, alternating order | Milestone 5 | 91/100 | 753,556 | 46,512 |

The fixed-depth comparison completed all positions or found mate early. Both engines matched 87 answers and both missed six. The candidate used more nodes and was slower. The single additional first-move match at equal depth does not establish an improvement. The time-limited regression warrants profiling before deployment. No calibrated match rating was measured.

Reproduce the comparison with the exact Milestone 4 build in a separate directory. Use an unused worktree path.

```sh
git worktree add --detach ../gma-m4-bench 52c1c465ae91c2ad5b50b420e68a92b6a61f6a06
node engine-core/scripts/bench.mjs --wasm-dir ../gma-m4-bench/src/engine/wasm --depth 6 --ms 250 --per-theme 10
node engine-core/scripts/bench.mjs --require-nnue --depth 6 --ms 250 --per-theme 10
node engine-core/scripts/compare.mjs ../gma-m4-bench/src/engine/wasm 5
```
