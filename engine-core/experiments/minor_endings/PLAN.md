# Minor-piece and game-history trial

Compare the default release at a28c9913c2f7208d530aa8150f3cb243caa43068 with a single candidate. Use the prior drawn continuation and the standard puzzle set for development. Diagnose second and third visits with a mate example and test the 48.Bd4 decision with and without its reversible history. Check that game history cannot cross a null move.

For external checks, collect the first opportunity in each archived external game to return voluntarily to a position for a second time, plus the first minor-piece ending with a bishop, no major pieces and a pawn on the sixth or seventh rank. Use distinct positions, deterministic sampling of up to 48 per group and 20,000 nodes per build with move history retained. Review changed moves separately at 300,000 requested Stockfish 19 nodes each. Report all differences.

Replay from moves 25, 46 and 48 at 20,000 nodes per move. For move 48 include 10,000 and 50,000 nodes as well. Also play both colors from the starting position at 150 milliseconds per move. Never combine these results into one match score. Keep research on a separate branch.
