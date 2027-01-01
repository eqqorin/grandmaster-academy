# Reproduce the investigation

Start in engine-core on this research branch. Use the website checkout
of [368](https://github.com/eqqorin/grandmaster-academy/commit/92412f5862a96fa187380917cc1b98ac3d91fd33)
as SITE. Choose local paths for SF (native Stockfish 19) and TB (the
offline WDL table directory). Use Python with chess 1.11.2, Node 24,
Rust 1.101.0, wasm-bindgen 0.2.100 and the wasm32-unknown-unknown
target. The checks of original records pin the original executable
hashes. Architecture, compiler and build flags can affect native bytes.

## Recheck the archive

The book games are replayed by Python chess and chess.js. The two
standard-start games use separate checks because they have no opening
moves. The mating trees can be verified without any engine.

```bash
set -euo pipefail
export I="$PWD/experiments/diagnosis" J=$(mktemp -d)
export A="$PWD/experiments/twopawns" U="$PWD/experiments/conversion" D="$PWD/experiments/exchanges"
export SITE SF TB
python3 "$I/standard.py"
node "$I/standard.mjs"
python3 "$I/verify.py" "$SF"
for tag in clock-{0,1,2,3}-{150,1000} speed-{parent,external,longer}; do
  node "$I/replay.mjs" "$tag" | cmp - "$I/$tag-replay.json"
done
python3 "$I/chances.py" | cmp - "$I/chances.json"
python3 "$I/endings.py" "$TB" | cmp - "$I/endings.json"
python3 "$I/mates.py" | cmp - "$I/mates.json"
python3 "$I/themes.py" | cmp - "$I/themes.json"
python3 "$I/report.py" | cmp - "$I/report.json"
```

## Prepare independent executables

Each trial starts with unmodified build 368. Use a separate Cargo
target directory per variant to ensure an earlier build cannot be
reused while switching between source trees.

```bash
for v in direct speed compact probe; do
  mkdir "$J/$v"
  git -C "$SITE" archive 92412f5:engine-core | tar -xf - -C "$J/$v"
  if [[ "$v" != direct ]]; then (cd "$J/$v" && patch -p1 < "$I/$v.patch"); fi
  (cd "$J/$v" && CARGO_TARGET_DIR="$J/target-$v" RUSTFLAGS='-C target-cpu=native' \
    cargo build --locked --release --bin uci)
  cp "$J/target-$v/release/uci" "$J/$v-uci"
done
export REL="$J/direct-uci"
bash "$I/check-builds.sh"
cp "$SITE/src/engine/"{sharedTable.js,package.json} "$J/"
for v in speed compact; do
  (cd "$J/$v" && CARGO_TARGET_DIR="$J/target-$v" \
    cargo build --locked --lib --release --target wasm32-unknown-unknown)
  wasm-bindgen "$J/target-$v/wasm32-unknown-unknown/release/gma_engine.wasm" \
    --target web --no-typescript --out-dir "$J/$v-wasm"
done
sha256sum "$SF" "$J/"*-uci "$J/"*-wasm/gma_engine_bg.wasm
```

## Repeat the decision studies

The score comparisons use the full game histories. Reference searches
reset between positions. Browser timing varies and requires a repeat
on the same core. All CPU times include any work charged to that Node
process. The compact trial failed the identical-output requirement.
Its separate comparison keeps all differences instead of stopping at
the first one.

```bash
python3 "$I/network.py" "$REL" "$SITE" | cmp - "$I/network.json"
python3 "$I/trace.py" "$SF" "$REL" | cmp - "$I/trace.jsonl"
python3 "$I/trace.py" "$SF" "$REL" clock-{0,1,2,3}-{150,1000} | cmp - "$I/controls.jsonl"
python3 "$I/trace.py" "$SF" "$REL" start | cmp - "$I/standard-trace.jsonl"
python3 "$I/compare.py" "$SF" "$REL" | cmp - "$I/compare.jsonl"
python3 "$I/horizon.py" "$SF" "$REL" | cmp - "$I/horizon.jsonl"
python3 "$I/ablate.py" "$J/probe-uci" "$SF" | cmp - "$I/ablate.jsonl"
python3 "$I/fresh.py" "$SF" "$REL" "$J/probe-uci" | cmp - "$I/fresh.jsonl"
python3 "$I/stall.py" "$SF" "$REL" "$J/speed-uci" | cmp - "$I/stall.json"
python3 "$I/tactics.py" "$REL" direct | cmp - "$I/direct-bank.json"
python3 "$I/tactics.py" "$SF" reference | cmp - "$I/reference-bank.json"
python3 "$I/tactics.py" "$J/speed-uci" speed | cmp - "$I/speed-bank.json"
python3 "$I/quiet.py" "$REL" "$J/probe-uci" | cmp - "$I/quiet.json"
taskset -c 3 node "$I/perf.mjs" "$SITE/src/engine/wasm" "$J/speed-wasm" > "$J/timing.json"
node "$I/compact.mjs" "$SITE/src/engine/wasm" "$J/compact-wasm" | cmp - "$I/compact-check.json"
```

## Repeat the matches

Run only on a disposable copy. Earlier commands verify the old evidence.
The following commands save new games in a separate directory. Update
CPU affinity for the available cores. The recorded controls alternated
the order of the two time limits by opening. New games can differ.

```bash
bash "$I/openings.sh"
cmp "$J/development.pgn" "$I/development.pgn"
taskset -c 8 python3 "$I/start.py" "$REL" "$SF" > "$J/start.jsonl"
bash "$I/clocks.sh"
bash "$I/matches.sh"
```
