# Rebuild the quiet-attack study

Work at the repository root in Linux. Use Bash, rustc 1.101.0,
wasm32-unknown-unknown, wasm-bindgen 0.2.100, node 24.24.0, Python
3.12.16 with chess 1.11.2 and the dependencies already cached in
Cargo. Set `REF` to the local Stockfish 19 in [lock.json](lock.json).
Use the exact binaries for verification. The historical source uses
git objects from both the strength and initiative branches. Fetch the
history containing [the integration](https://github.com/eqqorin/grandmaster-academy/commit/83c0f8a55b7d00d2f31e28d7994469015bf91381)
and [the other studies](https://github.com/eqqorin/grandmaster-academy/commit/aee91f2e1e1fef6c4ef6e75ff7c5f8a4ebd548e9).
Keep Python assertions enabled.

## Verify existing evidence

The first section checks existing files without starting any new
matches. It includes independent game replays and independent proof
of every retained synthetic solution. The mate scan and archive
recount can take several minutes.

```bash
set -euCo pipefail
export CARGO_NET_OFFLINE=true CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0 CARGO_BUILD_JOBS=2
export PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 OMP_NUM_THREADS=1
unset RUSTFLAGS CARGO_TARGET_DIR GMA_NNUE_FILE GMA_RESIDUAL_FILE
D=engine-core/experiments/invasion
mkdir -p engine-core/data
W=$(mktemp -d engine-core/data/invasion-test.XXXXXX)
python3 "$D/run.py" --check "$REF"
python3 "$D/run.py" --audit "$D" "$REF" "$W/verification"
for f in matches paired verified series cumulative
do
  cmp "$D/$f.json" "$W/verification/$f.json"
done
python3 "$D/delay.py" "$D" --audit | cmp - "$D/delay.json"
python3 "$D/replay.py" replay | cmp - "$D/replay.json"
python3 "$D/replay.py" tactics | cmp - "$D/tactics.json"
python3 "$D/recount.py" "$REF" | cmp - "$D/all-external.json"
python3 "$D/splits.py" --audit | cmp - "$D/differences.json"
python3 "$D/loss.py" --audit | cmp - "$D/loss.json"
python3 "$D/confirm.py" --audit | cmp - "$D/confirmed.json"
python3 "$D/bank.py" | cmp - "$D/bank.json"
python3 "$D/retry.py" --audit | cmp - "$D/choices.json"
python3 "$D/options.py" --audit | cmp - "$D/effects.json"
python3 "$D/validate.py" "$D/keys.txt" | cmp - "$D/validated.json"
python3 "$D/holdout.py" --audit | cmp - "$D/reserve.json"
python3 "$D/queen.py" --labels | cmp - "$D/queen.json"
python3 "$D/solutions.py" --audit | cmp - "$D/mates.json"
python3 "$D/boundary.py" --audit | cmp - "$D/immediate.json"
python3 "$D/queen.py" --audit | cmp - "$D/guard.json"
python3 "$D/transfer.py" --audit | cmp - "$D/transfer.json"
python3 "$D/count.py" | cmp - "$D/count.json"
python3 "$D/openings.py" "$W/cache" "$D" | cmp - "$D/book-check.json"
```

## Regenerate positions

The first two blocks place a defending rook. The third uses a
queen. Index arithmetic and Rust generation use a 64-bit host.
The first two blocks share an index permutation with distinct
ranges. The other block has different material.

```bash
bash "$D/grid.sh" "$W/grid"
cmp "$W/grid/keys.txt" "$D/keys.txt"
cmp "$W/grid/progress.log" "$D/progress.log"
python3 "$D/holdout.py" "$W/second"
cmp "$W/second/out/keys.txt" "$D/reserve.txt"
cmp "$W/second/out/progress.log" "$D/reserve.log"
python3 "$D/queen.py" --generate "$W/switch"
cmp "$W/switch/out/keys.txt" "$D/queen.txt"
cmp "$W/switch/out/progress.log" "$D/queen.log"
python3 "$D/openings.py" "$W/cache" "$W/book" "$REF"
cmp "$W/book/book.json" "$D/book.json"
cmp "$W/book/development.pgn" "$D/development.pgn"
```

## Rebuild the four historical binaries

The control and variants use the merged tree frozen in the match
manifest. Reproduce them before applying any module-order cleanup.
The published experiment scripts modify only the isolated copies.

```bash
for name in base trial horizon guard
do
  p="$W/$name"
  bash "$D/prepare.sh" "$p"
  case "$name" in
    trial) python3 "$D/inject.py" "$p" ;;
    horizon|guard) python3 "$D/horizon.py" "$p" ;;
  esac
  if [[ "$name" == guard ]]; then python3 "$D/guard.py" "$p"; fi
  if [[ "$name" != base ]]; then
    case "$name" in
      trial) log=tests ;;
      horizon) log=hTests ;;
      guard) log=gTests ;;
    esac
    (cd "$p" && cargo test --locked --quiet && cargo clippy --locked --all-targets -- -D warnings) > "$W/$log.log" 2>&1
  fi
  bash "$D/../pressure/build.sh" "$p"
  if [[ "$name" != base ]]; then
    node engine-core/scripts/browser_parity.mjs "$p/target/release/uci" "$p/wasmcheck/wasm" 10000
  fi
done
python3 "$D/count.py" "$W" | cmp - "$D/checks.json"
I="$W/base/target/release/uci"
V="$W/trial/target/release/uci"
H="$W/horizon/target/release/uci"
G="$W/guard/target/release/uci"
mkdir -p "$W/side/assets"
cp assets/problems.json "$W/side/assets"
git archive ce4ad518b31d655e5179b7bc55e16f93160ecd29 -- engine-core/{experiments/kingnet,scripts} | tar xf - -C "$W/side"
K="$W/side/engine-core/experiments/kingnet/tactics.py"
for tag in parent trial edge guard
do
  case "$tag" in
    parent) bin="$I" ;;
    trial) bin="$V" ;;
    edge) bin="$H" ;;
    guard) bin="$G" ;;
  esac
  python3 "$K" "$bin" "$tag" 10000 | cmp - "$D/$tag-bank.json"
  if [[ "$tag" == parent || "$tag" == trial ]]; then
    python3 "$K" "$bin" "$tag" 60000 | cmp - "$D/$tag-deep.json"
  fi
done
python3 "$D/solutions.py" "$I" "$V" | cmp - "$D/solutions.json"
python3 "$D/boundary.py" "$I" "$H" | cmp - "$D/boundary.json"
python3 "$D/queen.py" "$I" "$H" "$G" | cmp - "$D/searches.json"
python3 "$D/transfer.py" "$I" "$H" "$G" | cmp - "$D/endings.json"
python3 "$D/retry.py" "$I" "$V" | cmp - "$D/replies.json"
python3 "$D/options.py" "$REF" | cmp - "$D/extra.json"
python3 "$D/splits.py" "$REF" | cmp - "$D/splits.json"
python3 "$D/loss.py" "$REF" "$I" "$V" "$G" | cmp - "$D/early.json"
python3 "$D/confirm.py" "$REF" "$I" | cmp - "$D/confirmation.json"
taskset -c 2 node "$D/time.mjs" "$W"/{base,trial,horizon}/wasmcheck/wasm > "$W/time.json"
taskset -c 2 node "$D/time.mjs" --guard "$W"/{base,horizon,guard}/wasmcheck/wasm > "$W/overhead.json"
```

To verify the formatting change independently, build the integrated
control again after copying the current module order into the frozen
source. Both outputs should be byte-identical with this toolchain.

```bash
bash "$D/prepare.sh" "$W/format"
cp engine-core/src/lib.rs "$W/format/src/lib.rs"
(cd "$W/format" && cargo fmt -- --check && cargo test --locked --quiet && cargo clippy --locked --all-targets -- -D warnings)
bash "$D/../pressure/build.sh" "$W/format"
cmp "$I" "$W/format/target/release/uci"
cmp "$W"/{base,format}/wasmcheck/wasm/gma_engine_bg.wasm
node engine-core/scripts/browser_parity.mjs "$W/format/target/release/uci" "$W/format/wasmcheck/wasm" 10000
```

Timings vary by machine. Each CPU measurement uses one warm-up
pass and three measured passes, rotating build order. It reports
the median across positions of the ratio of summed CPU microseconds
per search or per reported node. Each ratio uses the control as
denominator. Timing includes work outside the recursive node counter.

## Optional independent rerun

Only run this section for a new experiment with no active run of the
same schedule. Use CPU 6 for the single external game in progress.
Do not run other work on that CPU. Timing variation means this will
produce different games. Keep the results separate from this archive.

```bash
python3 "$D/run.py" --play "$W/new-games" "$REF" "$V" "$I"
python3 "$D/run.py" --audit "$W/new-games" "$REF" "$W/new-results"
python3 "$D/delay.py" "$W/new-games" "$V" "$REF" > "$W/new-delay.json"
```

A failed search returns status 2 after the evidence is written.
Keep that game in the result and inspect the recorded move.
