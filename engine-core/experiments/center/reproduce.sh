#!/usr/bin/env bash
# Run from the repository root. Keep the patched copy out of the site.
set -euo pipefail
: "${REFERENCE:?set full native Stockfish 19 path}" "${CORE:?set logical CPU}"
: "${CONTROL:?set default UCI path}" "${MONO:?set single-view UCI path}"
unset GMA_NNUE_FILE GMA_RESIDUAL_FILE RUSTFLAGS CARGO_TARGET_DIR
D=$(mktemp -d)
echo "Central king trial in $D"
X=engine-core/experiments/center
S=engine-core/scripts
book=$X/../forks/development.pgn
bash "$X/build.sh" "$D"
A=$D/target/release/uci
sha256sum "$A" "$CONTROL" "$REFERENCE"
cargo test --release --locked --manifest-path "$D/Cargo.toml"
python3 "$S/tactics.py" "$CONTROL" "$A" --profile --count 1279 --nodes 10000 > "$D/puzzles.json"
for n in 10000 20000
do
  python3 "$X/retest.py" "$CONTROL" "$A" --nodes "$n" > "$D/retest-$n.json"
done
python3 "$X/critical.py" "$CONTROL" "$MONO" "$A" > "$D/critical.json"
python3 "$X/defend.py" "$CONTROL" "$A" > "$D/defense.json"
cargo build --release --locked --manifest-path "$D/Cargo.toml" --target wasm32-unknown-unknown --lib
mkdir -p "$D/web/wasm"
cp src/engine/sharedTable.js "$D/web/"
printf '%s\n' '{"type":"module"}' > "$D/web/package.json"
wasm-bindgen "$D/target/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$D/web/wasm"
node "$S/browser_parity.mjs" "$A" "$D/web/wasm"
taskset -c "$CORE" python3 "$S/gauntlet.py" "$A" "$REFERENCE" --full-reference --jobs 1 \
  --book "$book" --offset 40 --pairs 6 --ms 150 --out "$D/centralrisk-external.jsonl"
python3 "$S/gauntlet.py" "$A" "$CONTROL" --jobs 2 --book "$book" \
  --offset 46 --pairs 16 --nodes 8000 --out "$D/centralrisk-quick.jsonl"
for tag in centralrisk-external centralrisk-quick
do
  python3 "$S/archive_match.py" "$D/$tag.jsonl" "$D/$tag.pgn" --book "$book"
  python3 "$S/match_report.py" "$D/$tag.jsonl" --book "$book" > "$D/$tag.json"
done
# Verify the original records independently of any new timed matches.
python3 "$S/verify_reference.py" --teacher "$REFERENCE" --book "$book" --book "$X/../expansion/development.pgn" \
  "$X/../perspectives/matches.json" "$X/../forks/matches.json" "$X/../forks/longer.json" \
  "$X/matches.json" > "$D/verified.json"
cmp "$D/verified.json" "$X/verified.json"
