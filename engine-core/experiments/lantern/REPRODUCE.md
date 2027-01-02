# Reproduce the quiescence and capture tests

Use Bash from the repository root, the versions, cached dependencies
and Git history in [the earlier instructions](../invasion/REPRODUCE.md)
and the offline Stockfish 19 executable matching [the lock](lock.json).
Set `REF` to the path of that executable. Enable Python assertions.

## Audit the existing games and searches

This section never starts a match. It replays the games, verifies
the hashes, checks the synthetic puzzles independently and reconstructs
the summaries. The proof search and archive replay may take minutes.

```bash
set -euCo pipefail
export CARGO_NET_OFFLINE=true CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0 CARGO_BUILD_JOBS=2
export PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 OMP_NUM_THREADS=1
unset RUSTFLAGS CARGO_TARGET_DIR GMA_NNUE_FILE GMA_RESIDUAL_FILE
P=engine-core/experiments/invasion
R=engine-core/experiments/lantern
mkdir -p engine-core/data
W=$(mktemp -d engine-core/data/lantern-test.XXXXXX)
python3 "$R/matchup.py" --check "$REF"
python3 "$R/matchup.py" --audit "$R" "$REF" "$W/verification"
for f in matches paired verified series cumulative
do
  cmp "$R/$f.json" "$W/verification/$f.json"
done
python3 "$R/replay.py" replay | cmp - "$R/replay.json"
python3 "$R/replay.py" turns | cmp - "$R/turns.json"
python3 "$R/differences.py" --audit | cmp - "$R/divergence.json"
python3 "$R/recount.py" "$REF" | cmp - "$R/all-external.json"
python3 "$R/chances.py" --audit | cmp - "$R/peaks.json"
python3 "$R/spot.py" --audit | cmp - "$R/casework.json"
python3 "$R/depth.py" --audit | cmp - "$R/comparison.json"
python3 "$R/generate.py" "$W/grid"
cmp "$W/grid/out/progress.log" "$R/progress.log"
cmp "$W/grid/out/keys.txt" <(gzip -dc "$R/keys.txt.gz")
python3 "$R/proof.py" "$W/grid/out/keys.txt" | cmp - <(gzip -dc "$R/verified-keys.json.gz")
python3 "$R/solve.py" --audit | cmp - "$R/ledger.json"
```

## Rebuild and check the search results

Each build starts from the same frozen tree. The quiescence
change and capture history are separate. Compare SHA-256 values
with [lock.json](lock.json) and [build.json](build.json). The
capture experiment imports the archived control measurements from
[rim](../rim/observations.json) for its five historical cases.

```bash
for name in base horizon captures
do
  dir="$W/$name"
  bash "$P/prepare.sh" "$dir"
  if [[ "$name" == horizon ]]; then
    python3 "$P/horizon.py" "$dir"
  elif [[ "$name" == captures ]]; then
    python3 "$R/inject.py" "$dir"
    rustfmt --edition 2021 "$dir/src/search.rs"
  fi
  (cd "$dir" && cargo test --locked --quiet && cargo clippy --locked --all-targets -- -D warnings)
  bash "$P/../pressure/build.sh" "$dir"
done
C="$W/base/target/release/uci"
H="$W/horizon/target/release/uci"
T="$W/captures/target/release/uci"
node engine-core/scripts/browser_parity.mjs "$T" "$W/captures/wasmcheck/wasm" 10000 | cmp - "$R/parity.txt"
mkdir -p "$W/side/assets"
cp assets/problems.json "$W/side/assets"
git archive ce4ad518b31d655e5179b7bc55e16f93160ecd29 -- engine-core/{experiments/kingnet,scripts} | tar xf - -C "$W/side"
for n in 10000 60000
do
  python3 "$W/side/engine-core/experiments/kingnet/tactics.py" "$T" captures "$n" | cmp - "$R/tactics-$n.json"
done
python3 "$R/spot.py" "$REF" "$T" | cmp - "$R/observations.json"
python3 "$R/depth.py" "$C" "$T" | cmp - "$R/depths.json"
python3 "$R/differences.py" "$REF" | cmp - "$R/deltas.json"
python3 "$R/chances.py" "$R" "$REF" "$C" "$T" | cmp - "$R/chances.json"
python3 "$R/solve.py" "$C" "$R/keys.txt.gz" | cmp - <(gzip -dc "$R/control.json.gz")
python3 "$R/solve.py" "$T" "$R/keys.txt.gz" | cmp - <(gzip -dc "$R/trial.json.gz")
node "$R/parity.mjs" "$W/base/wasmcheck/wasm" control | cmp - "$R/control-wasm.json"
node "$R/parity.mjs" "$W/captures/wasmcheck/wasm" trial | cmp - "$R/trial-wasm.json"
```

## Separate match replication

Only run with no matching active experiment. The first stage plays
one game at a time on CPU 6 and requires that CPU to be available.
The second stage uses two jobs. Timed games will vary. Keep new
logs separately, including all failures. The audit reports zero
depth or node failures with exit code 2 after saving the results.

```bash
python3 "$R/matchup.py" --play "$W/new-games" "$REF" "$H" "$C"
python3 "$R/matchup.py" --audit "$W/new-games" "$REF" "$W/new-results"
```
