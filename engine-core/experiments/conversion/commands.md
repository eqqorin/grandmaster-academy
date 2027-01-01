# Reproduce the tests for build 367

Use a disposable copy of this research branch with two separate website
checkouts. OLD is b685a6b (build 366) and NEW is a1b0ad9 (the head of
[#284](https://github.com/eqqorin/grandmaster-academy/pull/284)).
Use absolute paths and fetch the parent as well for the upgrade test.
The local Python chess library was 1.11.2. The browser tests use
Playwright and Chromium. Use an offline native Stockfish 19 executable
in SF, identified in [builds.json](builds.json). All external engine
comparisons and tablebase verification run outside the website.

## Builds

Use the unmodified browser modules from each checkout for the exact
byte tests. The optional rebuild uses rustc 1.101.0, wasm-bindgen
0.2.100 and Node 24.24.0. Native builds can vary with the compiler,
path and CPU. Pin new hashes in a fresh directory for new runs and
preserve this folder as the original evidence.

```bash
set -euo pipefail
U="$PWD/engine-core/experiments/conversion"
A="$U/../twopawns"
S="$PWD/engine-core/scripts"
T=$(mktemp -d)
mkdir "$T/trial"
git -C "$OLD" archive HEAD:engine-core | tar -xf - -C "$T/trial"
(cd "$T/trial" && patch -p1 < "$U/pressure.patch")
for src in "$OLD/engine-core" "$NEW/engine-core" "$T/trial"; do
  (cd "$src" && RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --bin uci)
done
CONTROL="$OLD/engine-core/target/release/uci"
CF="$NEW/engine-core/target/release/uci"
PRESS="$T/trial/target/release/uci"
(cd "$NEW/engine-core"
 cargo clippy --all-targets --locked -- -D warnings
 cargo test --release --locked)
(cd "$NEW"
 node tools/release-assets.mjs
 GMA_TEACHER_UCI="$SF" node --test tests/engine-{v04,nnue,syzygy,coaches,telemetry}.mjs \
   tests/diagnostics.mjs tests/release-assets.mjs tests/training-{export,local}.mjs tests/cache142.mjs
 python3 tests/engine-browser.py
 BENCH_MS=1500 BENCH_RUNS=2 node tests/engine-smp.cjs)
python3 "$U/upgrade.py" "$NEW"
node "$S/browser_parity.mjs" "$CF" "$NEW/src/engine/wasm" 10000
```

To regenerate the browser engine in a separate copy of NEW, run
the following from that checkout's engine-core folder.

```bash
cargo build --locked --lib --release --target wasm32-unknown-unknown
wasm-bindgen target/wasm32-unknown-unknown/release/gma_engine.wasm \
  --target web --out-dir ../src/engine/wasm --no-typescript
```

## Repetition tests and tactical comparisons

The checked-in cases require no downloads. To regenerate them, use
[the two-pawn enumeration](../twopawns/commands.md) with a local Fathom
checkout and local Syzygy tables. Set VECTORS to the generated sole.bin
and TB to the WDL directory. The first command is optional.

```bash
python3 "$U/cycles.py" "$VECTORS" "$TB" | cmp - "$U/cases.json"
node "$U/cycles.mjs" "$OLD/src/engine/wasm" "$NEW/src/engine/wasm" | cmp - "$U/cycles.json"
node "$A/ending.mjs" "$A/cases.json" "$NEW/src/engine/wasm" | cmp - "$A/after.json"
python3 "$U/../initiative/check.py" "$CONTROL" > "$T/control.json"
python3 "$U/../initiative/check.py" "$CF" > "$T/history.json"
python3 "$U/../initiative/check.py" "$PRESS" > "$T/pressure.json"
python3 "$U/tactics.py" "$T/control.json" "$T/history.json" "$T/pressure.json" | cmp - "$U/tactics.json"
python3 "$U/mistakes.py" "$SF" "$PRESS"
python3 "$U/changes.py" "$CONTROL" "$PRESS" "$SF"
```

## Archived games

The verification scripts check hashes, opening assignments, colors,
per-move records, outcomes and reference options. Run the independent
JS replay for each series. The selected rematch has its own file and
is counted separately.

```bash
python3 "$U/verify.py" "$SF"
for match in history-{parent,external,repeat,fresh} pressure-{parent,external,check} revised-{external,repeat}; do
  node "$U/replay.mjs" "$match" | cmp - "$U/$match-replay.json"
done
python3 "$U/standard.py"
node "$U/standard.mjs"
python3 "$U/draw.py" "$CF" "$CONTROL"
python3 "$U/review_draw.py" "$SF"
python3 "$U/compare.py" history "$CF" "$CONTROL" "$SF"
python3 "$U/compare.py" pressure "$PRESS" "$CONTROL" "$SF"
python3 "$U/openings.py" "$SF" "$CF" "$PRESS"
```

## Repeat the schedules

The book generator automatically excludes the main balanced8 book.
The other exclusions cover eight previous development sets plus the
earlier validation set at both eight and sixteen plies. Use the
archived research commit when reproducing these exclusions. Set the
CPU numbers to available cores on your host, keeping both competitors
on the same core. Clocked games vary with host load.

```bash
B="$U/development.pgn"
avoid=(--avoid "$A/validation.pgn")
for f in "$U"/../*/development.pgn; do
  if [[ ! "$f" -ef "$B" ]]; then avoid+=(--avoid "$f"); fi
done
python3 "$S/research_openings.py" --teacher "$SF" --seed 561901 --count 192 \
  "${avoid[@]}" --out "$T/development.pgn"
cmp "$T/development.pgn" "$B"
internal_match() {
  python3 "$S/gauntlet.py" "$1" "$CONTROL" --book "$B" --nodes 12000 \
    --offset "$2" --pairs "$3" --jobs "$4" --out "$T/$5.jsonl"
}
reference_match() {
  taskset -c "$1" python3 "$S/gauntlet.py" "$2" "$SF" --book "$B" --full-reference \
    --offset "$3" --pairs "$4" --ms "$5" --out "$T/$6.jsonl"
}
internal_match "$CF" 0 32 3 history-parent
reference_match 6 "$CF" 32 8 150 history-external
taskset -c 6 python3 "$U/start.py" "$CF" "$SF" > "$T/start.jsonl"
internal_match "$PRESS" 40 64 5 pressure-parent
reference_match 6 "$PRESS" 104 8 150 pressure-external
reference_match 5 "$CF" 33 1 300 history-repeat
reference_match 5 "$CF" 112 12 250 history-fresh
internal_match "$PRESS" 124 64 4 pressure-check
```

## Deployed files

Use this check while build 367 is the live release. For later versions
check the hashes against the archived site tree instead.

```bash
(cd "$NEW" && sha256sum -c "$U/production.sha256")
mkdir "$T/public"
(cd "$T/public"
 while read -r hash file; do
   mkdir -p "$(dirname "$file")"
   curl --fail --silent --show-error --location "https://gmacademy.app/$file" -o "$file"
 done < "$U/production.sha256"
 sha256sum -c "$U/production.sha256")
cp "$NEW/src/engine/package.json" "$T/public/src/engine/"
node "$U/cycles.mjs" "$OLD/src/engine/wasm" "$T/public/src/engine/wasm" | cmp - "$U/cycles.json"
```

## Deeper follow-up

The combined native candidate is the exact same patch applied to NEW.
The match scores and budgets are separate. Use the same variables
defined above. For runs after publication, use the full source tree
of build 367 or the head of #284, which has the same content.

```bash
mkdir "$T/combined"
git -C "$NEW" archive HEAD:engine-core | tar -xf - -C "$T/combined"
(cd "$T/combined"
 patch -p1 < "$U/pressure.patch"
 RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --bin uci)
COMBO="$T/combined/target/release/uci"
python3 "$S/research_openings.py" --teacher "$SF" --seed 671429 --count 56 \
  "${avoid[@]}" --avoid "$B" --out "$T/deeper.pgn"
cmp "$T/deeper.pgn" "$U/deeper.pgn"
python3 "$S/gauntlet.py" "$COMBO" "$CF" --book "$U/deeper.pgn" --offset 0 \
  --pairs 48 --nodes 24000 --jobs 5 --out "$T/combined-parent.jsonl"
taskset -c 6 python3 "$S/gauntlet.py" "$COMBO" "$SF" --full-reference --book "$U/deeper.pgn" \
  --offset 48 --pairs 8 --ms 200 --out "$T/combined-external.jsonl"
python3 "$U/bank.py" "$CF" "$COMBO" | cmp - "$U/deeper-bank.json"
python3 "$U/deeper.py" "$SF"
for tag in combined-parent combined-external; do
  node "$U/replay.mjs" "$tag" | cmp - "$U/$tag-replay.json"
done
```

## Isolate the evaluation terms

The tool below copies the temporary combined build, toggles its three
terms and checks mask 0 against the unmodified control and mask 7
against the full trial. It never modifies the website. Use the same
binary identities as in the deeper comparison.

```bash
python3 "$U/ablate.py" "$T/combined" "$T/ablate"
(cd "$T/ablate" && RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --bin uci)
python3 "$U/isolate.py" "$CF" "$COMBO" "$T/ablate/target/release/uci"
```

## Remove the attacked pawn term

Apply both patches in order in a fresh copy. The optional third
argument to bank.py sets the revised budget. Its gain_both and
loss_both fields compare that run to the initial 10,000-node pressure
trial. To compare the revised budgets to each other intersect the two
gained lists and the two lost lists directly.

```bash
mkdir "$T/revised"
git -C "$NEW" archive HEAD:engine-core | tar -xf - -C "$T/revised"
(cd "$T/revised"
 patch -p1 < "$U/pressure.patch"
 patch -p1 < "$U/revised.patch"
 RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --bin uci)
REV="$T/revised/target/release/uci"
python3 "$U/bank.py" "$CF" "$REV" 10000 | cmp - "$U/revised-10k.json"
python3 "$U/bank.py" "$CF" "$REV" 20000 | cmp - "$U/revised-20k.json"
python3 "$U/mistakes.py" "$SF" "$REV" --revised | cmp - "$U/revised-mistakes.json"
reference_match 5 "$REV" 188 4 150 revised-external
reference_match 6 "$REV" 190 1 300 revised-repeat
python3 "$U/draw.py" "$REV" "$CF" --revised | cmp - "$U/revised-draw.json"
python3 "$U/review_draw.py" "$SF" --revised | cmp - "$U/review-revised.json"
python3 "$U/contrast.py" "$SF" "$COMBO" | cmp - "$U/contrast.json"
python3 "$U/defense.py" "$SF" | cmp - "$U/defense.json"
```

## Fresh internal comparison and final totals

```bash
python3 "$S/research_openings.py" --teacher "$SF" --seed 834613 --count 64 \
  "${avoid[@]}" --avoid "$B" --avoid "$U/deeper.pgn" --out "$T/retest.pgn"
cmp "$T/retest.pgn" "$U/retest.pgn"
taskset -c 0-4,7-8 python3 "$S/gauntlet.py" "$REV" "$CF" --book "$U/retest.pgn" \
  --offset 0 --pairs 64 --nodes 12000 --jobs 7 --out "$T/revised-parent.jsonl"
python3 "$U/retest.py"
node "$U/replay.mjs" revised-parent | cmp - "$U/revised-parent-replay.json"
python3 "$U/results.py" | cmp - "$U/results.json"
```
