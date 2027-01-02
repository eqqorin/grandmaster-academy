# Learned quiet move order

This is a private experiment from [firstpass](../firstpass/README.md)
at cf204b4a145c37effd08c8444872ef81fa6d490d. The last attempt to fit
static scores [regressed](../quietpairs/README.md). Keep the original
score, selective search, rescue and lift rules, killer and emergency
choices. Test whether a small learned ordering bonus gets useful quiet
moves searched earlier. Use no external engine at inference time.

## Data

Reuse the 55,060 distinct positions from [quietpairs](../quietpairs/sampling.json).
Check the exact decision and six score file digests against the previous
record. For each child, use its existing 2,600-node native Stockfish
reply as the target. Omit nonfinite scores, absolute scores over
800 cp, captures and promotions. Include checks and castling. Require
at least two legal noncapture, nonpromotion alternatives including the
target. Rebuild the legal moves and require every target to be legal.

Preserve the previous training, validation and test opening groups.
These sets were used in an earlier task, so results on them are
exploratory. Count neither labels nor reruns as new puzzles. Check
the scheduled openings for overlap, including reflected placements.
Never substitute an opening based on predictions or a game result.

## Fit once

* Fit a conditional softmax over the quiet moves of each position.
  Use color-normalized piece and origin, piece and destination,
  piece and signed rank displacement, piece and distance to the enemy
  king after moving, piece identity, castling and piece-specific
  attack flags on the original board. The six flags represent enemy
  attacks on origin and destination, enemy pawn attacks on both,
  friendly attacks on the origin and friendly pawn defense of the
  destination. Count pinned pieces as attacking.
* Use the sum of negative log likelihoods plus half the L2 penalty
  times squared coefficient norm. Start from zero, use L-BFGS and
  compare penalties 2, 16 and 128. Round individual weights to 96
  units per logit and clip the sum to ±576. Minimize quantized
  validation log loss. Prefer stronger regularization for an exact
  tie. No refitting or tuning on the test examples.
* Report held-out loss against a uniform quiet choice, average target
  rank, first-choice credit shared across ties and an opening-group
  bootstrap with 10,000 draws. Independently reproduce the integer
  output on every retained move in Rust. Only add the bonus to
  ordinary history priorities, at plies 0–3. Do not displace the
  special priority bands or change stored history values.

## Tests and matches

Require a test exposing the missing move priority before enabling it.
Check color symmetry, score bounds, tactical priorities and no influence
past ply three. Run all Rust tests, Clippy with warnings denied, browser
parity at 10,000 nodes on 1,279 positions and browser perft depth four.
Check the previous ten [large gaps](../quietpairs/confirmed.json)
at their game node budgets and 2.4 million nodes. Retain every change,
including failures. Use the existing deep reference lines and score
only missing moves with the same reference budget. These diagnostics
cannot select the weights or the openings.

Freeze the validated native binaries and inputs before any games.
In the [synthetic book](../rookrace/development.pgn), assign offsets
56 through 67 inclusive to 24 games against native Stockfish 19 and
68 through 87 to 40 games against firstpass. Play both colors at
every opening. One timed game at a time on CPU 6, one thread each,
150 ms requested per move for each side. No concurrent local trials
during timed games. In the internal comparison use 24,000 nodes per
move for both and two workers. Do not stop on a win, loss or time
anomaly. Retain all logs and PGNs. Audit every move and replay
independently. No rating, release or superiority claim from this study.
