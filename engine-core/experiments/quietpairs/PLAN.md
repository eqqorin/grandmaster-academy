# Quiet alternatives and tapered evaluation

Freeze the [firstpass parent](../firstpass/screen.json) at
948bc2ecaa7f0b0e3d2d4ab1665e57bee1b8661e. Its deeper search missed
9...h5. A [shelter adjustment](../firstpass/stopper/README.md) and a
[change to root reductions](../firstpass/window/README.md) both failed
to recover that move. Keep them out of this build. This study tests
a broader evaluation change, leaving search and time management fixed.

## Selection before fitting

* Use the 56 [frozen internal files](../pawnnet/inputs.json). Require
  headers, digests, legal replay and matching results. Deduplicate games.
  Consider plies 17–80 outside check with at least six pawns and six
  phase units. Select up to 32 decisions per game by hash. Pair a
  played noncapture with a different legal noncapture chosen by hash.
  Exclude promotions, castling and checking moves from both choices.
* Preserve the previous split by position after eight plies. Bucket
  zero is test, one is validation and the other eight are training.
  Exclude opening groups used in the previous 24-game comparison.
  Deduplicate parents and children using square placement including
  color reversal with vertical flip and file reflections. Omit clocks,
  turn, rights and en passant from these duplicate checks. Preserve
  them in the actual input boards. Keep a single split per position.
  These are training examples. They add zero puzzle credits.
* Label both children with full native Stockfish 19 in offline analysis
  at 2,600 requested nodes each, one thread and a reset for each child.
  Require both scores finite and within 800 cp, and both first replies
  nonchecking noncaptures without promotion. Subtract a 15 cp allowance
  for the side to move. The resulting targets estimate quiet positions.
* Train corrections to the parent's tapered piece-square and positional
  terms using the exact coefficient vector, keeping material constants,
  threat and rook-lift logic unchanged. Fit to both individual residuals
  and within-pair differences. Use five rounds of regularized weighted
  least squares with Huber weights at 100 cp, initializing at zero.
  Give the difference term the combined weight of both individual
  residuals. Use ridge strengths 16, 64, 256 and 1024. Bound each
  piece-square adjustment by 40 cp and other adjustments by 16 cp.
* Select on validation only, using integer inference. Minimize the mean
  of the two individual squared errors plus squared error on the
  within-pair difference. Try gains 1/4, 1/2 and 1, preferring smaller
  gains then stronger regularization on ties. Report the locked model
  and parent on held-out groups, including a 10,000-resample bootstrap
  by opening group. Record reversals and regressions. No test-set tuning.

## Correctness and games

Only change the search evaluator in a private build. Keep the ordinary
score and diagnostic interface intact. Check a shared evaluator switching
between scores, independent integer scores on every retained example,
Rust tests including both perft suites and interruption, Clippy and
browser parity. Revisit the earlier 48 opening decisions, rescoring
only new replies with the same 300,000-node offline reference. That
set is diagnostic. Never choose parameters or openings from its results.

Freeze candidate and opponent digests before playing. Use the
[development book](../rookrace/development.pgn) offsets 24–35 against
the full native reference and 36–55 against firstpass. Play a single
timed game at once on CPU 6, one thread each and 150 ms requested per
move for both, with no other local trials. Compare the two Crownforge
builds at 24,000 nodes each. Complete both colors of every pair on
each schedule even on a loss, win or zero-search failure. Check every
move, opening, result and hash using independent replays. Preserve
all results. This is a development study and cannot authorize a
release, a rating, or a superiority claim.
