# Test whether valuing the last pawn changes the move before a capture

The earlier rook sample exposed a specific gap. Out of 98 misses where
only a king move wins, 86 principal variations ended with one pawn left
and a tablebase draw. All 98 had a reported advantage above 200 cp.
These are diagnostic cases and cannot be the new test set.

## Training and validation

* Start from the defensive parent in Dispatch. Change only the static
  evaluation of a lone rook versus a lone opposing pawn. Keep every other
  evaluation and search setting intact. No tablebase calls in an engine,
  rating calibration or special handling of known puzzle keys.
* Generate quiet, four-piece positions with one white pawn on a–d, with
  both turns represented. Use only legal non-overlapping positions with
  neither king in check. Use the local Syzygy WDL data as an offline
  teacher. Canonicalize reflection and color. Group by pawn and both
  kings before splitting, keeping all rook locations and turns together.
  Bucket 0 of ten is test, 1 validation, 2–9 training. Use a fixed
  subset of rook locations per group for efficiency. Archive hashes,
  row counts and split rules. These examples count as zero new puzzles.
* Train a single deterministic classification tree, up to 512 leaves and
  depth 16, minimum 32 rows per leaf. Features describe distances, tempo,
  king access to stopping squares, rook lines and threats. Predict 440 cp
  times the estimated win probability less loss probability, from the
  rook side. Blend three parts prediction to one part classical score,
  integer truncation toward zero. No early termination or solved score.
  Quantize before comparisons. Evaluate absolute error relative to
  −440, 0 and +440 targets on validation and test, including the draw subset.
* First demonstrate the original failure on a prior case. Require passing
  Rust tests, Clippy, WebAssembly parity and independent integer prediction
  checks before games. Keep source code and compiled artifacts out of the
  live site. Report failures and ordinary puzzle changes at both budgets.

## Out-of-sample search

Generate a separate family of five-piece puzzles. Black to move with a
king and an unattacked knight, bishop or rook against a king and two white
pawns. Require pawn files at least five apart, ranks two to six, one pawn
on rank four or below. Keep a unique winning move or a unique drawing
move among at least three legal choices. Use the existing full move-mask
and sample checks. This geometry is disjoint from the connected, spaced
and attacked-piece sets. Sample up to 128 per piece, outcome and key
type with the previous deterministic hash rule.

Compare parent and trial on all sampled rook positions at 4,000, 20,000
and 120,000 nodes with no oracle. The primary outcome is unique winning
king moves found at 20,000 nodes. Report gains, regressions and the
two-sided exact paired sign test on discordant diagrams. Report
non-capturing rook moves and captures separately. Keep the 384 earlier
rook cases separate. Check the new non-rook positions at 20,000 nodes as
a negative control. External validity is limited to this sample.

## Games

Freeze hashes before play. Use unused offsets 192–203 from the Escapes
book against unhandicapped native Stockfish 19 at 150 ms per move on
one logical CPU and one search thread each. Use offsets 204–223 against
standard Crownforge, 224–243 against the direct parent, at 12,000 nodes.
Play all color-reversed pairs after correctness checks, even if the
diagnostics regress. Count how many full games reach the targeted ending
on the board. Equal move sequences count as equal games. No strength
claim, release or rating decision follows from these development games.
