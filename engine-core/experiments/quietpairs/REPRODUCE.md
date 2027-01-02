# Reproduce the quiet pair study

Work from the repository root with a fresh directory under
`engine-core/data`. Keep the generated files outside the web bundle.
This uses the [firstpass private build](../firstpass/README.md), its
native opponent and opening book, Python with python-chess 1.11.2,
NumPy 2.3.5, SciPy 1.17.0 and the [recorded toolchain](build.json).
The native builds target the local CPU. Toolchain, path, CPU or
floating point changes may alter binary identities. An identity failure
requires a separate study. Keep the original evidence intact.

## Generate and score the internal positions

```bash
set -euo pipefail
set -C
export PYTHONDONTWRITEBYTECODE=1 CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0
export CARGO_BUILD_JOBS=2 CARGO_NET_OFFLINE=true
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
E=engine-core/experiments/quietpairs
P=engine-core/data/firstpass/trial
W=engine-core/data/quietpairs
: "${REF:?path to verified native Stockfish 19}"
mkdir "$W"
python3 "$E/controls.py"
python3 "$E/examples.py" "$W" > "$W/sampling.json"
cmp "$W/sampling.json" "$E/sampling.json"
python3 "$E/teacher.py" "$W" "$REF" > "$W/scored.json"
python3 "$E/teacher.py" "$W" --keep > "$W/labels.json"
cmp "$W/labels.json" "$E/labels.json"
python3 "$E/overlap.py" "$W" | cmp - "$E/overlap.json"
```

Each label uses a new game identity. Work is split into six immutable
strides. An interrupted teacher can resume from complete shard records
with its stdout sent to a fresh path. Run the filter only after all six
shards are complete. Never run this alongside timing tests.

## Exercise both cache states and fit once

The first control had no position exposing the change. Reproduce that
mistake before restoring the single pawn control. Both failures refer
to a deliberately changed isolated-pawn coefficient.

```bash
python3 "$E/design.py" --copy "$P" "$W"
args=(--locked --manifest-path "$W/trial/Cargo.toml")
test_cache() { cargo test "${args[@]}" --lib eval::pair_tests; }
python3 - "$W/trial/src/eval.rs" <<'PY'
import sys,pathlib
p=pathlib.Path(sys.argv[1])
s=p.read_text()
row='            "4k3/8/8/4P3/8/8/8/4K3 w - - 0 1",\n'
assert s.count(row)==1
p.with_suffix('.all').write_text(s)
p.write_text(s.replace(row,''))
PY
if test_cache > "$W/fixture-failed.log" 2>&1; then exit 1; fi
mv "$W/trial/src/eval.all" "$W/trial/src/eval.rs"
if test_cache > "$W/red.log" 2>&1; then exit 1; fi
python3 "$E/design.py" --fix "$P" "$W"
test_cache > "$W/green.log" 2>&1
python3 "$E/design.py" --seed "$P" "$W"
RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin coefficients
cp -n "$W/trial/target/release/coefficients" "$W/ordinary"
python3 "$E/fit.py" "$W" > "$W/selection.json"
cmp "$W/selection.json" "$E/selection.json"
cmp "$W/weights.rs" "$E/weights.rs"
python3 "$E/design.py" --trial "$P" "$W"
if cargo test "${args[@]}" -- --test-threads=2 > "$W/global.log" 2>&1; then exit 1; fi
python3 "$E/region.py" "$W"
{
  cargo clippy "${args[@]}" --all-targets -- -D warnings
  cargo test "${args[@]}" -- --test-threads=2
  RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin uci --bin coefficients
  bash "$E/../rookrace/parity.sh" "$W" trial
} > "$W/build.log" 2>&1
python3 "$E/tests.py" "$W" | cmp - "$E/build.json"
python3 "$E/fit.py" "$W" "$W/trial/target/release/coefficients" | cmp - "$E/comparison.json"
```

The initial unbounded application of the fitted parameters failed
the existing pawn-ending test. The repair restores the original
search weights for material outside the training range, with a test
that crosses that boundary while retaining the same pawn key.

## Evaluate and verify the fixed evidence

The extra stability check takes up to three test pairs per opening
group by SHA-256 of `long ` followed by the original zero-based row ID.
Retain both choices even if the new evaluation is extreme or tactical.
Request 150,000 nodes per child with a fresh hash. A mate uses the
[existing convention](../threats/deepen.py) of 5,000 cp less distance.
Neither these labels nor the replay of earlier decisions select weights.
An exploratory comparison also evaluates each child at 24,000 nodes
with both Crownforge builds. It reuses these deep labels. A wrong
preference costs the absolute score gap, a tie half the gap.

```bash
python3 "$E/stability.py" "$W" "$REF" | cmp - "$E/deep.json"
python3 "$E/stability.py" "$W" --audit | cmp - "$E/stability.json"
python3 "$E/diagnostic.py" "$W/trial/target/release/uci" "$REF" | cmp - "$E/diagnostic.json"
python3 "$E/diagnostic.py" --audit | cmp - "$E/gaps.json"
python3 "$E/order.py" "$W" "$P/target/release/uci" "$W/trial/target/release/uci" | cmp - "$E/searched.json"
python3 "$E/order.py" "$W" --audit | cmp - "$E/ordering.json"
python3 "$E/../firstpass/instrument.py" "$W"
python3 "$E/run.py" --check "$REF"
rc=0
python3 "$E/run.py" --audit "$E" "$REF" "$W/replay" || rc=$?
test "$rc" -eq 0 || test "$rc" -eq 2
for f in "$W/replay/"*; do cmp "$f" "$E/$(basename "$f")"; done
python3 "$E/replay.py" replay | cmp - "$E/replay.json"
python3 "$E/replay.py" tactics | cmp - "$E/tactics.json"
python3 "$E/stages.py" "$E" | cmp - "$E/stages.json"
python3 "$E/delay.py" "$E" --audit | cmp - "$E/delay.json"
python3 "$E/recount.py" "$REF" | cmp - "$E/all-external.json"
```

The [schedule](MATCH.md) used the following command once, after
freezing and before auditing. The driver creates its output directory
exclusively. Replaying the stored logs does not launch games. A fresh
timed run would have different timings and cannot replace this one.

```bash
python3 "$E/run.py" --play "$W/games" "$REF" "$W/trial/target/release/uci" "$P/target/release/uci"
```

Exit status 2 from the match audit preserves a failed reliability gate.
Any other nonzero exit signals an invalid audit. The second game replay
uses the site's chess library with the internal node limit changed to
24,000 and the study's own opening ranges. The archived replay source
is checked by digest before it runs.
