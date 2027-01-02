# Reproduce the mate-search match

Use the Linux environment and history described in
[the previous experiment](../invasion/REPRODUCE.md). Set `REF`
to the pinned offline Stockfish 19 binary. Run from the project root.

## Check the recorded games and tactical searches

```bash
set -euCo pipefail
export CARGO_NET_OFFLINE=true CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0 CARGO_BUILD_JOBS=2
export PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 OMP_NUM_THREADS=1
unset RUSTFLAGS CARGO_TARGET_DIR GMA_NNUE_FILE GMA_RESIDUAL_FILE
P=engine-core/experiments/invasion
R=engine-core/experiments/rim
mkdir -p engine-core/data
W=$(mktemp -d engine-core/data/rim-test.XXXXXX)
python3 "$R/matchup.py" --check "$REF"
python3 "$R/matchup.py" --audit "$R" "$REF" "$W/verification"
for f in matches paired verified series cumulative
do
  cmp "$R/$f.json" "$W/verification/$f.json"
done
python3 "$R/replay.py" replay | cmp - "$R/replay.json"
python3 "$R/turns.py" | cmp - "$R/turns.json"
python3 "$R/differences.py" --audit | cmp - "$R/divergence.json"
python3 "$R/isolate.py" --audit | cmp - "$R/sensitivity.json"
python3 "$R/recount.py" "$REF" | cmp - "$R/all-external.json"
python3 "$R/budget.py" --audit | cmp - "$R/scouting.json"
```

## Rebuild the binaries

The mate-search build used the two patches in order. The separate
scout test starts from a clean control. All four builds use the
same network. The build script prints hashes. Check the base and guard hashes against [the match lock](lock.json),
the quiescence build against [its earlier checks](../invasion/checks.json)
and the scout hash against [the observations](observations.json).

```bash
for name in base horizon guard scout
do
  dir="$W/$name"
  bash "$P/prepare.sh" "$dir"
  if [[ "$name" == horizon ]]; then
    python3 "$P/horizon.py" "$dir"
  elif [[ "$name" == guard ]]; then
    python3 "$P/horizon.py" "$dir"
    python3 "$P/guard.py" "$dir"
  elif [[ "$name" == scout ]]; then
    python3 "$R/scout.py" "$dir"
    rustfmt --edition 2021 "$dir/src/search.rs"
  fi
  (cd "$dir" && cargo test --locked --quiet && cargo clippy --locked --all-targets -- -D warnings)
  bash "$P/../pressure/build.sh" "$dir"
done
C="$W/base/target/release/uci"
G="$W/guard/target/release/uci"
S="$W/scout/target/release/uci"
node engine-core/scripts/browser_parity.mjs "$S" "$W/scout/wasmcheck/wasm" 10000
mkdir -p "$W/side/assets"
cp assets/problems.json "$W/side/assets"
git archive ce4ad518b31d655e5179b7bc55e16f93160ecd29 -- engine-core/{experiments/kingnet,scripts} | tar xf - -C "$W/side"
for n in 10000 60000
do
  python3 "$W/side/engine-core/experiments/kingnet/tactics.py" "$S" scout "$n" | cmp - "$R/tactics-$n.json"
done
python3 "$R/budget.py" "$REF" "$C" "$S" | cmp - "$R/observations.json"
python3 "$R/differences.py" "$REF" | cmp - "$R/deltas.json"
python3 "$R/isolate.py" "$REF" "$C" "$W/horizon/target/release/uci" "$G" | cmp - "$R/parts.json"
```

## Independent replication

Only run this part for a separate replication with no active
duplicate. The games are time dependent. Keep every result in a new
directory. Never append to or replace the archived matches.

```bash
python3 "$R/matchup.py" --play "$W/new-games" "$REF" "$G" "$C"
python3 "$R/matchup.py" --audit "$W/new-games" "$REF" "$W/new-results"
```

The launch script schedules one external game at a time on CPU 6,
followed by two concurrent internal games. A zero-node or
zero-depth search fails the reliability check after writing the
results. All elapsed times stay in the log. The former branch
archive is read only.
