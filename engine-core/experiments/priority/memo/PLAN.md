# Cache static position scores per search

The parent repeats its attack-map and piece-activity evaluation at
quiet leaves. Earlier [quiescence work](../../quiescence/README.md)
reused entire search results under strict context checks. Test a
smaller unit of work here. Store only the pure classical search
score plus the existing rook-lift bonus. Keep the original pawn
cache on misses. No neural values, tablebase outcomes, bounds,
ply information or best moves enter this table.

Use the unmodified firstpass parent as control. Allocate a private,
direct-mapped 16,384-entry table at search startup. Match the full
64-bit position key, including the side to move, and an explicit
valid bit. No shared mutable data or hot-loop allocations. Like the
parent transposition table this has a nonzero risk of a full key
collision. Keep all draw, repetition, check and ending decisions
above the static evaluator unchanged.

Require a failing reuse test before enabling the lookup and verify
cold start, zero key, same-slot overwrite, side change, clock change,
per-search ownership and parity against direct evaluation. Run Clippy
with warnings denied and the complete Rust suite. Against the WASM
build check both native engines at 10,000 nodes on 1,279 positions
and perft at depth four. Use the [same 24 positions and timing
protocol](../../quietpairs/defer/PLAN.md) including four repeats at
100,000 nodes. Compare every returned move, depth, score, node count
and principal variation. No other trials during timings. Continue
only on exact equality, at least 2% lower total CPU and elapsed
time and lower paired CPU time on at least 15 of 24 positions.
No game or puzzle credits. A speed result cannot establish strength.
