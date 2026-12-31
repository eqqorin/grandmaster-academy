# Offline reproduction

Use Bash from the repository root with a fresh directory for each run. Keep the approved training inputs and trial outputs out of the published web bundle. Stockfish 19 is an independent local executable from the official `sf_19` release, using its own network. Set `REFERENCE` to its absolute path. Training uses 3,200 nodes per label. The timed matches use maximum skill with no strength limit and no node limit supplied to either engine.

The original host used an AMD EPYC 9V74 with Rust 1.101.0, Python 3.12.16, chess 2.1.0, NumPy 2.3.5 and CPU PyTorch 2.16.0. Exact output depends on the binaries and platform. Use the committed opening files for comparisons. The native flags are for this machine only. The browser build uses the repository's WASM flags.

## Build, label and verify

Use a separate checkout of `9c1eb95` to build the match control. Set `CONTROL` to the resulting native UCI binary. Its command was `RUSTFLAGS="-C target-cpu=native" cargo build --release --locked --manifest-path engine-core/Cargo.toml --bin uci`. The prediction baseline uses the ordinary uncorrected classical score.

```bash
set -eu
: "${REFERENCE:?set REFERENCE}" "${CONTROL:?set CONTROL}"
M=engine-core/Cargo.toml
S=engine-core/scripts
T=engine-core/trainer
X=engine-core/experiments/expansion
D=$(mktemp -d)
export D
unset GMA_NNUE_FILE GMA_RESIDUAL_FILE RUSTFLAGS
python3 -m unittest discover "$T"
python3 "$S/test_gauntlet.py"
cargo test --locked --manifest-path "$M"
cargo test --locked --manifest-path "$M" --all-features
cargo build --locked --release --manifest-path "$M" --bin eval_probe
cp engine-core/target/release/eval_probe "$D/base"
python3 "$T/label_games.py" --teacher "$REFERENCE" --seed 62471 --nodes 3200 --jobs 4 --out "$D/original.jsonl"
python3 "$T/label_games.py" --teacher "$REFERENCE" --seed 62471 --nodes 3200 --jobs 4 \
  --extend "$D/original.jsonl" --branches 4 --out "$D/expanded.jsonl"

function build_crownforge_trial {
  RUSTFLAGS="-C target-cpu=native" cargo build --locked --release --manifest-path "$M" \
    --bin uci --bin eval_probe --features "$2"
  cp engine-core/target/release/uci "$D/$1"
  cp engine-core/target/release/eval_probe "$D/$1-probe"
}

build_crownforge_trial pressure pressure-eval
OPENBLAS_NUM_THREADS=1 python3 "$T/fit_pressure.py" --input "$D/original.jsonl" --probe "$D/pressure-probe"
build_crownforge_trial trendguard trend-pruning
for model in original expanded
do
  python3 "$T/train_residual.py" --input "$D/$model.jsonl" --probe "$D/base" \
    --out "$D/$model.bin" --parity "$D/$model-parity.jsonl"
  GMA_RESIDUAL_FILE="$D/$model.bin" build_crownforge_trial "$model" residual-eval
  python3 "$T/check_correction.py" "$D/$model-probe" "$D/$model-parity.jsonl"
done
python3 "$T/compare_corrections.py" --input "$D/expanded.jsonl" \
  --before "$D/original-probe" --after "$D/expanded-probe"
python3 "$T/train_residual.py" --input "$D/expanded.jsonl" --probe "$D/base" \
  --lr .0005 --validation-only --out "$D/lowrate.bin"
python3 "$T/train_residual.py" --input "$D/expanded.jsonl" --probe "$D/base" \
  --lr .0005 --train-half --validation-only --out "$D/fixed.bin"
```

The two slower-rate experiments were follow-ups. Select the lower validation expected-score error at half gain. Do not use test scores to pick between them. The initial trend binary disabled the null probe even in KQK. For a historical comparison, omitting the explicit KQK exception in `src/search/trend.rs` replicates the earlier rule. The original positional and trend match binaries predate the quiet-move filter. Use the retained logs and hashes to distinguish those trials from a rebuild. Each archived game records the exact moves played.

## Games and diagnostics

The runner refuses to overwrite a log. Use a logical CPU available on your machine for `CORE` and run timed comparisons sequentially. The default supplied book is `balanced8.pgn`. It remains unchanged. For development openings, pass the same PGN explicitly to the runner, archiver and report. The log records its hash.

```bash
CORE=6
python3 "$S/tactics.py" "$CONTROL" "$D/expanded" --profile --count 1279 --nodes 10000
python3 "$S/gauntlet.py" "$D/expanded" "$CONTROL" --nodes 8000 --offset 228 \
  --pairs 8 --jobs 2 --out "$D/internal.jsonl"
taskset -c "$CORE" python3 "$S/gauntlet.py" "$D/expanded" "$REFERENCE" \
  --ms 150 --jobs 1 --full-reference --offset 244 --pairs 6 --out "$D/external.jsonl"
taskset -c "$CORE" python3 "$S/gauntlet.py" "$D/expanded" "$D/original" \
  --ms 35 --jobs 1 --book "$X/development.pgn" --offset 8 --pairs 16 --out "$D/compare.jsonl"
for name in internal external
do
  python3 "$S/archive_match.py" "$D/$name.jsonl" "$D/$name.pgn"
  python3 "$S/match_report.py" "$D/$name.jsonl"
done
python3 "$S/archive_match.py" "$D/compare.jsonl" "$D/compare.pgn" --book "$X/development.pgn"
python3 "$S/match_report.py" "$D/compare.jsonl" --book "$X/development.pgn"
python3 "$S/defensive_decisions.py" --teacher "$REFERENCE" "$X/pressure-external.pgn" \
  "$X/trend-external.pgn" > "$D/cases.json"
python3 "$S/retry_defenses.py" --teacher "$REFERENCE" --candidate "$D/expanded" --cases "$D/cases.json"
```

The development suite used `python3 engine-core/scripts/research_openings.py --teacher "$REFERENCE" --seed 927415 --count 96 --out "$D/generated.pgn"`. It took 237 attempts. The generator samples up to four near-equal moves per ply, rejects checks at the endpoint and verifies a final estimate within 35 centipawns of equality. For later suites use a new seed and pass every preceding generated file with repeatable `--avoid` arguments.

## Browser parity outside the website

Use wasm-bindgen 0.2.100. This compiles to a separate area. The browser comparison runs the real WASM worker entry point in Node and checks every non-mate-in-one puzzle against native UCI results. It also checks depth-four starting-position perft.

```bash
mkdir -p "$D/wasm"
cp src/engine/sharedTable.js "$D/"
printf '%s\n' '{"type":"module"}' > "$D/package.json"
GMA_RESIDUAL_FILE="$D/expanded.bin" cargo build --locked --release --lib \
  --manifest-path "$M" --target wasm32-unknown-unknown --target-dir "$D/build" --features residual-eval
wasm-bindgen "$D/build/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$D/wasm"
node "$S/browser_parity.mjs" "$D/expanded" "$D/wasm"
```

## Follow-up comparisons

The timed follow-up uses the same code for both sides. The default binary named quick has no experimental features. The control in the earlier fixed-node matches was built from the previous commit instead.

```bash
RUSTFLAGS="-C target-cpu=native" cargo build --release --locked --manifest-path "$M" --bin uci
cp engine-core/target/release/uci "$D/quick"
taskset -c "$CORE" python3 "$S/gauntlet.py" "$D/expanded" "$D/quick" \
  --ms 35 --jobs 1 --book "$X/development.pgn" --offset 24 --pairs 16 --out "$D/clock.jsonl"
python3 "$S/archive_match.py" "$D/clock.jsonl" "$D/clock.pgn" --book "$X/development.pgn"
python3 "$S/match_report.py" "$D/clock.jsonl" --book "$X/development.pgn"
```

The four extra diagnostic binaries are independent edits in a scratch copy of the default engine at `dc69473`. Apply the following changes to `engine-core/src/search.rs` separately. For `noskips`, combine all three. Build as for quick, then run `retry_defenses.py` with the resulting binary and the archived `defense.json`.

| Label | Original condition | Condition for the trial |
| --- | --- | --- |
| nolmr | `let reduce = if depth >= 3` | `let reduce = if false && depth >= 3` |
| nonull | `if depth > NULL_REDUCTION` | `if false && depth > NULL_REDUCTION` |
| notrim | `let trim = selective` | `let trim = false && selective` |

For the additional lines, give each binary a new UCI game for every search and use the recorded FEN with no repetition history. The initial `deeper.json` comparisons use two million nodes with and without individual forced first moves. The files `rook.json`, `continuation.json` and `recapture.json` start fresh from the stated FENs, playing any specified SAN sequence before searching. Their scores are from White's perspective. A fresh search can produce a different evaluation or principal variation from simply following a line printed at an earlier root.
