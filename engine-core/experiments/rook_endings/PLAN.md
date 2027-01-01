# Rook ending validation

Compare with the unchanged integration build at baaf2c25200391c3c4a0ba21490f91eaa18a010c. Use the default feature set and the existing weights. This branch is for research only.

The 199 positions with rooks and no queens, bishops or knights are development data. The four diagrams are a subset. The trial was selected after exploring checking moves, rook attacks, pawn incentives, pruning and exchange extensions on those positions. Design changes stop before the comparisons below. Record unfavorable results.

* Compare all 1,279 non-mate-in-one positions from the existing suite at 10,000 and 20,000 nodes. Report the remaining 1,080 separately.
* Compare complete native and SIMD WebAssembly searches at 10,000 nodes. Run the native tests, the allocation checks, Clippy and the ten-position perft divide.
* For a separate check use the first qualifying rook ending per archived external Stockfish game, excluding puzzle positions and repeated diagrams. The script selects 20 positions before either build is scored. Compare at 20,000 nodes with a fresh Stockfish 19 search at 150,000 nodes. Recheck differing choices independently under the same 150,000-node limit for each forced move.
* Use the same paired protocol as the bitboard comparison. Play one opening pair from move one and another five pairs from tests/openings.txt. Give both engines 50 ms per move versus the integration build and 150 ms per move versus native Stockfish 19. Use maximum skill, one thread, no strength limit or pondering. Score every completed game, including reversals. These are repeated openings. No Elo inference.
* A small positive result is insufficient to release. Keep the production site and other research branches unchanged.
