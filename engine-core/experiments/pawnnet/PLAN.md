# A small king and pawn correction for the defensive evaluator

The two missed defenses in dispatch persisted even at larger search budgets.
Test a structural signal learned from other games. No weights or opponent code
ship to the site. This is an offline research branch experiment.

## Before fitting

* Freeze inputs at ec446c434e22f330c62334c21b72ec30fb087f7c.
  Use complete internal Crownforge research games only. Check the engine
  headers, legal replay and final result. Exclude all outside opponents.
  Deduplicate games, group by the board after eight plies (which keeps both
  colors of each 16-ply opening together), split by SHA-256 into ten buckets
  (0 test, 1 validation, rest train). No feature tuple, including a reflected
  or color-reversed tuple, may belong to two splits. Resolve duplicates by
  keeping the first occurrence globally. Never use the dispatch test cases
  for training or selection.
* Sample up to 32 distinct structures per game after the book, following
  a non-capture, outside check, with at least six pawns and six phase units
  (minor 1, rook 2, queen 4). Order by SHA-256 of FEN. Count these as
  evaluation examples, never as extra tactical puzzles.
* Label each selected FEN with the pinned native Stockfish 19 at 1,200 nodes,
  fresh hash, one thread. Keep finite scores within 500 cp, a quiet
  non-checking first move and residual magnitude at most 200 cp after
  a fixed 15 cp allowance for the side to move. Regress the remainder
  relative to the defending build's static search score, from White's view.
  This measures agreement with a shallow teacher. It does not measure Elo.
* Train an original 224-input, 32-unit clipped-ReLU model with shared weights
  for both sides, vertically normalized and mirrored to put the friendly
  king on files a to d. Subtract the two outputs. Use Adam, a fixed seed,
  32 epochs, squared loss and integer inference. Select epoch and multiplier
  (1/4, 1/2 or 1) by lowest validation mean square error after quantization,
  ties by earliest epoch then smallest scale. Limit the correction to 60 cp.
  Reveal test scores only for that model and the parent. Report error and
  a paired opening-group bootstrap interval for the change in squared error.

## Before matches

Check parity with the actual Rust evaluator, search tests, Clippy, WASM,
the existing ordinary and rook screens and seven dispatch cases. Play the one
selected model even if exploratory scores regress, provided correctness
checks pass. Record all failures. Freeze executable hashes and schedule
before play. The development book starts at unused zero-based offset 140.
Use 12 color-reversed pairs against the unhandicapped native reference at
150 ms per move, then 20 pairs each against standard Crownforge and the
defensive parent at 12,000 nodes. Use disjoint consecutive openings and
complete all pairs, even after a win. Archive logs and independent replays.
This pilot cannot establish superiority or trigger release.
