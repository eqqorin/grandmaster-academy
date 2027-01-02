# Second study • history of successful captures

Use the same firstpass parent with the original move generator. The
three speed variants all missed the first time requirement and are
ineligible for games. Keep the two experiments separate.

Test a bounded table indexed by moving side, piece, destination and
victim. At non-principal full search nodes after a legal capture has
returned, update its value toward positive on a beta cutoff and toward
negative on failure. Exclude promotions, check evasions and hypothetical
passes from learning. No update for interrupted moves. Use this priority
in full search and quiescence within the same exchange band. Keep hash
moves and promotion policy, habitual quiet ordering, depth, pruning,
evaluation and memory between searches unchanged. No learned weights
or external evaluation. Background on the [capture history heuristic](https://www.chessprogramming.org/History_Heuristic#Capture_History).

Require a failing integration test before applying the change. Require
unit tests, Clippy with warnings denied and native/WASM agreement at
10,000 nodes plus depth-four perft. Measure fixed 12,000-node choices
over the earlier 184 development openings. Repeat the stratified new
promotion sample at the same budget. These diagnostic positions do
not determine whether to play, and repeats add no puzzle count.

If the correctness requirements pass, play 12 fresh development pairs
from offsets 184–195 against native full-strength Stockfish 19 and 20
more from offsets 196–215 against firstpass. Both colors from the
same 16-ply openings. One search thread per engine. Use a serial game
on logical CPU 6 and 150 ms per move each in the external match. Use
24,000 nodes per engine per move in the internal match. Count all
games and flag any zero search. Save hashes and replays. These are
development trials. No release, Elo or superiority decision.
