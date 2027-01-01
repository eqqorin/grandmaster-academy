# Reproduce the Crownforge tests

Use a research checkout and two clean website worktrees. `OLD` is 92412f5
(build 368). `SITE` is f0abe0a (the head of [#286](https://github.com/eqqorin/grandmaster-academy/pull/286))
with its parent available for the service worker test. Use absolute paths.
The recorded environment used python-chess 1.11.2, Node 24, rustc 1.101.0
and wasm-bindgen 0.2.100. Use the native Stockfish 19 identified by
[builds.json](builds.json) for SF. All searches and table probes run locally.

## Replay games and reconcile results

Start in the research checkout's engine-core directory. Fetch the sibling
research commit used for opening exclusions if needed. Enable Python assertions.

```bash
set -euo pipefail
export HN=$PWD/experiments/breakthrough HW=$(mktemp -d) V=$(mktemp -d)
export BZ=$PWD/experiments/initiativeplay L=$PWD/experiments/kingnet
export A=$PWD/experiments/twopawns U=$PWD/experiments/conversion D=$PWD/experiments/exchanges
export SIB=9221a615518de31e172f75398883d4a09e9d28d5
mkdir "$V/sibling"
git ls-tree -r --full-tree --name-only "$SIB" |
  grep -E '^engine-core/experiments/[^/]+/development.pgn$' |
  while read -r path; do
    git show "$SIB:$path" > "$V/sibling/$(basename "$(dirname "$path")").pgn"
  done
python3 "$HN/verify.py" "$SF" "$V"
for model in stride finish;do
  python3 "$HN/standard.py" "$model"
  node "$HN/standard.mjs" "$model"
done
python3 "$HN/rematch.py" "$SF"
for tag in {stride,finish}-{parent,fast,swift,long,deep} finish-reserve-{0..5} rematch; do
  node "$HN/replay.mjs" "$tag" > "$HW/$tag-replay.json"
done
python3 "$HN/results.py" "$HW" | cmp - "$HN/results.json"
```

The logs have engine identities, color order, moves, wall times, depths
and node counts. The checks compare game notation with the raw moves,
turn by turn. The rematch is kept outside the fresh-opening calculation.
Both paths use actual terminal positions and existing draw claims.

## Check the three-piece table and web module

The browser comparison needs only the two site builds. For full enumeration,
set FATHOM to the local Fathom src directory and TB to a local Syzygy
directory with KRvK and KQvK WDL files. The generated 2,097,152 labels
have SHA-256 f7e53095858c809b675b69702f2cdeabb8678a9c10f5c4ed8dcd0951a6be3cd3.
Syzygy checks outcomes. The independent recurrence check uses all legal
successors from the Crownforge move generator to check distances.

```bash
old="$OLD/src/engine/wasm"
new="$SITE/src/engine/wasm"
node "$HN/endings.mjs" "$old" "$new" | cmp - "$HN/endings.json"
node "$A/ending.mjs" "$A/cases.json" "$new" | cmp - "$A/after.json"
node "$D/check.mjs" "$new" | cmp - "$D/direct.json"
node "$D/double.mjs" "$old" "$new" > "$HW/double.json"
mkdir "$HW/solo" "$HW/pawn"
git -C "$SITE" archive HEAD:engine-core | tar -xf - -C "$HW/solo"
git -C "$OLD" archive HEAD:engine-core | tar -xf - -C "$HW/pawn"
(cd "$HW/pawn" && patch -p1 < "$HN/stride.patch")
for pair in solo:finish pawn:stride; do
  name=${pair#*:}
  dir=${pair%:*}
  (cd "$HW/$dir" && RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --bin uci)
  cp "$HW/$dir/target/release/uci" "$HW/$name"
  bash "$HN/checks.sh" "$name" "$dir"
  python3 "$L/tactics.py" "$HW/$name" "$name" > "$HW/$name-bank.json"
done
gcc -O3 -I"$FATHOM" "$HN/oracle.c" "$FATHOM/tbprobe.c" -pthread -o "$HW/oracle"
"$HW/oracle" "$TB" > "$HW/labels.bin"
bash "$HN/proof.sh"
cmp "$HW/proof.json" "$HN/proof.json"
cmp "$HW/cases.json" "$HN/cases.json"
(cd "$SITE"
  sha256sum -c "$HN/production.sha256"
  node tools/release-assets.mjs
  GMA_TEACHER_UCI="$SF" node --test tests/engine-{v04,nnue,syzygy,coaches,telemetry}.mjs \
    tests/diagnostics.mjs tests/release-assets.mjs tests/training-{export,local}.mjs tests/cache142.mjs
  python3 tests/engine-browser.py
  BENCH_MS=1500 BENCH_RUNS=2 node tests/engine-smp.cjs)
python3 "$HN/upgrade.py" "$SITE"
```

Playwright needs Chromium. Use CHROMIUM_PATH if the executable is in a
custom location. Toolchain paths, CPU options and compiler versions can
change binary hashes. Use exact recorded builds for identity checks.
For a new experiment, make a disposable copy with a separate set of
hashes and logs. Keep the archived data intact.

## Offline diagnosis and new play

```bash
python3 "$HN/timeline.py" "$SF" initial > "$HW/initial-timeline.jsonl"
python3 "$HN/timeline.py" "$SF" reserve > "$HW/reserve-timeline.jsonl"
python3 "$HN/repetition.py" "$SF" > "$HW/repetition.jsonl"
python3 "$HN/opening.py" "$SF" "$HW/finish" > "$HW/opening.jsonl"
python3 "$HN/opportunity.py" "$SF" "$HW/finish" > "$HW/opportunity.jsonl"
python3 "$HN/decisions.py" stride "$HW/stride" > "$HW/stride-decisions.json"
python3 "$HN/defense.py" "$HW/finish" > "$HW/defense.json"
```

To rerun the games in a disposable copy, export REL as the native build
368 UCI path and export SF, SITE and the directories above. Run book.sh
with Bash to reproduce the seeded book in HW. Check the book hash and
use ids.py with HW, REL and SF as arguments to verify the builds. Run
`bash "$HN/run.sh" stride 0`, then `bash "$HN/run.sh" finish 36`,
`bash "$HN/reserve.sh"` and `bash "$HN/retry.sh"`. These scripts use
Linux taskset with cores 1 through 7. Wall-clock play varies between runs.

To reproduce the king-safety experiment in a separate engine directory
and check when each engine recognizes danger, use these commands.

```bash
mkdir "$HW/shelter"
git -C "$SITE" archive HEAD:engine-core | tar -xf - -C "$HW/shelter"
(cd "$HW/shelter"
  patch -p1 < "$HN/shelter.patch"
  cargo test --locked --lib
  RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --bin uci)
cp "$HW/shelter/target/release/uci" "$HW/shelter-uci"
python3 "$HN/defense.py" "$HW/shelter-uci" > "$HW/shelter-defense.json"
python3 "$L/tactics.py" "$HW/shelter-uci" shelter > "$HW/shelter-bank.json"
python3 "$HN/horizon.py" "$HW/finish" "$SF" > "$HW/horizon.jsonl"
```

The horizon test replays the actual moves after each mistake and runs
a fresh search at each root. It retains the played move history and
reports the evaluations from Crownforge's perspective.
