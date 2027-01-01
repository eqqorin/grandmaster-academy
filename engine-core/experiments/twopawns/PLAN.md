# Two pawns and the option to castle

Use the current website commit 1d839db for both comparisons. Keep
these two changes separate and do not combine the results.

## Castling idea

In round 176 the release played 15.Rh6, giving up its last castling
right while the opposing queen and both rooks were present. It
still did so with ten times the original nodes. With heavy pieces
present, penalize a king on d or e that can no longer castle,
and keep legal castling moves out of late pruning and reductions.
Test the 16 early decisions and two normal-start mistakes from
the preceding study at the recorded node budgets. Check 1,279
tactical positions at 10,000 nodes, with no new puzzle credit.
Play against the previous release on 12 pairs at offsets 213–224
of rookrace/development.pgn. Test independently against Stockfish
on four pairs at 225–228. This small study alone cannot promote
a new evaluation.

## Two-pawn ending

Build a table from chess rules and reuse the existing single-pawn
solver for captures. Compare all legal king placements and pawn
pairs against independent offline WDL. Check both colors and
side-to-move conditions. Compare decisions at depths 1, 4 and 8
on 1,024 positions with one good move. Require a gain in this
ending with no lost correct answers, and verify unchanged tactical
searches and three-piece endgames. Play 16 pairs against the website
release at 229–244, then eight pairs against the full reference at
245–252. Publish only the verified ending change after release checks.

## Protocol

All offsets are zero based and unused in the preceding studies on
this branch. Reverse colors. Internal games use 12,000 nodes per
move. External games use 150 ms requested per move per side, one
thread each on the same CPU, no pondering, native Stockfish 19
at skill 20 with strength limiting disabled. Keep every game and
any zero-depth decisions. Replay outcomes independently. Report
development results separately, without Elo or superiority claims.

The castling trial improved four previous errors, lost none of
the other fourteen selected decisions, and scored 14.5/24 against
the live build. Run a separate validation against that same control
on 96 new opening pairs at 12,000 nodes per side. Generate fresh
positions with the original offline script, seed 187023, excluding
the main and eight development books at both 8 and 16 plies. Do not
combine with the first screen. Report the two-sided paired sign test
on decisive pairs. Leave this search idea in research unless it can
clear independent testing and replication. No rating estimate.

Run an additional pair with the website build from the normal
starting position at one second per move, each side once. No forced
moves. Use the same reference binary and unbounded strength settings
as the paired games. Run after those games on the same core, using
fresh processes per game. Do not include these two games in the
fixed-opening match.

As a post hoc diagnostic, compare the first disagreement from every
additional opening pair. This holds the game history constant for
both builds up to the decision. Evaluate both moves at 120,000
reference nodes each. Recheck the six most positive and six most
negative estimates at 800,000 nodes per alternative. Also retry both
Crownforge decisions at four times the node limit on those twelve
positions. Do not count these decisions as games or new puzzles.

The first eight short games of the castling trial ended in losses.
Use the last three unused pairs in the same development book
(offsets 253–255) at 300 ms per move, twice the earlier allowance.
Use the same single-thread, full-strength reference settings for
each side and play these games serially after the standard start
pair. Do not combine these with the internal validation match.
