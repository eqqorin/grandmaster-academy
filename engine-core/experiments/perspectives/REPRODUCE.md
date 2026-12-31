# Repeating the perspective experiments

Use a local Linux checkout with Bash, Rust, the WASM toolchain, Node, Python, python-chess, NumPy and CPU PyTorch. See the [previous experiment's environment](../expansion/REPRODUCE.md). Match hardware, tool versions and executable hashes where possible. Use local self-play archives only. The generator verifies the game header and opening group of every source. No player or production database access is needed.

## Build and test

Build the control from a separate checkout of `dc69473` with the following command. Set `CONTROL` to the absolute path to its release UCI binary. The updated default reproduced the same fixed-node search signatures in these trials.

```bash
RUSTFLAGS='-C target-cpu=native' cargo build --release --locked --manifest-path engine-core/Cargo.toml --bin uci
```

Set `REFERENCE` to the local full native Stockfish 19 executable, built from `sf_19` at `edb0d9db6731067ec50ce619ff372b463bc4dd5d`, including the matching evaluation networks. Its exact executable identity is in [the training manifest](training.json). Select an available logical CPU in `CORE`. The original timed runs shared CPU 6, with a single game at a time, one thread per engine, no strength limit and no pondering. Other offline work used the shared host, so timed games can vary. The runner checks the reference settings. The model labels and forced reviews use fixed nodes. Tournament games against the reference always use the clock.

From the root of the study checkout run the commands below. The [script](reproduce.sh) creates a new temporary directory for unpublished data, scores and executables. Reserve enough time for labeling, training and the full games. It does not require network access after installing dependencies. Each run uses separate log files. In the original trial the two training jobs ran concurrently and the fixed-node games used separate CPUs from the timed experiments. The sequential reproduction script uses the same settings.

```bash
set -eu
unset GMA_NNUE_FILE GMA_RESIDUAL_FILE RUSTFLAGS
cargo fmt --manifest-path engine-core/Cargo.toml --check
cargo test --locked --manifest-path engine-core/Cargo.toml --all-features
python3 -m unittest discover engine-core/trainer
python3 engine-core/scripts/test_gauntlet.py
python3 engine-core/scripts/test_release.py
npm run verify-release
node engine-core/scripts/browser_parity.mjs "$CONTROL" src/engine/wasm
export REFERENCE CONTROL CORE
bash engine-core/experiments/perspectives/reproduce.sh
```

The reference game PGNs on this branch are the inputs for the mistake reviews. The script replays these archived games, since different clock runs can produce different mistakes. The first qualifying mistake in each loss is selected by [defensive_decisions.py](../../scripts/defensive_decisions.py). A loss can have no qualifying move. For each case, three builds search for 16,000, 120,000 and 480,000 nodes. [review_retries.py](../../scripts/review_retries.py) makes a fresh 400,000-node unrestricted reference search and forces every unique choice, including the actual move and earlier suggestion, at 400,000 nodes each. Shortfall is measured from the highest forced score. When the initial screen compared unrestricted and forced searches, its estimates could differ from this second review.

For the tactical swings, [review_tactics.py](../../scripts/review_tactics.py) can rediscover all cases from the complete suite. Supply `--recheck engine-core/experiments/perspectives/swings.json` to replay the identified subset instead. Mate scores remain separate from centipawn scores in this check. The per-group comparison script names its columns `base`, `old` and `expanded`. These are the classical score, first probe and second probe. The archived reports label the columns with model names.

## Verify native and browser results

Set `D` to the absolute temporary directory printed by the reproduction script. The browser builds below stay outside the website. Each parity check compares the best move, score or mate, completed depth, nodes and full returned line for all 1,279 positions. It also requires exactly 197,281 starting nodes at perft depth four.

```bash
set -eu
unset GMA_NNUE_FILE RUSTFLAGS
export GMA_RESIDUAL_FILE="$D/dual.bin"
M=engine-core/Cargo.toml
for model in dual pawnroot
do
  feature=residual-eval
  if [[ $model == pawnroot ]]; then feature=classical-pawn-roots; fi
  cargo test --locked --manifest-path "$M" --features "$feature"
  cargo build --locked --manifest-path "$M" --lib --release --target wasm32-unknown-unknown \
    --features "$feature" --target-dir "$D/web-target"
  W="$D/$model-web"
  mkdir -p "$W/wasm"
  cp src/engine/sharedTable.js "$W/"
  printf '%s\n' '{"type":"module"}' > "$W/package.json"
  wasm-bindgen "$D/web-target/wasm32-unknown-unknown/release/gma_engine.wasm" \
    --target web --out-dir "$W/wasm"
  node engine-core/scripts/browser_parity.mjs "$D/$model" "$W/wasm"
done
unset GMA_RESIDUAL_FILE
```
