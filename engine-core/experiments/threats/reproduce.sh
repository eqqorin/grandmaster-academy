#!/usr/bin/env bash
# Run from the repository root. No network or site changes. Keep all new results.
set -euo pipefail
X=engine-core/experiments/threats
S=engine-core/scripts
D=$(mktemp -d)
echo "Working directory $D"
mkdir "$D/check"
: "${REFERENCE:?Supply the path to the original offline reference executable}"
case "${1:-verify}" in verify|build|play) ;; *) exit 2 ;; esac
python3 "$X/archive.py" "$X" "$D/check" --reference "$REFERENCE"
for f in matches verified; do cmp "$D/check/$f.json" "$X/$f.json"; done
E=engine-core/experiments
python3 "$S/verify_reference.py" --teacher "$REFERENCE" --book engine-core/book/balanced8.pgn \
  --book "$E/expansion/development.pgn" --book "$E/forks/development.pgn" --book "$X/development.pgn" \
  "$E"/{expansion,perspectives,forks}/matches.json "$E/forks/longer.json" \
  "$E"/{center,coordination,threats}/matches.json > "$D/through-defense.json"
cmp "$D/through-defense.json" "$X/through-defense.json"
if [[ ${1:-verify} == verify ]]; then exit 0; fi

unset GMA_NNUE_FILE GMA_RESIDUAL_FILE CARGO_TARGET_DIR
export CARGO_NET_OFFLINE=true
mkdir -p "$D"/{trial,clean,web/wasm}
for arm in clean trial; do
  git archive 2009960c8ec2ab65d879ce36697c48f0a8e77a74 -- \
    engine-core/{build.rs,kpk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests} |
    tar -x -C "$D/$arm" --strip-components=1
done
patch --batch --fuzz=0 -d "$D/trial" -p1 < "$X/defense.patch"
cp "$X/defense.rs" "$D/trial/src/search/defense.rs"
for arm in clean trial; do
  RUSTFLAGS='-C target-cpu=native' cargo build --release --locked --manifest-path "$D/$arm/Cargo.toml" --bin uci
  cp "$D/$arm/target/release/uci" "$D/$arm-uci"
done
sha256sum "$D/"*-uci
node "$X/replay.mjs" > "$D/report.json"
cmp "$D/report.json" "$X/report.json"
node "$X/new-games.mjs" > "$D/new-games.json"
cmp "$D/new-games.json" "$X/new-games.json"
python3 "$S/defensive_decisions.py" --teacher "$REFERENCE" "$X/protected-external.pgn" > "$D/slips.json"
cmp "$D/slips.json" "$X/slips.json"
original=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1]))["protected-external"]["hashes"][0])' "$X/matches.json")
if [[ $(sha256sum "$D/trial-uci" | cut -d' ' -f1) == "$original" ]]; then
  python3 "$X/deepen.py" "$REFERENCE" "$D/trial-uci" > "$D/deepen.json"
  cmp "$D/deepen.json" "$X/deepen.json"
  python3 "$X/alternatives.py" "$REFERENCE" > "$D/alternatives.json"
  cmp "$D/alternatives.json" "$X/alternatives.json"
else
  echo 'Binary differs from original trial. Skipping the exact historical depth comparison.' >&2
fi
python3 "$X/cases.py" "$D/trial/src/search/cases.txt" "$X/report.json"
cp "$X/tests.rs" "$D/trial/src/search/tests_defense.rs"
printf '\n#[cfg(test)]\n#[path = "tests_defense.rs"]\nmod tests_defense;\n' >> "$D/trial/src/search/defense.rs"
cargo test --release --locked --manifest-path "$D/trial/Cargo.toml"
cargo build --target wasm32-unknown-unknown --lib --release --locked --manifest-path "$D/trial/Cargo.toml"
cp src/engine/sharedTable.js "$D/web/"
printf '%s\n' '{"type":"module"}' > "$D/web/package.json"
wasm-bindgen "$D/trial/target/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$D/web/wasm"
node "$S/browser_parity.mjs" "$D/trial-uci" "$D/web/wasm" 10000
python3 "$X/../center/retest.py" "$D/clean-uci" "$D/trial-uci" --nodes 10000 > "$D/ordinary.json"
python3 "$X/retry.py" "$D/clean-uci" "$D/trial-uci" > "$D/puzzle-retry.json"
cmp "$X/puzzle-retry.json" "$D/puzzle-retry.json"
python3 - "$D/ordinary.json" "$X/ordinary.json" <<'PY'
import json, sys
from pathlib import Path
generated, stored = [json.loads(Path(f).read_text()) for f in sys.argv[1:]]
for obj in [generated, stored]:
    print(obj.pop("engines"))
if generated != stored:
    raise ValueError("The ordinary puzzle results changed")
PY
if [[ $1 == build ]]; then exit 0; fi

python3 "$S/research_openings.py" --teacher "$REFERENCE" --out "$D/development.pgn" \
  --avoid "$X/../expansion/development.pgn" --avoid "$X/../forks/development.pgn" --seed 637591 --count 128
cmp "$D/development.pgn" "$X/development.pgn"
taskset -c "${CORE:-6}" python3 "$S/gauntlet.py" "$D/trial-uci" "$REFERENCE" --full-reference \
  --ms 150 --pairs 6 --offset 46 --jobs 1 --book "$X/development.pgn" --out "$D/protected-external.jsonl"
taskset -c "${INTERNAL_CORES:-0,1}" python3 "$S/gauntlet.py" "$D/trial-uci" "$D/clean-uci" \
  --nodes 12000 --pairs 16 --offset 52 --jobs 2 --book "$X/development.pgn" --out "$D/protected-default.jsonl"
for tag in protected-external protected-default; do
  python3 "$S/archive_match.py" "$D/$tag.jsonl" "$D/$tag.pgn" --book "$X/development.pgn"
done
python3 "$X/archive.py" "$D" "$D" --reference "$REFERENCE" --trial "$D/trial-uci" --default "$D/clean-uci"
