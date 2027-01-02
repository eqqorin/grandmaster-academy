# Root castling reply experiment

Use a scratch copy of firstpass and, separately, the rejected quiet
fit. Study 11...O-O-O 12.Nb5 in game 11 of quietpairs. Compare full
PV iterations, root castle scout scores, and the rank and reduction
of 12.Nb5 after long castling. Inspect the last completed depth at the
original node count. Use all ten positions in confirmed.json as
controls with their complete game histories.

In a single pilot, suppress late move reductions for replies to any
root castle of either color. Change no other search logic. The idea
is to catch direct threats against the king before committing to the
castle. No reference score enters search.

For both builds check that instrumented default output at 2,400,000
nodes matches the archived search in each case. Compare default
versus trial at the actual logged node count for each turn. Verify
that the default rejected weights reproduce the played move and
depth on a fresh fixed-node search. Keep any discrepancies visible.
Verify unchanged positions where castling is illegal. For any change
of move, use the prior 2,400,000-node forced scores. Score any new
choices with the same reference identity and budget.

A candidate must improve the round 30 decision in the original
quiet build and avoid worsening total forced-score gaps on the
firstpass controls to justify broader tests. This is an exploratory
screen. Keep artifacts separate from the timed matches and never
promote from this test.
