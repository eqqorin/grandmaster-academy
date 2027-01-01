# Follow-up after the first screen

The unrestricted build gained eight hits in the rook subset but lost eight elsewhere at 10,000 nodes. It also scored 4.5/12 in the internal timing comparison. Keep the records of this version.

Test one further change. At the root, require at least one rook, no minor pieces and no queens. Preserve the same ordering and extension rules within that search, keeping the material guard after promotions. An earlier middlegame can then reach the same rook position without paying for speculative extensions. Each new move starts a new search.

Require exact prior best moves, depths, scores, node counts and principal variations on all 1,080 other positions at 10,000 and 20,000 nodes. Check the same 199 rook endings and the four development diagrams. Repeat native versus SIMD WebAssembly parity and paired games under the original conditions.

Additionally play out **every one** of the 20 archived rook diagrams from both sides against the same Stockfish 19 configuration at 50 ms per move. Score them separately as endgame exercises. These starting positions are unbalanced and the archived diagrams have already been examined. Use the exact position, side to move and clocks. Do not import a suggested move or earlier repetition history.
