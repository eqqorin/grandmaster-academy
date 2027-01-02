# Reproduce the four-unit trial

Use Linux, the [firstpass toolchain](../firstpass/tests.json), Python with
python-chess and NumPy 2.3.5. The repository checkout must include
git objects ae92aa24d73374dced33481aa0fcbbeacb2c0ca3,
92412f5862a96fa187380917cc1b98ac3d91fd33,
6d6f4cad6ac0856b12c06931c1078da8a339661f and
ce4ad518b31d655e5179b7bc55e16f93160ecd29. The last two are on the
separate initiative branch. Use only offline binaries. No website or
database access is required.

## Recheck the experiment without playing games

Start at the project root with `REF` pointing to the pinned native
Stockfish 19 from [the manifest](lock.json). The two Python
match validators and the independent chess.js replays read the
recorded evidence. No new games or training rows are needed.

```bash
set -euCo pipefail
export CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0 CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 PYTHONDONTWRITEBYTECODE=1
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
D=engine-core/experiments/pressure
mkdir -p engine-core/data
W=$(mktemp -d engine-core/data/pressure-run.XXXXXX)
python3 "$D/run.py" --check "$REF"
python3 "$D/openings.py" "$W/prior" "$D" | cmp - "$D/book-check.json"
python3 "$D/replay.py" replay | cmp - "$D/replay.json"
python3 "$D/replay.py" tactics | cmp - "$D/tactics.json"
python3 "$D/defend.py" --audit | cmp - "$D/defend.json"
python3 "$D/recount.py" "$REF" | cmp - "$D/all-external.json"
python3 "$D/delay.py" "$D" --audit | cmp - "$D/delay.json"
python3 "$D/splits.py" --audit | cmp - "$D/differences.json"
python3 "$D/fixed.py" --audit | cmp - "$D/checkpoints.json"
python3 "$D/bank.py" | cmp - "$D/bank.json"
python3 "$D/probes.py" --audit | cmp - "$D/positions.json"
python3 "$D/deeper.py" --audit | cmp - "$D/horizon.json"
```

## Train and rebuild

Use the exact previously labeled [quiet decisions](../quietpairs/REPRODUCE.md)
and [pawn positions](../pawnnet/README.md) in their local
`engine-core/data` subdirectories. All thirteen files must match
[the corpus](corpus.json). They are excluded from the repository and
from the browser. The training signal extractor deliberately bypasses
the old scoring function and may produce a dead-code warning. The
tested search implementation is built separately with warnings denied.

```bash
bash "$D/prepare.sh" "$W"
python3 "$D/fit.py" "$W" > "$W/fit.json"
cmp "$D/fit.json" "$W/fit.json"
for name in compact packed
do
  python3 "$D/inject.py" "$W" "$name"
  bash "$D/build.sh" "$W/$name"
done
mkdir "$W/control"
git archive ae92aa24d73374dced33481aa0fcbbeacb2c0ca3 -- engine-core/{build.rs,kpk_gen.rs,kppk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests,examples} | tar xf - --strip-components=1 -C "$W/control"
bash "$D/build.sh" "$W/control"
python3 "$D/verify.py" "$W" | cmp - "$D/inference.json"
python3 "$D/fuse.py" "$W"
bash "$D/build.sh" "$W/fused"
python3 "$D/fused_verify.py" "$W" | cmp - "$D/fused.json"
C="$W/compact/target/release/uci"
P="$W/control/target/release/uci"
for name in compact fused
do
  p="$W/$name"
  (cd "$p" && cargo test --locked --quiet && cargo clippy --locked --all-targets -- -D warnings)
  node engine-core/scripts/browser_parity.mjs "$C" "$p/wasmcheck/wasm" 10000
done
K="$W/side/engine-core/experiments/kingnet"
mkdir -p "$W/side/assets"
cp assets/problems.json "$W/side/assets"
for name in parent compact
do
  b="$C"
  if [ "$name" = parent ]; then b="$P"; fi
  python3 "$K/tactics.py" "$b" "$name" 10000 | cmp - "$D/$name-bank.json"
  python3 "$K/tactics.py" "$b" "$name" 60000 | cmp - "$D/$name-deep.json"
done
python3 "$K/regression.py" "$C" | cmp - "$D/regression.json"
python3 "$K/regression.py" "$P" | cmp - "$D/parent-regression.json"
```

For new CPU timings use the original 32 opening positions from the
retired rookhold book and the same 48 tactical positions. The raw CPU
readings are machine-dependent. Keep the timed CPU idle and run each
profiler once, sequentially. Use isolated.json as the timing comparison.
The two profilers use different runs and different numbers of rounds.

```bash
taskset -c 3 node "$D/perf.mjs" "$W/control/wasmcheck/wasm" "$W/packed/wasmcheck/wasm" "$W/compact/wasmcheck/wasm" > "$W/perf.json"
taskset -c 3 node "$D/speed.mjs" "$W/control/wasmcheck/wasm" "$W/compact/wasmcheck/wasm" "$W/fused/wasmcheck/wasm" > "$W/isolated.json"
```

## Independent rerun

Postgame searches use the archived histories. A new wall-clock run
can vary. Use an idle CPU 6 after checking for active experiments.
Keep these repeats separate from the historical totals. An unsearched
turn leaves a report on disk and the audit exits with status 2.

```bash
python3 "$D/defend.py" "$REF" | cmp - "$D/defend.json"
python3 "$D/fixed.py" "$D" "$P" "$C" "$REF" | cmp - "$D/fixed.json"
python3 "$D/delay.py" "$D" "$C" "$REF" | cmp - "$D/delay.json"
python3 "$D/probes.py" "$P" "$C" "$REF" | cmp - "$D/probes.json"
python3 "$D/deeper.py" "$D" "$P" "$C" "$REF" | cmp - "$D/deeper.json"
python3 "$D/splits.py" "$REF" | cmp - "$D/splits.json"
python3 "$D/openings.py" "$W/prior" "$W/generated" "$REF"
cmp "$W/generated/development.pgn" "$D/development.pgn"
python3 "$D/run.py" --play "$W/games" "$REF" "$C" "$P"
python3 "$D/run.py" --audit "$W/games" "$REF" "$W/results"
```
