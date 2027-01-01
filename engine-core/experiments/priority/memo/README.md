# Static score cache

**Rejected.** Both builds agreed on all 192 fixed-node requests.
The cached version consumed 2.32% more process CPU time and 5.13%
more elapsed time in total. It was faster by CPU time on 12 of
24 positions. The median per-position CPU change was a 0.59%
reduction. The [planned threshold](PLAN.md) required 15 of 24 and
at least 2% savings on both totals.

The [raw record](speed.json) includes the SHA-256 of the plan,
firstpass and trial binaries, return values, timing order and 77
passing tests. The missing reuse assertion failed before the change.
Clippy with warnings denied passed after it. The cached WASM build
matched both native builds at 10,000 nodes across 1,279 positions
plus perft at depth four. [Timing](summary.json) covered 9.6 million
nodes per build. This adds no new games or puzzles.

## Reproduction

Use the environment from [the ordering study](../REPRODUCE.md) in
a fresh workspace. Copy PLAN.md, build.py, cases.rs, memo.rs and
speed.py into engine-core/data/priority/memo. Leave the original
firstpass build intact. Run the timings in isolation. Wall times
and CPU measurements can vary by host.

```bash
set -euo pipefail
set -C
D=engine-core/data/priority/memo
P=engine-core/data/firstpass/trial/target/release/uci
python3 "$D/build.py" setup
args=(--locked --manifest-path "$D/trial/Cargo.toml")
if cargo test "${args[@]}" --lib memo_tests > "$D/red.log" 2>&1; then exit 1; fi
python3 "$D/build.py" apply
{
  cargo clippy "${args[@]}" --all-targets -- -D warnings &&
  cargo test "${args[@]}" -- --test-threads=2 &&
  RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin uci &&
  bash engine-core/experiments/rookrace/parity.sh "$D" trial
} > "$D/build.log" 2>&1
taskset -c 6 python3 "$D/speed.py" "$P" "$D" > "$D/speed.json"
python3 "$D/speed.py" --audit > "$D/summary.json"
node engine-core/scripts/browser_parity.mjs "$P" "$D/trial/wasmcheck/wasm" 10000 > "$D/cross.txt"
cmp "$D/cross.txt" "$D/trial/parity.txt"
```
