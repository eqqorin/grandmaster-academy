# Reproducing the capture tests

Use a disposable checkout of this research branch. Set OLD and NEW to
absolute paths to website builds 367 (8eff8e1) and 368 (beb39b0, the
head of [#285](https://github.com/eqqorin/grandmaster-academy/pull/285)).
Fetch the parent of NEW for the installed-app test. Keep SF set to the
local native reference in [builds.json](builds.json) and TB to a local
Syzygy directory with KPvK, KPPvK, KNvKP, KBvKP, KRvKP and the smaller
material classes. The upgrade test requires Playwright with Chromium.
Set CHROMIUM_PATH for a custom browser location. Evaluation used
rustc 1.101.0, wasm-bindgen 0.2.100, Node 24.24.0 and chess 1.11.2.

Use the stored modules to verify byte identity. Native builds may differ
with target CPU, compiler or path. For new matches create a fresh working
directory and pin the new hashes there. The scripts verifying this set
expect the original binaries. Wall-clock rematches can produce different
games.

## Build and run the website checks

```bash
set -euo pipefail
D="$PWD/engine-core/experiments/exchanges"
A="$D/../twopawns"
U="$D/../conversion"
E="$D/../initiative"
S="$PWD/engine-core/scripts"
T=$(mktemp -d)
mkdir "$T/trade" "$T/guard"
for trial in trade guard; do
  git -C "$OLD" archive HEAD:engine-core | tar -xf - -C "$T/$trial"
done
(cd "$T/trade" && patch -p2 < "$D/trade.patch")
(cd "$T/guard" && patch -p1 < "$D/guard.patch")
for dir in "$OLD/engine-core" "$NEW/engine-core" "$T/trade" "$T/guard"; do
  (cd "$dir" && RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --bin uci)
done
P="$OLD/engine-core/target/release/uci"
C="$NEW/engine-core/target/release/uci"
W="$T/trade/target/release/uci"
G="$T/guard/target/release/uci"
(cd "$NEW/engine-core"
 cargo test --locked
 cargo clippy --locked --all-targets -- -D warnings
 rustfmt --edition 2021 --check src/search.rs)
(cd "$NEW"
 sha256sum -c "$D/production.sha256"
 node tools/release-assets.mjs
 GMA_TEACHER_UCI="$SF" node --test tests/engine-{v04,nnue,syzygy,coaches,telemetry}.mjs \
   tests/diagnostics.mjs tests/release-assets.mjs tests/training-{export,local}.mjs tests/cache142.mjs
 python3 tests/engine-browser.py
 BENCH_MS=1500 BENCH_RUNS=2 node tests/engine-smp.cjs)
python3 "$D/upgrade.py" "$NEW"
node "$S/browser_parity.mjs" "$C" "$NEW/src/engine/wasm" 10000
```

Compile the experimental web module in a separate folder. The identical
commands with NEW/engine-core as source reproduce the release module.

```bash
mkdir "$T/wide"
cp "$OLD/src/engine/"{sharedTable.js,package.json} "$T/wide/"
(cd "$T/trade"
 cargo build --locked --lib --release --target wasm32-unknown-unknown
 wasm-bindgen target/wasm32-unknown-unknown/release/gma_engine.wasm \
    --target web --out-dir "$T/wide/wasm" --no-typescript)
```

## Test the labeled positions

The checked-in vectors work without the original tables. Only the first
block needs the Syzygy files.

```bash
for i in {0..5}; do python3 "$D/positions.py" "$TB" "$i" > "$T/$i.json"; done
python3 - "$T" <<'PY' | cmp - "$D/cases.json"
import json,sys
from pathlib import Path
rows=[r for i in range(6) for r in json.loads((Path(sys.argv[1])/f'{i}.json').read_text())]
print('[\n'+',\n'.join(map(json.dumps,rows))+'\n]')
PY
python3 "$D/captures.py" "$TB" | cmp - "$D/captures.json"
python3 "$D/double.py" "$TB" | cmp - "$D/double.json"
```

```bash
OLDW="$OLD/src/engine/wasm"
NEWW="$NEW/src/engine/wasm"
node "$D/check.mjs" "$OLDW" | cmp - "$D/before.json"
node "$D/check.mjs" "$T/wide/wasm" | cmp - "$D/wide.json"
node "$D/check.mjs" "$NEWW" | cmp - "$D/direct.json"
node "$D/check_scores.mjs" "$OLDW" | cmp - "$D/old-scores.json"
node "$D/check_scores.mjs" "$NEWW" | cmp - "$D/new-scores.json"
node "$D/double.mjs" "$OLDW" "$NEWW" | cmp - "$D/double-results.json"
python3 "$D/report.py" | cmp - "$D/summary.json"
node "$A/ending.mjs" "$A/cases.json" "$NEWW" | cmp - "$A/after.json"
```

For the earlier one-pawn vectors see [their instructions](../initiative/longer/commands.md).
Use the build 366 module as the first argument of
[the earlier repetition replay](../conversion/cycles.mjs) and NEWW
as the second. Compare against its [stored output](../conversion/cycles.json).

## Recheck the tactical and defensive decisions

```bash
python3 "$E/check.py" "$P" > "$T/previous.json"
python3 "$E/check.py" "$W" > "$T/trade.json"
python3 "$E/check.py" "$C" > "$T/direct.json"
python3 "$E/check.py" "$G" > "$T/guard.json"
python3 "$D/tactics.py" "$T/"{previous,trade,direct,guard}.json | cmp - "$D/tactics.json"
python3 "$D/bank.py" "$P" "$G" | cmp - "$D/bank.json"
python3 "$D/mistakes.py" "$SF" "$G" | cmp - "$D/mistakes.json"
python3 "$D/changes.py" "$P" "$G" "$SF" | cmp - "$D/changes.json"
python3 "$D/decisions.py" "$P" "$W" "$C" "$G" | cmp - "$D/decisions.json"
python3 "$D/defense.py" "$SF" "$C" "$G" | cmp - "$D/defense.json"
node "$D/frontier.mjs" "$NEWW" | cmp - "$D/frontier.json"
python3 "$D/compare.py" guard "$G" "$P" "$SF" | cmp - "$D/comparison.json"
python3 "$D/losses.py" "$SF" "$C" | cmp - "$D/losses.json"
python3 "$D/recheck.py" "$SF" "$C" | cmp - "$D/recheck.json"
python3 "$D/replies.py" "$SF" "$C" | cmp - "$D/replies.json"
```

## Verify the original game records

```bash
python3 "$D/verify.py" "$SF"
python3 "$D/deeper.py" "$SF"
python3 "$D/standard.py"
node "$D/standard.mjs"
for tag in trade-{parent,external,longer} guard-{parent,external,longer,deeper} direct-{parent,external,longer}; do
  node "$D/replay.mjs" "$tag" | cmp - "$D/$tag-replay.json"
done
python3 "$D/results.py" | cmp - "$D/results.json"
```

## Repeat the match schedules

The opening generator excludes the main balanced8 book on its own.
These exclusions also cover all previous development books and separate
tests through this research commit. Assign the CPU numbers to available
cores on the test machine. Run timed pairs on a single shared core.

```bash
B="$D/development.pgn"
H="$D/deeper.pgn"
avoid=(--avoid "$A/validation.pgn" --avoid "$U/deeper.pgn" --avoid "$U/retest.pgn")
for f in "$D"/../*/development.pgn; do
  if [[ ! "$f" -ef "$B" ]]; then avoid+=(--avoid "$f"); fi
done
python3 "$S/research_openings.py" --teacher "$SF" --seed 845269 --count 144 \
  "${avoid[@]}" --out "$T/development.pgn"
cmp "$T/development.pgn" "$B"
python3 "$S/research_openings.py" --teacher "$SF" --seed 845411 --count 68 \
  "${avoid[@]}" --avoid "$B" --out "$T/deeper.pgn"
cmp "$T/deeper.pgn" "$H"
internal_match() {
  python3 "$S/gauntlet.py" "$1" "$P" --book "$2" --offset "$3" --pairs "$4" \
    --nodes "$5" --jobs "$6" --out "$T/$7.jsonl"
}
reference_match() {
  taskset -c "$1" python3 "$S/gauntlet.py" "$2" "$SF" --full-reference --book "$3" \
    --offset "$4" --pairs "$5" --ms "$6" --out "$T/$7.jsonl"
}
internal_match "$W" "$B" 0 32 12000 4 trade-parent
reference_match 6 "$W" "$B" 32 8 150 trade-external
reference_match 7 "$W" "$B" 40 4 300 trade-longer
taskset -c 5 python3 "$D/start.py" "$W" "$SF" > "$T/start.jsonl"
internal_match "$G" "$B" 44 64 12000 4 guard-parent
reference_match 6 "$G" "$B" 108 8 150 guard-external
reference_match 7 "$G" "$B" 116 4 300 guard-longer
internal_match "$C" "$B" 120 16 12000 3 direct-parent
reference_match 4 "$C" "$B" 136 8 150 direct-external
internal_match "$G" "$H" 0 64 24000 5 guard-deeper
reference_match 5 "$C" "$H" 64 4 350 direct-longer
```

## Check the deployment while 368 is current

The manifest covers the service worker, release metadata and the
worker's engine dependencies. The package file sets the module type
for local Node tests. Run the same position checks above against the
downloaded module.

```bash
mkdir -p "$T/live"
while read -r hash path; do
  mkdir -p "$T/live/$(dirname "$path")"
  curl -fsSL -H 'Cache-Control: no-cache' "https://gmacademy.app/$path" -o "$T/live/$path"
done < "$D/production.sha256"
(cd "$T/live" && sha256sum -c "$D/production.sha256")
cp "$NEW/src/engine/package.json" "$T/live/src/engine/"
LIVE="$T/live/src/engine/wasm"
node "$D/check.mjs" "$LIVE" | cmp - "$D/direct.json"
node "$D/check_scores.mjs" "$LIVE" | cmp - "$D/new-scores.json"
node "$D/double.mjs" "$OLDW" "$LIVE" | cmp - "$D/double-results.json"
node "$A/ending.mjs" "$A/cases.json" "$LIVE" | cmp - "$A/after.json"
```
