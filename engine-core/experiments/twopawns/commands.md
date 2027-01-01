# Reproduce the comparisons

Use a disposable checkout of this research branch. Set OLD and NEW to
absolute paths for separate website checkouts at 1d839db and 74f73bb.
The latter is the head of [#283](https://github.com/eqqorin/grandmaster-academy/pull/283).
Fetch the parent as well for the Chromium upgrade test. Set SF to the
local native reference in [verified.json](verified.json), F to Fathom's
src directory and TB to a local Syzygy WDL directory including the
three- and four-piece endings reachable by capture and promotion.
These are offline tools. No reference executable or third-party
table ships with the site.

The runs used rustc 1.101.0, wasm-bindgen 0.2.100, Node 24.24.0,
Python chess 1.11.2 and Playwright with Chromium. Native hashes depend
on compiler, paths and CPU. Keep [builds.json](builds.json) intact
when checking the supplied records. For new runs use a separate
directory with the new hashes and logs.

```bash
set -euo pipefail
A="$PWD/engine-core/experiments/twopawns"
S="$PWD/engine-core/scripts"
E="$A/../initiative"
B="$A/../rookrace/development.pgn"
T=$(mktemp -d)
python3 "$A/castle.py" "$OLD/engine-core" "$T/castle"
for src in "$OLD/engine-core" "$NEW/engine-core" "$T/castle"; do
  (cd "$src" && RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --bin uci)
done
PRIOR="$OLD/engine-core/target/release/uci"
C="$NEW/engine-core/target/release/uci"
CASTLE="$T/castle/target/release/uci"
(cd "$NEW/engine-core" && cargo test --locked --release &&
  cargo clippy --all-targets --locked -- -D warnings)
(cd "$NEW" && node tools/release-assets.mjs)
python3 "$A/upgrade.py" "$NEW"
python3 "$A/smoke.py" "$NEW/engine-core/tests/openings.txt"
```

## Endgame comparison

Use the exact browser modules in the website commits. To rebuild
the main module, run these commands in a clean copy of the release.

```bash
(cd "$NEW/engine-core" &&
  cargo build --locked --lib --release --target wasm32-unknown-unknown &&
  wasm-bindgen target/wasm32-unknown-unknown/release/gma_engine.wasm \
    --target web --out-dir ../src/engine/wasm --no-typescript)
```

The raw table and independent test vectors are disposable.

```bash
cp "$NEW/engine-core/"{kpk_gen,kppk_gen}.rs "$NEW/engine-core/src/kpk.rs" "$A/"{dictionary,table}.rs "$T/"
(cd "$T"
 rustc --edition=2021 -O table.rs -o solve
 ./solve
 OUT_DIR="$T" rustc --edition=2021 -O dictionary.rs -o check
 ./check kppk.raw | cmp - "$A/dictionary.json")
gcc -O3 -I"$F" "$A/verify_table.c" "$F/tbprobe.c" -pthread -o "$T/verify"
"$T/verify" "$TB" "$T/kppk.raw" | cmp - "$A/table.json"
gcc -std=gnu11 -O3 -pthread -I"$F" "$A/unique.c" -o "$T/select"
"$T/select" "$TB" "$T/sole.bin" | cmp - "$A/unique.json"
for side in white black; do
  node "$A/unique.mjs" "$T/sole.bin" "$side" "$OLD/src/engine/wasm" \
    "$NEW/src/engine/wasm" | cmp - "$A/$side.json"
done
python3 "$A/positions.py" "$TB" | cmp - "$A/cases.json"
node "$A/ending.mjs" "$A/cases.json" "$OLD/src/engine/wasm" | cmp - "$A/before.json"
node "$A/ending.mjs" "$A/cases.json" "$NEW/src/engine/wasm" | cmp - "$A/after.json"
```

## Match evidence

Check the archived results with both sets of chess rules. The Python
checks require the recorded reference hash. The JS replay uses the
site's chess library. Both read local files.

```bash
for option in '' --validation --longer; do
  python3 "$A/verify.py" "$SF" $option
  node "$A/replay.mjs" $option
done
python3 "$A/standard.py"
node "$A/standard.mjs"
python3 "$A/decisions.py" "$CASTLE" "$SF"
python3 "$A/diverge.py" "$CASTLE" "$PRIOR" "$SF"
python3 "$A/openings.py" "$SF" "$C" "$CASTLE"
python3 "$A/diagnose.py" "$SF" "$C" "$CASTLE"
python3 "$A/children.py" "$C" "$SF"
for engine in "$PRIOR" "$C" "$CASTLE"; do python3 "$E/check.py" "$engine"; done
```

To repeat the matches, use the book offsets from [PLAN.md](PLAN.md).
The timed games ran serially on one CPU with both engines pinned to it.
Select an available CPU. Clocked results vary with system load.

```bash
avoid=()
for suite in "$A"/../*/development.pgn; do avoid+=(--avoid "$suite"); done
python3 "$S/research_openings.py" --teacher "$SF" --seed 187023 \
  --count 96 "${avoid[@]}" --out "$T/validation.pgn"
cmp "$T/validation.pgn" "$A/validation.pgn"
fixed() {
  python3 "$S/gauntlet.py" "$1" "$PRIOR" --nodes 12000 --offset "$2" \
    --pairs "$3" --jobs "$4" --book "$5" --out "$T/$6.jsonl"
}
timed() {
  taskset -c 6 python3 "$S/gauntlet.py" "$1" "$SF" --full-reference \
    --ms "$2" --offset "$3" --pairs "$4" --book "$B" --out "$T/$5.jsonl"
}
fixed "$CASTLE" 213 12 3 "$B" castle-parent
timed "$CASTLE" 150 225 4 castle-external
fixed "$C" 229 16 3 "$B" pawns-parent
timed "$C" 150 245 8 pawns-external
fixed "$CASTLE" 0 96 4 "$T/validation.pgn" castle-validation
taskset -c 6 python3 "$A/start.py" "$C" "$SF" > "$T/start.jsonl"
timed "$CASTLE" 300 253 3 castle-longer
```

Reserve fresh openings for the next test. Reproduction games from
these same openings are repeats.

## Website verification

The release hashes in this folder refer to build 366. To check a
site still serving that release, download the eight public files,
verify the hashes and execute the public binary. After a newer
release, use the archived website commit for reproduction.

```bash
mkdir -p "$T/production"
(cd "$T/production"
 while read -r hash file; do
   mkdir -p "$(dirname "$file")"
   curl --fail --silent --show-error --location "https://gmacademy.app/$file" -o "$file"
 done < "$A/production.sha256"
 sha256sum -c "$A/production.sha256")
cp "$NEW/src/engine/package.json" "$T/production/src/engine/"
node "$A/ending.mjs" "$A/cases.json" "$T/production/src/engine/wasm" | cmp - "$A/after.json"
for side in white black; do
  node "$A/unique.mjs" "$T/sole.bin" "$side" "$OLD/src/engine/wasm" \
    "$T/production/src/engine/wasm" | cmp - "$A/$side.json"
done
```
