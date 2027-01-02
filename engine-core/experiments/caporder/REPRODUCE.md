# Reproduce the capture-history game test

Use Bash from the repository root with the versions, historical
Git objects, offline reference binary and environment described
in the [preceding instructions](../lantern/REPRODUCE.md).
Keep Python assertions on. The complete replay and fresh opening
check can take several minutes.

## Verify saved records

```bash
set -euCo pipefail
export CARGO_NET_OFFLINE=true CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0 CARGO_BUILD_JOBS=2
export PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 OMP_NUM_THREADS=1
unset RUSTFLAGS CARGO_TARGET_DIR GMA_NNUE_FILE GMA_RESIDUAL_FILE
P=engine-core/experiments/invasion
L=engine-core/experiments/lantern
R=engine-core/experiments/caporder
mkdir -p engine-core/data
W=$(mktemp -d engine-core/data/caporder-test.XXXXXX)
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
python3 "$R/line.py" --audit | cmp - "$R/bishop.json"
python3 "$R/recheck.py" --audit | cmp - "$R/seven.json"
python3 "$R/compare.py" --audit | cmp - "$R/transfer.json"
python3 "$R/diagnose.py" --audit | cmp - "$R/decisions.json"
python3 "$R/openings.py" "$W/previous" "$R" | cmp - "$R/book-check.json"
```

## Rebuild isolated engines and recheck probes

The capture binary is unchanged from [the previous build](../lantern/build.json).
The isolated principal variation experiment is a sibling of the
capture build. They are never combined. Compare the reported hashes
with [the game lock](lock.json) and [trial checks](build.json).

```bash
for name in base captures interior
do
  dir="$W/$name"
  bash "$P/prepare.sh" "$dir"
  if [[ "$name" == captures ]]; then
    python3 "$L/inject.py" "$dir"
  elif [[ "$name" == interior ]]; then
    python3 "$R/interior.py" "$dir"
  fi
  if [[ "$name" != base ]]; then
    rustfmt --edition 2021 "$dir/src/search.rs"
  fi
  (cd "$dir" && cargo test --locked --quiet && cargo clippy --locked --all-targets -- -D warnings)
  bash "$P/../pressure/build.sh" "$dir"
done
C="$W/base/target/release/uci"
T="$W/captures/target/release/uci"
I="$W/interior/target/release/uci"
node engine-core/scripts/browser_parity.mjs "$I" "$W/interior/wasmcheck/wasm" 10000 | cmp - "$R/parity.txt"
mkdir -p "$W/side/assets"
cp assets/problems.json "$W/side/assets"
git archive ce4ad518b31d655e5179b7bc55e16f93160ecd29 -- engine-core/{experiments/kingnet,scripts} | tar xf - -C "$W/side"
for n in 10000 60000
do
  python3 "$W/side/engine-core/experiments/kingnet/tactics.py" "$I" interior "$n" | cmp - "$R/tactics-$n.json"
done
python3 "$R/line.py" "$REF" "$C" "$T" "$I" | cmp - "$R/bishop.json"
python3 "$R/recheck.py" "$REF" "$C" "$T" "$I" | cmp - "$R/large.json"
python3 "$R/compare.py" "$REF" "$C" "$T" "$I" | cmp - "$R/runs.json"
python3 "$R/diagnose.py" "$REF" "$C" "$T" "$I" | cmp - "$R/observations.json"
python3 "$R/differences.py" "$REF" | cmp - "$R/deltas.json"
python3 "$R/openings.py" "$W/previous" "$W/fresh" "$REF"
for f in book.json development.pgn
do
  cmp "$W/fresh/$f" "$R/$f"
done
```

## New match replication

Only run if this exact study is inactive. The recorded match uses
the earlier invasion book. The fresh book in this folder is for
subsequent work. The launch script pins both external engines to
CPU 6 and then runs the internal games two at a time. Keep all
time-dependent outcomes in a separate folder. The audit stops
with code 2 after saving results if any turn had zero depth or nodes.

```bash
python3 "$R/matchup.py" --play "$W/new-games" "$REF" "$T" "$C"
python3 "$R/matchup.py" --audit "$W/new-games" "$REF" "$W/new-results"
```
