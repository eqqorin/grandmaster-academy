# Reducing repeated work at the capture frontier

Use firstpass as the unchanged native and WASM control. Isolate each
change in its own scratch crate. Do not modify the released engine.

1. **Pawns**. Before iterating tactical pawn moves, filter the source
   bitboard to pawns that can capture an enemy other than its king,
   capture en passant or promote on an empty square. Keep all promotion
   pieces, move order, pins and subsequent legality checks.
2. **Witness**. At no-check nodes only, prove existence of a legal move
   by checking pawn pushes and non-king sources off all opposing slider
   lines through the king. Allow a pawn on its king's file to advance
   along that file. Without a witness, keep full legal move detection.
3. **Both**. Apply the two changes together. Never change a score,
   cutoff, reduction or relative move priority. No new tactical credit
   for generator checks, replayed positions, benchmark nodes or games.

## Checks before timing

Use fixed-size buffers. Require tests for the filtering rules, legality,
promotions, edge files, en passant, pins and stalemate. Compare ordered
tactical lists against full pseudo-move generation on synthetic roots
and descendants. Compare all search fields except timing on the first
184 used development openings at 12,000 nodes per build. Require clean
Rust tests and Clippy with warnings denied.

## Speed screen

Take both sides of the 12 leaves external opening pairs at ply 24
or 25 with Crownforge to move. Compare all three variants and the parent
at 100,000 nodes over four balanced rotations on CPU 6 with one process
active at a time. Preserve complete game history. Measure engine process
CPU time and wall time. The screen ranks variants by total CPU time,
with alphabetical name as tie breaker. Freeze the fastest variant even
if it is slower than the control. Compare only that variant and the
parent on the 24 rootcost external games using the same position rule,
node limit and four alternating repetitions. Verify exact node count,
depth, score, move and full principal variation at every comparison.
Report per-opening paired bootstrap intervals on CPU time ratios with
10,000 resamples, seed 3872. Keep failures, raw durations and all ties.

Advance to a timed match only if total CPU time drops at least one
percent in both tests, median paired position ratio is below 1 in both,
and the confirmation interval's upper endpoint is below 1. Verify
native and browser parity and depth-four perft on the selected build.
If eligible play 12 paired games of each color against the verified
native Stockfish 19 from fresh book offsets 184 to 195 inclusive.
Use the existing full-strength settings, one thread each on CPU 6,
150 ms requested per move, pondering off. Complete every pair.
Recheck any interrupted moves. These are development games only.
No Elo, promotion or deployment decision.
