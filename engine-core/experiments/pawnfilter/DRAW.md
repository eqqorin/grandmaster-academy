# Follow-up diagnostic • a rook against a pawn

The remaining miss after 8 million nodes in [these two endings](rooks.json)
led to this question. If Crownforge can recognize a draw after a rook
takes one of the pawns, does it still miss 1…Rf8?

This test is isolated from all matches. Use a scratch copy of the
capture-history crate with the same flags. At static evaluation only,
when White has just a king and pawn and Black just a king and rook,
return zero if the local WDL probe says unconditional draw. Keep
ordinary evaluation on every other outcome. No probe is allowed with
five pieces. The search receives no puzzle answers or saved lines.
Promotions and mismatched material are excluded. Keep move generation and pruning rules unchanged.
This measures the effect of access to exact draw labels and cannot
qualify an engine for release.

1. Require checks for the drawn four-piece continuation 1…Ra4
   2.Kf3 Rxa7, a five-piece root and the exclusion of other material.
2. Retest every rook diagram in the stratified sample at 12,000 nodes.
   Compare every answer to the earlier capture-history run at 12,000.
3. For each rook case in the deeper diagnostic, retry 120,000 and
   600,000 nodes. Retest both persistent misses at 2.4 and 8 million
   nodes. Retain failures, regressions and full lines for every case.
4. Revalidate returned moves with python-chess and independently
   probe their outcomes. No additional puzzle or game credit.

No website changes. No inclusion of this dependency or the tablebase
data in Crownforge or in a match binary.
