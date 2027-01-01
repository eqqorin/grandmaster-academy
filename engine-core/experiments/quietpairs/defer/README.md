# Unique first candidate

**Rejected by the throughput screen.** The ordering test first failed
on the eager control. After the change 75 Rust tests passed, including
both perft suites. Clippy passed with warnings denied. Both native
builds matched the trial WASM build on 1,279 positions at 10,000 nodes.
The comparison covered move, depth, node count, score and principal
variation, plus browser perft at depth four.

We reused the rook study's 24 positions and alternated first engine
across four repeats. All 192 searches agreed at 100,000 nodes. The
two builds visited 9,600,000 nodes each. The trial reduced total CPU
time by 2.31% and elapsed time by 1.91%. Median paired CPU reduction
was 0.30%. It was faster on 14 of 24 positions. The [plan](PLAN.md)
required at least 15 and at least 2% savings in both totals. Keep
the original build. This test adds no games or new puzzles.

## Reproduction

Use the same firstpass scratch build and environment as in
engine-core/experiments/quietpairs/REPRODUCE.md. From the project
root, copy the four source files to engine-core/data/quietpairs/defer
in a fresh workspace. Use CPU 6 on an otherwise idle machine. Timing
results will vary. Keep reruns separate from the saved evidence.

```bash
set -euo pipefail
set -C
D=engine-core/data/quietpairs/defer
P=engine-core/data/firstpass/trial/target/release/uci
python3 "$D/build.py" setup
args=(--locked --manifest-path "$D/trial/Cargo.toml")
if cargo test "${args[@]}" --lib defer_tests > "$D/red.log" 2>&1; then exit 1; fi
python3 "$D/build.py" apply
{
  cargo clippy "${args[@]}" --all-targets -- -D warnings
  cargo test "${args[@]}" -- --test-threads=2
  RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin uci
  bash engine-core/experiments/rookrace/parity.sh "$D" trial
} > "$D/build.log" 2>&1
taskset -c 6 python3 "$D/speed.py" "$P" "$D" > "$D/speed.json"
python3 "$D/speed.py" --audit > "$D/summary.json"
node engine-core/scripts/browser_parity.mjs "$P" "$D/trial/wasmcheck/wasm" 10000 > "$D/cross.txt"
cmp "$D/cross.txt" "$D/trial/parity.txt"
```
