# Root search reductions on two missed opening moves

This diagnostic used the exact [firstpass build](../tests.json) as its
starting point. It recorded every root move in fixed-node searches and
compared normal reductions, a one-ply cap and disabled reductions at
the root. Interior search settings were identical. The two original
[confirmation boards](../deep.json) were selected because Crownforge
missed the reference move. They are ineligible as independent tests.

| Round | Reference | Baseline | Cap one | Cap zero |
| --- | --- | --- | --- | --- |
| 14 | 9...h5 | Nbd7 at depth 13 | Bg4 at depth 12 | Bg4 at depth 12 |
| 18 | 10.Qa4 | Qb3 at depth 13 | Qb3 at depth 13 | Qb3 at depth 12 |

Both baseline results reproduced the original moves, scores, node
counts, depths and recorded lines. No cap recovered either reference
choice in 2,400,000 nodes. This pilot supplies no case for changing
the default. No timed games or new puzzle counts.

In round 14 the baseline saw h5 as the 12th legal option at depth 13.
The three-ply reduction returned −21 against alpha −22. The normal
depth null-window retry returned −22. This is a bound and is
insufficient to conclude h5 ties the previous best. Root reductions
did not prevent the deeper retry in this iteration. Interior pruning,
move order and evaluation all remain possible contributors.

## Reproduction

Run from the repository root with the [parent](../REPRODUCE.md)
available and the same build environment. In a fresh scratch directory
beneath engine-core/data/firstpass named window, copy build.py and
trace.py. Neither script touches the parent.

```bash
d=engine-core/data/firstpass/window
python3 "$d/build.py"
cargo clippy --locked --manifest-path "$d/trial/Cargo.toml" --all-targets -- -D warnings
RUSTFLAGS='-C target-cpu=native' cargo build --locked --manifest-path "$d/trial/Cargo.toml" --bin uci --release
python3 "$d/trace.py" > "$d/totals.json"
```

The raw rows record depth, move rank, origin, destination, priority,
alpha, beta, reduction, reduced scout result, retry result and returned
score. In totals.json only rows matching the reference move are kept,
with the origin and destination omitted. Minus 30001 is the sentinel
for a missing probe. Rows can include unfinished iterations. Only
the depth reported in the final UCI result counts as complete.
