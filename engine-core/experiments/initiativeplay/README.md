# Crownforge’s 122-move draw and two missed chances

[Match plan](PLAN.md) · [All counts](totals.json) · [Timings and controls](summary.json) · [Reproduction](REPRODUCE.md)

Crownforge earned one draw in 138 fresh games against native Stockfish 19.
It lost the other 137. Both engines played both colors with equal requested
time per move. Stockfish used one thread at Skill Level 20 with rating
limiting and pondering off. Stockfish was used offline for testing,
position analysis and generating balanced openings. It did not supply
Crownforge’s moves.

## The draw

The second game in [round 160](second-b.pgn) began from a new eight-move
opening rated +0.23 for White in the opening screen. With one second per
turn, the activity trial drew as White by the fifty-move rule. The game
lasted 122 moves. It lost as Black. Both players completed a search on
every turn of the pair. See the [clock and depth report](second-b.json)
and [raw log](second-b.jsonl).

White had a pawn on a7 and Black had a pawn on b3. The
[postgame screen](draw.json) checked all 114 White decisions after
the opening. [Five-million-node checks](race-check.json) for each move
and a separate unrestricted search confirmed two opportunities.
Scores below are estimates for White in pawns. They do not establish a
forced win.

| Turn | Played | Score | Alternative | Score | Idea |
| --- | --- | ---: | --- | ---: | --- |
| 41 | Re7+ | +2.55 | Rd5 | +4.44 | Attack the knight on d4, then swing the rook to b5 behind Black’s pawn. |
| 43 | Rh7 | +0.23 | f4 | +2.99 | Make a second passed pawn while Black’s rook is tied to the a-file. |

The two gaps cannot be added. The second decision arose after the first
choice. White lost its last pawn to 72...Nxf6 and held rook against rook
and knight for another 50 moves.

The [activity build and 368](race-base.json) both missed Rd5 at 344,576
nodes. The [quiet-check search](race-trials.json) found it at that
budget, at 1.2 million and at four million. In its one-second
[replay from move 41](forcing-continue-1000.pgn) it searched only
182,016 nodes and played Re7+. The [fixed-node sweep](budgets.json)
reproduced Re7+ at 182,016 and 200,000 and found Rd5 at every sampled
budget from 250,000 through one million. None of the trials found f4
in the three main fixed-node tests. Increase the priority of passed-pawn
pushes that create threats on a second file and check the cost in ordinary
endgames before another strength match.

## Results against Stockfish

| Sample | Games | Wins | Draws | Losses |
| --- | ---: | ---: | ---: | ---: |
| [New balanced openings](verified.json), 150 to 1,000 ms | 128 | 0 | 1 | 127 |
| [From move one](start.pgn), 2,000 ms | 2 | 0 | 0 | 2 |
| [Additional new openings](select-proof.json), 500 ms | 8 | 0 | 0 | 8 |
| **Fresh total across prototypes** | **138** | **0** | **1** | **137** |
| [Three older draw openings](rematches.json), 150 ms | 18 | 0 | 0 | 18 |
| [Round 160 again](follow.json) plus [selective](selective-retry.pgn) | 10 | 0 | 0 | 10 |
| [Move-32 exercise](diagnostic.json) from an earlier game | 8 | 0 | 1 | 7 |
| [Move-41 exercise](finish.json) from the new draw | 4 | 0 | 0 | 4 |

The last four rows were selected after seeing the original results. They
are excluded from the fresh total. There were no repeat draws from the
opening in 28 targeted games. The 12 continuations include positions
favorable to White. Neither sample supports a rating claim. No results
from earlier studies were counted again.

Including 192 comparisons with 368, the archive contains 370 played
games and 366 distinct move sequences. Three 12k-node pairs against
368 reproduced the same moves with colors swapped. Two targeted
retests as Black also followed the same moves on different budgets.
These were separate games with distinct search logs. There were no
duplicate move sequences in the fresh Stockfish sample.

Two Crownforge turns in the 150 ms sets reported depth zero. One reported
zero nodes. Neither was in the drawn pair. All short searches, scheduling
delays and losses were retained. These games use requested move times
on a shared host. The full logs include actual elapsed time. The 2,000 ms
games ended in checkmates even with a completed iteration on every move.
The [comparison](standard.json) recorded median completed depths of
11 and 18. Depth and node definitions differ across engines.

## What the engine changes did

- [Activity](activity.patch) adds a bounded middlegame term for limited mobility, weak targets and king pressure while both queens remain. It improved 11 of 24 previously selected mistakes and worsened one under a reference move comparison. Selection on past failures makes this a diagnostic. It does not show the change caused the draw.
- [Forcing](forcing.patch) searches a single layer of quiet checks and pawn or knight forks at the quiescence boundary in open windows. A test now checks the specific capture target as well as the original node limits inside quiescence. This distinguishes additional quiet checks from a failure to prune a losing capture.
- [Selective](selective.patch) applies on top of forcing alone. It limits the extra work to queenless roots with pawns on the sixth or seventh rank for both sides. It [kept Rd5](race-select.json) at all three budgets. It gained puzzle 0C79A and lost 01SN2. It has no measured head-to-head improvement over the release.

| Candidate | Puzzles at 10k nodes | Against 368 at 12k nodes | Against 368 at 100 ms |
| --- | ---: | ---: | ---: |
| 368 | 1,149 / 1,279 | — | — |
| Activity | 1,146 / 1,279 | 20 W, 20 D, 24 L | 25 W, 20 D, 19 L |
| Forcing | 1,142 / 1,279 | 18 W, 22 D, 24 L | — |
| Selective | 1,149 / 1,279 | — | — |

The activity trial’s 35/64 at equal time had a two-sided paired
randomization p-value of 0.397. The fixed-node comparison scored 30/64.
The [WASM timings](perf.json) were noisy under load. The timing run overlapped part of the forcing diagnostic on the same core. No fresh match shared that core with the timing run. The opening
samples used more aggregate CPU per node than 368 for both broad
changes. The three trial builds passed Clippy, Rust tests, perft 4
and native/WASM parity on the same 1,279 unique positions. These are
repeat measurements on one bank. [Build identities](builds.json),
[WASM measurements](performance-builds.json) and [selective build](select-ids.json)
are recorded separately.

## Earlier failure cases

The [three earlier draws](prev.json) were independently replayed.
In the old pawnfilter game, the [500 ms continuation](forcing-continue-500.pgn)
found 32.Ra4 but chose 33.Ne4 with a reference estimate of +0.33.
[33.Bb2](convert.json) scored +1.63. At 1.2 million nodes every build
in the [two-decision check](sequence.json) picked both Ra4 and Bb2.
None did so at the actual continuation budgets.

Both broad trials still took 15...Bxb2 in the earlier
[opening test](../kingnet/regression.json). The [line trace](trace.json)
found a consistent evaluation error after the forecast 21.Rc1. At
300,000 nodes, four Crownforge builds rated Black between −0.17 and
+0.28. The [reference check](../kingnet/forecast.json) scored −7.19
at 1.5 million. All four recognized greater danger after the actual
21.Re1. In the [24 historical checks](defenses.jsonl), neither broad
trial selected 20...Nd5 or 13...Ne7. Activity avoided long castling
with 13...Nb4 but still missed the reference defense.

**Release decision.** Keep build 368 on GM Academy. The improved
single decision and the draw are useful regression cases. The match
data do not establish a strength gain. These research files stay off
the production branch.
