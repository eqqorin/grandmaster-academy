#!/usr/bin/env bash
# Start at the repository root. All new binaries, streams and games stay in temporary storage.
set -euo pipefail
: "${REFERENCE:?full native Stockfish 19 binary required}" "${CORE:?set an available logical CPU}"
unset CARGO_TARGET_DIR GMA_NNUE_FILE GMA_RESIDUAL_FILE RUSTFLAGS
X=engine-core/experiments/coordination
S=engine-core/scripts
B=$X/../forks/development.pgn
D=$(mktemp -d)
echo "Experimental results in $D"
mkdir -p "$D"/{combined,proof,shorter,default,bin,archive}
# Recreate the fixed control used in earlier matches.
git archive dc69473 -- engine-core/{build.rs,kpk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src} | tar -x -C "$D/default"
base="$D/default/engine-core"
mkdir -p "$base/examples"
cp "$X/all_keys.rs" "$base/examples/"
RUSTFLAGS='-C target-cpu=native' cargo build --release --locked --manifest-path "$base/Cargo.toml" --bin uci --example all_keys
cp "$base/target/release/uci" "$D/bin/quick"
mkdir "$D/correction"
git archive 98e4d6a -- engine-core/{build.rs,kpk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src} | tar -x -C "$D/correction"
# This exact intermediate build predates the UCI hint and NNUE changes.
git show 72877b9:engine-core/src/search/correction.rs > "$D/correction/engine-core/src/search/correction.rs"
sed -i '/^trend-pruning = \[\]$/a correction-history = []' "$D/correction/engine-core/Cargo.toml"
patch --batch --fuzz=0 -d "$D/correction/engine-core" -p1 < "$X/correction.patch"
RUSTFLAGS='-C target-cpu=native' cargo build --release --locked --manifest-path "$D/correction/engine-core/Cargo.toml" --bin uci --features correction-history
cp "$D/correction/engine-core/target/release/uci" "$D/bin/correct"
mkdir "$D/original"
git archive 1964b9a -- engine-core/{build.rs,kpk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests,experiments/center} | tar -x -C "$D/original"
(cd "$D/original" && bash engine-core/experiments/center/build.sh "$D/combined")
RUSTFLAGS='-C target-cpu=native' cargo build --release --locked --manifest-path "$D/combined/Cargo.toml" --bin uci --features correction-history
cp "$D/combined/target/release/uci" "$D/bin/coord"
for arm in proof shorter; do
  bash "$X/build_proof.sh" "$D/$arm" "$arm"
  cp "$D/$arm/target/release/uci" "$D/bin/$arm"
  RUSTFLAGS='-C target-cpu=native' cargo build --release --locked --manifest-path "$D/$arm/Cargo.toml" --example all_keys
done
sha256sum "$D/bin/"* "$REFERENCE"
python3 "$X/test_quiet.py"
cargo test --locked --manifest-path engine-core/Cargo.toml --example quiet_mates --target-dir "$D/generator"
cargo build --release --locked --manifest-path engine-core/Cargo.toml --example quiet_mates --target-dir "$D/generator"
for i in {40..46}; do
  "$D/generator/release/examples/quiet_mates" "$D/quiet-$i.bin" "$i" "$((i+1))" > "$D/quiet-$i.out"
done
cat "$D"/quiet-{40..46}.bin > "$D/quiet-all.bin"
python3 "$X/crosscheck.py" "$D/quiet-all.bin" > "$D/crosscheck.json"
cmp "$X/crosscheck.json" "$D/crosscheck.json"
for arm in "$base" "$D/proof" "$D/shorter"; do
  "$arm/target/release/examples/all_keys" "$D/quiet-all.bin" 2 > "$arm/full.json" 2> "$arm/misses.log"
done
python3 "$X/summarize.py" "$D/quiet-all.bin" "$base" "$D/proof" "$D/shorter" > "$D/full.json"
cmp "$X/full.json" "$D/full.json"
python3 "$X/check_quiet.py" "$D/quiet-40.bin" "$D/bin/"{quick,coord} --sample 32 > "$D/pilot.json"
python3 "$X/check_quiet.py" "$D/quiet-40.bin" "$D/bin/proof" --sample 32 > "$D/pilot-proof.json"
python3 "$X/check_quiet.py" "$D/quiet-all.bin" "$D/bin/"{quick,coord,proof} > "$D/quiet.json"
python3 "$X/check_quiet.py" "$D/quiet-all.bin" "$D/bin/shorter" > "$D/quiet-shorter.json"
python3 "$X/transfer.py" "$D/bin/"{quick,shorter} > "$D/transfer.json"
for arm in combined proof shorter; do
  flag=()
  name="$arm"
  if [[ "$arm" = combined ]];then flag=(--features correction-history);name=coord;fi
  M="$D/$arm/Cargo.toml"
  cargo test --release --locked --manifest-path "$M" "${flag[@]}"
  cargo build --release --locked --manifest-path "$M" --target wasm32-unknown-unknown --lib "${flag[@]}"
  web="$D/$arm/web"
  mkdir -p "$web/wasm"
  cp src/engine/sharedTable.js "$web/"
  printf '%s\n' '{"type":"module"}' > "$web/package.json"
  wasm-bindgen "$D/$arm/target/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$web/wasm"
  node "$S/browser_parity.mjs" "$D/bin/$name" "$web/wasm"
  python3 "$X/../center/retest.py" "$D/bin/quick" "$D/bin/$name" --nodes 10000 > "$D/$name-10000.json"
done
python3 "$X/../center/retest.py" "$D/bin/"{quick,coord} --nodes 20000 > "$D/coord-20000.json"
python3 "$X/decisions.py" "$D/bin/"{quick,correct,coord} > "$D/decisions.json"
# Host-dependent binary fingerprints can differ even when decisions agree.
for j in "$D" "$X"; do
  sed '/"sha":/d' "$j/decisions.json" > "$D/$(basename "$j")-moves.json"
done
cmp "$D/$(basename "$D")-moves.json" "$D/coordination-moves.json"

function play_research_pair_set {
  local candidate=$1 opponent=$2 start=$3 count=$4
  local tag="$1-$2" binary="$D/bin/$2"
  local prefix=() extra=()
  shift 4
  if [[ "$opponent" = external ]];then
    prefix=(taskset -c "$CORE");extra=(--full-reference --ms 150 --jobs 1);binary="$REFERENCE"
  else
    extra=(--nodes "$1" --jobs 2)
  fi
  "${prefix[@]}" python3 "$S/gauntlet.py" "$D/bin/$candidate" "$binary" --book "$B" --offset "$start" \
    --pairs "$count" "${extra[@]}" --out "$D/$tag.jsonl"
  python3 "$S/archive_match.py" "$D/$tag.jsonl" "$D/$tag.pgn" --book "$B"
}
play_research_pair_set coord external 62 10
play_research_pair_set coord quick 72 24 12000
play_research_pair_set coord correct 96 12 12000
play_research_pair_set proof external 108 6
play_research_pair_set proof quick 114 8 8000
play_research_pair_set shorter external 122 6
play_research_pair_set shorter quick 114 8 8000
python3 "$X/archive.py" "$D" "$D/archive" --quick "$D/bin/quick" --coord "$D/bin/coord" \
  --proof "$D/bin/proof" --shorter "$D/bin/shorter" --correct "$D/bin/correct" --external "$REFERENCE"
cmp "$D/archive/sweep.json" "$X/sweep.json"
for src in "$D/archive" "$X"; do
  python3 "$S/verify_reference.py" --teacher "$REFERENCE" --book "$B" "$src/matches.json" > "$D/replay.json"
done
cmp "$D/replay.json" "$X/verified.json"
python3 "$X/opportunities.py" > "$D/opportunities.json"
cmp "$D/opportunities.json" "$X/opportunities.json"
python3 "$S/defensive_decisions.py" --teacher "$REFERENCE" "$X/"{coord,proof,shorter}-external.pgn > "$D/failures.json"
python3 "$X/fallback.py" "$D/bin/"{quick,coord} > "$D/fallback.json"
