# Learned quiet move order

**Keep firstpass as the control.** The learned priorities predicted
quiet replies better than a uniform guess. They did not show a
reliable gain against the parent. Native Stockfish 19 checkmated this
build in all 24 games. There is no release or deployment.

## Paired games

The [frozen schedule](MATCH.md) used both colors of each synthetic
opening. The [game logs](matches.json) and [independent replay](replay.json)
cover 8,465 plies. All 64 games were kept. No missing search or zero
depth was reported on either side.

| Opponent | W | D | L | Points | Pair wins, ties, losses |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Stockfish 19](priority-external.pgn) | 0 | 0 | 24 | 0/24 | 0, 0, 12 |
| [Firstpass](priority-parent.pgn) | 13 | 16 | 11 | 21/40 | 6, 9, 5 |

The [paired sign test](paired.json) against firstpass gives two-sided
p = 1. Both engines had 24,000 nodes per move. For the external games
both ran on CPU 6 with one thread, pondering off and 150 ms requested
per move. [Native settings](verified.json) confirm Skill Level 20
and no strength limit. Median wall times were 146.74 and 154.16 ms.
[Timing records](cumulative.json) show 41 of 1,087 Crownforge turns
and 36 of 1,099 reference turns took at least 300 ms. The longest
time to Crownforge's first completed search depth was 65.94 ms
in the [stage log](stages.json). The wall-time variation
limits comparisons. These are development games.

The [recount](all-external.json) covers 37 external series across
builds. The total is **0 wins, 2 draws, 630 losses** in 632 games
over 316 opening pairs. Fifteen of 20,408 Crownforge turns in the
468 games with search logs recorded no search. The next unused
[opening book](../rookrace/development.pgn) offset is **88**.

## What changed

[Before the fit](PLAN.md), we specified the training split, three
penalties, the integer scale, where to use the bonus, and the opening
assignments. We started from firstpass. We left the evaluation, clocks,
pruning thresholds, rescue moves and killer priorities unchanged. The
new signal is used only when ranking ordinary quiet moves in the
first four plies. After the [alternate mate](endings.json) surfaced,
we kept the parent's tie breaking at five pieces or fewer. All 25 legal
first moves were examined there. Qg1, Qg2 and Kf7 force mate in two.
The existing test still requires Qg1. No weights were changed.

[Sampling](sample.json) checked the 55,060 earlier internal positions.
We excluded 17,238 capture or promotion targets and 4,502 out-of-range
targets. We retained 26,302 training, 3,219 validation and 3,799 test
positions in disjoint groups. The labels are 2,600-node replies by
the reference engine in synthetic positions. None of the 32 new
openings overlapped these groups or placements. No reference engine
runs inside Crownforge. No player positions were used.

[Selection](selection.json) favored penalty 2. On the [held-out
groups](comparison.json), the average rank of the reference move
improved from 16.44 under uniform ordering to 8.59. Fractional
first-place credit rose from 3.31% to 15.83%. Mean log loss went
from 3.437 to 2.969 nats per position. The opening-weighted change
was −0.472 nats with a 95% bootstrap interval of [−0.518, −0.426].
81 of 82 groups improved. This is an exploratory policy metric.
Uniform ordering is a prediction baseline. The parent already uses
history and tactical ordering.

[Build checks](build.json) include 77 tests, Clippy with warnings
denied and native/WASM agreement on 1,279 positions at 10,000 nodes
plus depth-four perft. [Rust and Python](parity.json) agreed on all
1,071,954 legal quiet moves, their codes and integer bonuses.
These are repeated uses of existing positions. No new puzzle credit.
The [verified total](../firstpass/README.md) remains **32,629,816**.

## Earlier mistakes

[Ten selected positions](gaps.json) from the previous failed study
offer mixed evidence. All search histories were preserved. Score each
choice and the unrestricted reference move separately with the root
move forced at 2.4 million nodes. Lower total signed gaps are better.

| Crownforge budget | Improved | Tied | Worse | Parent gap | New gap |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original game node counts | 2 | 6 | 2 | 1,429 cp | 1,222 cp |
| 2.4 million nodes | 1 | 6 | 3 | 610 cp | 899 cp |

In game 11 the short search found Nxe3 instead of castling long
and gained 366 cp. That gain alone exceeds the combined 207 cp gain
at short budgets. At the deeper budget the new order lost ground
in games 1, 4 and 17. The ten positions were selected for previous
errors and cannot estimate a general win rate.

## Findings in the new games

The [short mate scan](tactics.json) found no Crownforge mate in one
or two across 1,087 decisions. On 48 turns its choice allowed mate
within two moves. In only two of those cases did an alternative avoid
that horizon. Five games had a move six plies before the end that
could have avoided mate within three. These moves could delay defeat.
This test does not prove they could save the game.

[Early review](slips.json) screened the first ten Crownforge moves
after each opening at 24,000 reference nodes. The largest estimated
gap in each game received a second check at 240,000 nodes. Ten
of the 24 played moves were at least 100 cp below the unrestricted
reference choice when both were rescored with forced first moves.

| Crownforge retry | Better | Level | Worse | Gap at least 100 cp |
| --- | ---: | ---: | ---: | ---: |
| 150,000 nodes | 6 | 15 | 3 | 7 |
| 600,000 nodes | 12 | 10 | 2 | 6 |
| 2,400,000 nodes | 15 | 7 | 2 | 5 |

These numbers compare the retry to the played move on selected
mistakes. More nodes sometimes helped, but deeper searches also
changed two moves for the worse.

A [final check](confirmed.json) covered all 12 games with a large
gap on either the played move or the deepest retry. Raising the
reference budget tenfold to 2.4 million nodes left nine such gaps
for the moves played, four for the trial at 2.4 million and five
for the parent at 2.4 million. These are engine estimates.

| Round | Game choice | Reference move | Gap | Deep trial | Gap |
| --- | --- | --- | ---: | --- | ---: |
| 61 | 13.Qxc6 | Be2 | 507 cp | Nc4 | 33 cp |
| 63 | 18.Qxb7 | Kh2 | 197 cp | Qxb7 | 197 cp |
| 67 | 17.Qc2 | Rfe1 | 274 cp | Rfe1 | 0 cp |
| 68 | 17.cxd3 | Qxd3 | 150 cp | cxd3 | 150 cp |

In round 61 the greedy capture allows a check on e8 while White
is still uncastled. In round 63 both builds take on b7 even at the
larger budget. These are useful regression positions. Testing new
rules on fresh positions will be necessary before generalizing.

See the [raw principal variations](revisit.json), [reproduction
steps](REPRODUCE.md) and a [separate speed test](memo/README.md)
on firstpass. The previous study's [castling](../quietpairs/castle/README.md),
[contact](../quietpairs/contact/README.md) and [sorting](../quietpairs/defer/README.md)
pilots are also recorded. None changed this candidate.
