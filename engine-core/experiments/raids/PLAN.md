# Queen pawn captures far from home

The two examples in rounds 61 and 63 of the priority series are
development targets. In both games a queen took a pawn in enemy
territory. Test whether one more ply at that decision helps the
search spot a forcing reply before committing to the capture.

Use a fresh copy of firstpass. In the ordinary root search extend
only queen captures of pawns on relative rank six or beyond if an
enemy queen and rook remain, the mover is not in check and the move
does not give check. Count the extension against the existing line
cap and restore it on every path. Preserve all evaluation and
ordering scores. Keep the original behavior at all non-root nodes.

Write the failing eligibility test first. Check both colors and
cancellation. Require all Rust tests, Clippy with warnings denied
and native/WASM parity including depth-four perft.

Use every one of the 12 priority cases in confirmed.json with full
game histories. At the original logged node counts, search the
firstpass control and trial. At 2.4 million nodes reuse the stored
control and search the trial. Reuse all stored 2.4 million node
reference scores. Search only missing forced moves with that same
native Stockfish 19 binary and budget. Compare the signed score
gaps to the reference move on both panels. Keep the rule for a
future independent study only if at least one target improves at
the game budget, neither target is worse there, both panel totals
are no worse, and no individual regression reaches 100 cp. Reject
if any comparison mixes in a mate encoding. A positive screen
does not establish playing strength. No new credited games or
puzzles and no change to the live site.
