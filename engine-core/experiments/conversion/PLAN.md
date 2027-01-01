# Pawn races after the last rook falls

We used the three failures from the previous run of 20 paired endings to develop the change. A new search of their game histories located decisions to retry. The target is to save the draw with 34.Rd7+ in diagram 12 without sacrificing any solved rook puzzle at 10,000 or 20,000 nodes. We also examined diagrams 4 and 10. None of these positions is fresh validation data.

We screened variants on the targets and the previous set of 199 rook positions. The candidate adds search depth only on a transition to a pawn ending with an advanced runner. Broad passer bonuses and a trial king support term lost earlier solutions. Leave them out.

## Verification after selection

* Use the previous restricted build as the control. Compare the full 1,279-position corpus at both node limits, checking moves, scores, depths, node counts and lines outside the 199 rook positions.
* Retry all three decisions with the original move histories at 10,000, 20,000 and 50,000 nodes. Play out the positions at 20,000 nodes per move for each player against Stockfish 19 with both Crownforge versions.
* Repeat the previous six paired openings against the control at 50 ms per move and against maximum-strength Stockfish 19 at 150 ms. Replay the 20 exercise positions with both colors against the same reference at 50 ms. Count results separately. Timed games on this shared host are noisy.
* Run the default Rust suite, allocation checks, Clippy, perft divide, native and WebAssembly comparison and game replay. Record separate results for optional search features.

The aim is a reproducible correction. This sample cannot establish Elo or justify a live release.
