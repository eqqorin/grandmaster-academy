#!/usr/bin/env bash
# Run from the repository root on Linux. Local outputs only.
set -euo pipefail
: "${REFERENCE:?set absolute path to native sf_19}" "${CONTROL:?set path to default UCI}" "${CORE:?logical CPU}"
: "${PAWNROOT:?set path to the previous dual network with classical-pawn-roots}"
unset GMA_RESIDUAL_FILE GMA_NNUE_FILE RUSTFLAGS
D=$(mktemp -d)
printf 'Offline trial directory %s\n' "$D"
X=engine-core/experiments/forks
S=engine-core/scripts
M=engine-core/Cargo.toml
old=engine-core/experiments/expansion/development.pgn
new=$X/development.pgn
export CARGO_TARGET_DIR="$D/target"
rustc --edition 2021 -O "$S/tactical_sweep.rs" -o "$D/sweep"
"$D/sweep" "$D/forks.bin"
sha256sum "$D/forks.bin"
cargo run --release --locked --manifest-path "$M" --example verify_tactics -- "$D/forks.bin" 5
cargo test --locked --manifest-path "$M" --all-features
cargo test --locked --manifest-path "$M" --features fork-frontier
cp "$CONTROL" "$D/quick"
cp "$PAWNROOT" "$D/pawnroot"
for build in ordering frontier
do
  RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --manifest-path "$M" --bin uci --features "fork-$build"
  cp "$D/target/release/uci" "$D/$build"
  python3 "$S/tactics.py" "$D/quick" "$D/$build" --profile --count 1279 --nodes 10000
done
for build in quick ordering frontier
do
  python3 "$S/check_tactics.py" "$D/forks.bin" "$D/$build" --sample 2048 --seed 34122 > "$D/$build-sample.json"
done
python3 "$X/defenses.py" --teacher "$REFERENCE" "$CONTROL" "$D/ordering" "$D/frontier" > "$D/defenses.json"
python3 "$S/research_openings.py" --teacher "$REFERENCE" --avoid "$old" --seed 927416 \
  --count 128 --out "$D/recreated.pgn"
cmp "$new" "$D/recreated.pgn"
function play_fork_trial {
  local tag=$1 build=$2 opponent=$3 book=$4 offset=$5 pairs=$6
  shift 6
  local extra=() prefix=()
  if [[ "$opponent" == "$REFERENCE" ]]; then extra=(--full-reference); fi
  if [[ $1 == --ms ]]; then prefix=(taskset -c "$CORE"); fi
  "${prefix[@]}" python3 "$S/gauntlet.py" "$D/$build" "$opponent" --book "$book" \
    --offset "$offset" --pairs "$pairs" --out "$D/$tag.jsonl" "${extra[@]}" "$@"
  python3 "$S/archive_match.py" "$D/$tag.jsonl" "$D/$tag.pgn" --book "$book"
  python3 "$S/match_report.py" "$D/$tag.jsonl" --book "$book" > "$D/$tag.json"
}
play_fork_trial pawnroot-external pawnroot "$REFERENCE" "$old" 90 6 --ms 250 --jobs 1
play_fork_trial frontier-external frontier "$REFERENCE" "$new" 16 6 --ms 150 --jobs 1
play_fork_trial frontier-time frontier "$D/quick" "$new" 22 8 --ms 45 --jobs 1
for build in ordering frontier
do
  play_fork_trial "$build-quick" "$build" "$D/quick" "$new" 0 16 --nodes 8000 --jobs 2
done
cargo build --release --locked --manifest-path "$M" --target wasm32-unknown-unknown --lib --features fork-frontier
mkdir -p "$D/web/wasm"
cp src/engine/sharedTable.js "$D/web/"
printf '%s\n' '{"type":"module"}' > "$D/web/package.json"
wasm-bindgen "$D/target/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$D/web/wasm"
node "$S/browser_parity.mjs" "$D/frontier" "$D/web/wasm"
play_fork_trial ordering-external ordering "$REFERENCE" "$new" 30 6 --ms 150 --jobs 1
"$D/sweep" "$D/skewers.bin" --skewers
sha256sum "$D/skewers.bin"
cargo run --release --locked --manifest-path "$M" --example verify_tactics -- "$D/skewers.bin" 5
python3 "$S/check_tactics.py" "$D/skewers.bin" "$D/quick" --sample 1024 --seed 34123 > "$D/skewer-sample.json"
for trial in pawnroot frontier ordering
do
  python3 "$S/defensive_decisions.py" --teacher "$REFERENCE" "$X/$trial-external.pgn" > "$D/$trial-cases.json"
done
python3 "$X/retry_cases.py" --teacher "$REFERENCE" --cases "$D/pawnroot-cases.json" \
  --cases "$D/frontier-cases.json" "$D/quick" "$D/ordering" "$D/frontier" > "$D/retries.json"
python3 "$S/test_reference.py"
python3 "$S/test_tactics.py"
python3 "$S/verify_reference.py" --teacher "$REFERENCE" --book "$old" --book "$new" \
  "$X/../perspectives/matches.json" "$X/matches.json" > "$D/verified-reference.json"
play_fork_trial quick-long quick "$REFERENCE" "$new" 36 4 --ms 350 --jobs 1
python3 "$S/opportunities.py" --teacher "$REFERENCE" --verified "$D/verified-reference.json" --workers 3 \
  "$X/../perspectives" "$X" > "$D/opportunities.json"
python3 "$X/recheck.py" --teacher "$REFERENCE" "$D/opportunities.json" > "$D/recheck.json"
python3 "$S/verify_reference.py" --teacher "$REFERENCE" --book "$old" --book "$new" \
  "$X/../perspectives/matches.json" "$X/matches.json" "$X/longer.json" > "$D/through-control.json"
python3 "$X/trace.py" --teacher "$REFERENCE" "$D/opportunities.json" "$X/../perspectives" "$X" > "$D/trace.json"
if [[ -n ${MONO:-} && -n ${DUAL:-} && -n ${CORRECT:-} ]]; then
  python3 "$X/retry_opportunity.py" "$D/opportunities.json" "$D/through-control.json" \
    "$CONTROL" "$MONO" "$DUAL" "$D/ordering" "$D/frontier" "$CORRECT" > "$D/retry-opportunity.json"
fi
