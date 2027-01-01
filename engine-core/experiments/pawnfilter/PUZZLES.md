# Defending against immediate promotion

Separate from the CPU selection and games. Before enumeration, fix Black
to move, with a king and a knight, bishop or rook against White's king,
one pawn on the seventh rank and a second pawn on a **different file**
on the fifth or sixth rank. Both kings must start out of check.
No castling rights, en passant or history. No player games.

Enumerate every placement. Exclude conditional table results. Require
at least three legal choices and one sole winning move, or one sole
drawing move when all alternatives lose. Reject repeated tuples of
material and piece locations. Distinct reflections count separately.

The earlier Black-to-move groups on different files restrict both pawns
to rank six or lower. Firstpass has both pawns on the same file.
Earlier promotion exercises with the same material have White to move.

Compare all legal move masks and outcomes in two generators using
the same local WDL tables. Sample the 128 smallest keyed hashes per
piece, outcome and solution class for independent python-chess checks.
Compare the last two emergency move policies without search across the
whole validated set. On that same stratified sample run firstpass
at 12,000 nodes with reset search state before each diagram. Record
the raw moves, all misses and differences from its fallback. Count
each diagram once, regardless of build, verification or retest.
