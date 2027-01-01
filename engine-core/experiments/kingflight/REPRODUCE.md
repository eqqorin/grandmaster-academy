# Reproduction guide

The research directory records the match data. The production implementation
is in [#287](https://github.com/eqqorin/grandmaster-academy/pull/287).
Use this research checkout and clean website worktrees with absolute paths.
Start in the research checkout's engine-core directory and keep Python
assertions enabled. Testing used rustc 1.101.0, wasm-bindgen 0.2.100,
python-chess 1.11.2 and Node 24.

## Inputs and replay

Set `OLD` to website commit 51288e1, `SITE` to 4fec458 with its parent
available and `SF` to the native reference in [builds.json](builds.json).
Have the sibling research commit in the local Git object database for
the opening exclusion check. The timing data describes the recorded games.
A new wall-clock match may play different moves.

```bash
set -euo pipefail
export ND="$PWD/experiments/kingflight" NW=$(mktemp -d)
export HN="$PWD/experiments/breakthrough" L="$PWD/experiments/kingnet"
export A="$PWD/experiments/twopawns" U="$PWD/experiments/conversion"
export BZ="$PWD/experiments/initiativeplay" D="$PWD/experiments/exchanges"
export SIB2=5673da5ef489949e3f348804ec9271dd829e08a1
mkdir -p "$NW/sibling"
git ls-tree -r --full-tree --name-only "$SIB2" |
  grep -E '^engine-core/experiments/[^/]+/development.pgn$' |
  while read -r path; do
    git show "$SIB2:$path" > "$NW/sibling/$(basename "$(dirname "$path")").pgn"
  done
bash "$ND/checkseries.sh"
```

The verification regenerates the notation with python-chess and checks
the original settings, paired starts, scores, identities and timing records.
The website rules engine independently replays the logs and notation.
The separate time audit lists all reference turns without a completed
iteration. The two games with the release candidate have their own
[build identities](guard-builds.json).

## Browser checks

```bash
W0="$OLD/src/engine/wasm"
W1="$SITE/src/engine/wasm"
python3 "$ND/threats.py" | cmp - "$ND/cases.json"
node "$ND/emergency.mjs" "$W0" | cmp - "$ND/before.json"
node "$ND/emergency.mjs" "$W1" --require-clean | cmp - "$ND/after.json"
node "$ND/latency.mjs" "$W0" "$W1"
(cd "$SITE"
  sha256sum -c "$ND/candidate.sha256"
  node tools/release-assets.mjs
  GMA_TEACHER_UCI="$SF" node --test tests/engine-{v04,nnue,syzygy,coaches,telemetry}.mjs \
    tests/diagnostics.mjs tests/release-assets.mjs tests/training-{export,local}.mjs tests/cache142.mjs
  python3 tests/engine-browser.py
  BENCH_MS=1500 BENCH_RUNS=2 node tests/engine-smp.cjs)
python3 "$ND/upgrade.py" "$SITE"
```

The browser tests use Playwright. Set CHROMIUM_PATH for a custom Chromium
executable. Use stored browser modules to reproduce their exact hashes.

## Native and browser builds

Compile in scratch directories. The patches are alternatives, each applied
to 369 independently. For fresh measurements use a disposable copy of
the research directory so the scripts can save new output files there.
New compiler versions, CPU flags and build paths may affect the binary
hash. Never change the original identities to make a rerun match.

```bash
for t in king reply direct; do
  mkdir "$NW/$t-src"
  git -C "$OLD" archive HEAD:engine-core | tar xf - -C "$NW/$t-src"
done
(cd "$NW/direct-src" && RUSTFLAGS='-C target-cpu=native' cargo build --release --locked --bin uci)
export NOW="$NW/direct-src/target/release/uci"
for t in king reply;do
  (cd "$NW/$t-src"
    patch -p1 < "$ND/$t.patch"
    RUSTFLAGS='-C target-cpu=native' cargo build --release --locked --bin uci
    cargo test --locked
    cargo clippy --locked --all-targets -- -D warnings)
  cp "$NW/$t-src/target/release/uci" "$NW/$t"
  python3 "$HN/defense.py" "$NW/$t" > "$NW/$t-defense.json"
  python3 "$L/tactics.py" "$NW/$t" "$t" > "$NW/$t-bank.json"
done
mkdir "$NW/deploy"
git -C "$SITE" archive HEAD:engine-core | tar xf - -C "$NW/deploy"
(cd "$NW/deploy"
  cargo test --locked
  cargo clippy --locked --all-targets -- -D warnings
  RUSTFLAGS='-C target-cpu=native' cargo build --release --locked --bin uci
  cargo build --release --locked --lib --target wasm32-unknown-unknown)
cp "$NW/deploy/target/release/uci" "$NW/guard"
mkdir -p "$NW/previous"
cp -r "$OLD/src/engine/"{package.json,sharedTable.js,wasm} "$NW/previous/"
wasm-bindgen "$NW/deploy/target/wasm32-unknown-unknown/release/gma_engine.wasm" \
  --target web --no-typescript --out-dir "$NW/wasm"
cp "$SITE/src/engine/"{sharedTable.js,package.json} "$NW/"
node scripts/browser_parity.mjs "$NW/guard" "$NW/wasm" 10000
bash "$ND/parity.sh"
python3 "$ND/defenses.py" "$SF" "$NOW" "$NW/king" "$NW/reply" > "$NW/defenses.jsonl"
```

For a fresh competition use a separate disposable copy with the same paths
and a new NW. Run book.sh to regenerate the opening sample, then compare
the result against development.pgn. Set build identities for the new
competition before running. Run matches.sh with initial, trial and
confirm in order, then testguard.sh for the separate release check.
The competition uses taskset on Linux. Each opponent pair runs on the
same CPU with one thread each. The original batches overlapped where
the CPU assigned to a later group had finished its earlier games.
The host was shared with other tests.

## Draw analysis

Set TABLES to a directory containing KRvKR, KRPvKR, KRvKP, KRvK and
KPvK files from the public Syzygy [WDL](https://tablebase.lichess.ovh/tables/standard/3-4-5-wdl/)
and [DTZ](https://tablebase.lichess.ovh/tables/standard/3-4-5-dtz/)
sets. The file hashes are saved with the result. These checks run after
the games. The website and playing engines do not use these downloads.

```bash
python3 "$ND/longdraw.py" "$SF" "$TABLES" proof | cmp - "$ND/rook-proof.json"
python3 "$ND/longdraw.py" "$SF" "$TABLES" scan > "$NW/longdraw.jsonl"
python3 "$ND/shortdraw.py" "$SF" > "$NW/shortdraw.jsonl"
```

## Follow-up checks

The supplementary games use fresh processes from the initial position.
Keep the follow-up separate when comparing the scheduled 150 games.
The knight experiment applies to the release tree at bb6342e. The patch
tests whether a knight attacks the opponent's queen after moving.

```bash
# The build and clock checks above use the exact recorded binaries.
python3 "$ND/mistakes.py" "$SF" "$NW/guard" "$NW/king" > "$NW/mistakes.txt"
python3 -c 'import json,sys;print(json.dumps(list(map(json.loads,sys.stdin)),indent=2))' \
  < "$NW/mistakes.txt" | cmp - "$ND/mistakes.json"
mkdir "$NW/tempo-src"
git -C "$SITE" archive HEAD:engine-core | tar xf - -C "$NW/tempo-src"
(cd "$NW/tempo-src"
  patch -p1 --fuzz=0 < "$ND/tempo.patch"
  RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --bin uci
  cargo test --locked
  cargo clippy --locked --all-targets -- -D warnings
  cp target/release/uci "$NW/tempo")
python3 "$L/tactics.py" "$NW/tempo" tempo > "$NW/tempo-bank.json"
python3 "$ND/tempo/recheck.py" "$SF" "$NW/tempo" > "$NW/recheck.json"
```

On a fresh copy, use `bash "$ND/longer/run.sh"` and
`bash "$ND/tempo/run.sh"` to play the supplementary games.
Use `bash "$ND/progress.sh"` to repeat the postgame sampling.
The original diagnostics used CPU 8 where possible. The two longer
release games used CPU 6 for White and CPU 0 for Black.

To reproduce the third draw review, run
`python3 "$ND/repetition.py" "$SF" > "$NW/repetition.json"`.
The postgame score is from the side to move. A forced root score
comes from a fresh analysis that allows just that move.

## Deployment verification

These checks describe production while build 370 was current.
For historical builds use the checkout and compare against candidate.sha256
locally. The file list covers both the worker and its browser cache.

```bash
for mode in live live-query;do
  output="$NW/$mode"
  mkdir -p "$output"
  query=""
  if [[ $mode == live-query ]];then query="?v=bb6342ef9bcc";fi
  (cd "$output"
    while read -r hash file; do
      mkdir -p "$(dirname "$file")"
      curl -fsSL -H 'Cache-Control: no-cache' "https://gmacademy.app/$file$query" -o "$file"
    done < "$ND/candidate.sha256"
    sha256sum -c "$ND/candidate.sha256"
    cp "$SITE/src/engine/package.json" src/engine/
    node "$ND/emergency.mjs" "$output/src/engine/wasm" --require-clean | cmp - "$ND/after.json")
done
```

The initial single-call timings in latency.json recorded only elapsed
time. The repeat added thread CPU readings. The clock resolution
can round very short calls to zero. For batch timings use both module
orders with a warmup and four passes per module. The initial run in
timing.json predates the completed-search digest check in the repeats.

```bash
node "$ND/timing.mjs" "$W1" "$W0" > "$NW/reversed.json"
node "$ND/timing.mjs" "$W0" "$W1" > "$NW/retest.json"
```

For the normal opening comparison run
`node "$ND/timing.mjs" "$W0" "$W1" openings > "$NW/opening-speed.json"`.
The opening run uses two warmup passes and four measured passes.

Use the same command for mistakes.py with an additional final
argument `longer` to analyze the three-second games. To split by
color, place `0` or `1` before `longer`. The reports in
longer/mistakes.json use the same selection process and budgets.
