# Capture ordering and promotion defense

**Keep firstpass as the control.** The capture-history build drew
one game against Stockfish 19. Its score against the parent was
slightly above 50% with no reliable separation. The two speed
shortcuts did not pass their selection test. No engine promotion
or live-site deployment.

## Paired matches

The [pregame commit](https://github.com/eqqorin/grandmaster-academy/commit/192b83efd11f14600145822fb8a0f457c6c90ccd)
fixed the [schedule](MATCH.md), [binaries and sources](lock.json).
All 64 games were retained. [Independent replay](replay.json)
verified 9,045 plies, including the 16 opening plies in every game.

| Opponent | Wins | Draws | Losses | Points | Opening pairs won, tied, lost |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Native Stockfish 19](pawnfilter-external.pgn) | 0 | 1 | 23 | 0.5/24 | 0, 0, 12 |
| [Firstpass](pawnfilter-parent.pgn) | 14 | 15 | 11 | 21.5/40 | 7, 7, 6 |

The [paired sign test](paired.json) against firstpass returned
two-sided p = 1 on 13 decisive pairs. The parent comparison used
24,000 nodes per move. The [external match](verified.json) used one
thread on CPU 6 and 150 ms requested per move for both engines.
The reference ran at Skill Level 20 with strength limiting and
pondering disabled, using nn-1a298aa575a0.nnue.

Median elapsed times were 150.33 ms for Crownforge and 158.24 ms
for Stockfish. Six Crownforge turns and 18 reference turns reached
300 ms. All 1,252 [Crownforge searches](stages.json) completed at
least one iteration. No unsearched turns on either side.
These are short development games with scheduling noise.

The [full recount](all-external.json) covers 41 series, 364 pairs
and **0 wins, 3 draws and 725 losses** for Crownforge against native
Stockfish 19 across builds. Among 564 games with search logs there were
15 unsearched Crownforge moves in 24,846 turns. Earlier studies used
other time controls. The archive is not a rating estimate for one
build. No authorized standalone Torch binary was available.
Next unused [development opening](../rookrace/development.pgn)
offset **216**.

The [first different moves](differences.json) in 20 internal pairs
were evenly split on large changes. Four gained at least 30 cp and
four lost at least 30 cp at both reference budgets. Median difference
was +7 cp at 200,000 nodes and −2.5 cp at 1.2 million.
A [short mate check](tactics.json) found no forced mate in one or
two for Crownforge in its 1,252 turns against the reference.

## The draw as White

[Round 193](pawnfilter-external.pgn#L289) was a 146-move draw as
White. The [postgame review](round.json) screened all 83 Crownforge
choices before five-piece play. The biggest confirmed gap came
after 31…Na3. At 160,000 nodes Stockfish preferred **32.Ra4**
(+146 cp) to 32.Rb6 (+40 cp). At 2.4 million nodes it again
preferred 32.Ra4 (+180 cp) to the game move (+51 cp).
Ra4 threatens the knight on a3. A sample continuation is
32…Nb5 33.Bb2 Be7 34.c4 Nd6 35.Nd7 Rd8. These scores describe
an opportunity without proving a win.

At [8 million nodes](turning.json) with the entire move history,
Stockfish again chose Ra4. Separate forced searches scored Ra4
+199 cp and Rb6 +47 cp. Crownforge chose Rb6 at 12,000, 150,000 and
600,000 nodes, then Rb2 at 2.4 million and 8 million. The reproducible
position comes from the PGN immediately after 31…Na3. The diagram is
`5rk1/5pp1/3bp2p/2N5/1R1P4/n1B3P1/2P2P1P/6K1 w - - 4 32`.

The independent WDL reader found a draw in all 111 positions
after 91.gxh5 through 146.Kf5. The last pawn disappeared on
96…Kxh7. At 146…Kd3 the halfmove clock reached 100 and the
[runner](../../scripts/gauntlet.py) scored a fifty-move draw.
Resetting that counter would give White a tablebase win in the
final position. None of the 18 legal continuations could mate
or reset the clock. The fresh-clock result cannot be credited
as a win in the game.

## What changed

The [first proposal](PLAN.md) compared three ways to avoid unnecessary
work near the end of a search. A [pawn filter](pawns.rs) identifies pawns
that can capture or promote. A [legal move check](witness.rs) tries to
prove at least one legal move exists without listing every move. The
third build combined both.

Each variant passed Clippy and 77 Rust tests. [Move checks](checks.rs)
compared ordered tactical lists over 322,209 board visits per build.
All four binaries produced [the same lines](fixed.json) at 12,000 nodes
on 184 previously used opening positions. They also agreed at 100,000
nodes in every timing comparison, including the full PV and depth.

| Build | CPU time relative to firstpass | 95% paired interval | Positions faster |
| --- | ---: | ---: | ---: |
| Pawn filter | 1.038 | 0.954–1.130 | 12/24 |
| Legal move check | 1.023 | 0.935–1.128 | 11/24 |
| Both | 1.029 | 0.924–1.164 | 14/24 |
| Legal move check on separate games | 0.860 | 0.733–1.014 | 18/24 |

Lower is faster. [Selection](selection.json) used **384 requests**,
[confirmation](verdict.json) another **192**. Four rotations on CPU 6,
one active engine, 12 paired openings in each test. The intervals
resample paired openings 10,000 times, seed 3872. Timing varied enough
that every interval included 1. All variants missed the first 1%
requirement. The [selected build](parity.txt) passed native/WASM
comparison and perft. None of these changes entered the games.

### Capture history

The [second plan](CAPTURE.md) started again from firstpass. In a
completed narrow-window search, a capture that cuts off the search
earns a bonus. A failed capture gets half the penalty magnitude.
The [table](capture.rs) distinguishes side, moving piece, destination
and victim. It uses 7,680 bytes per search and saturates at ±4,096.
Promotions, responses to check and hypothetical passes do not update
it. The bonus modifies ordering within an exchange band. It does not
change static evaluation, depth limits or pruning rules.

Both [integration tests](capture_test.rs) failed before wiring in
the table and passed afterward. All 78 tests and Clippy passed.
[Native and WASM](history-parity.txt) agreed on 1,279 positions
at 10,000 nodes and passed perft to depth four. On the earlier
184 opening positions, [six choices changed](compare.json).
The candidate searched deeper on six and shallower on five.

## Stopping promotion

[Generation](promotion.py) screened 55,665,174 eligible diagrams.
Black has a king and a knight, bishop or rook. White has a king,
one pawn on the seventh rank and one on the fifth or sixth rank
on another file. Black moves. Neither king starts in check.
Require three or more legal moves, no conditional outcomes and
a single winning move or a single drawing move when every alternative
loses. These are legal synthetic positions. We did not reconstruct
histories from the initial position.

| Black piece | New puzzles | Legal moves rechecked | Firstpass emergency answers correct |
| --- | ---: | ---: | ---: |
| Knight | 2,255,790 | 25,107,270 | 1,217,643 |
| Bishop | 3,337,800 | 43,996,286 | 2,003,870 |
| Rook | 3,824,096 | 67,898,330 | 1,652,177 |
| **Total** | **9,417,686** | **137,001,886** | **4,873,690** |

There are [2,194,916 sole wins and 7,222,770 sole draws](keys.json).
The tuple of material and squares is strictly increasing within each
stream. A different placement under reflection counts separately.
[Side to move and pawn geometry](PUZZLES.md) separate this set from
the earlier sets. Adding 9,417,686 to the [prior 32,629,816](../firstpass/keys.json)
gives **42,047,502 distinct synthetic exercises**. Nodes, legal moves,
training rows, rejected positions, repeated tests and games add zero.

Fathom and Crownforge separately generated all moves. [Exact masks](masks.json)
matched origin, destination and win/draw/loss outcome. Both used the same
local tablebases and Fathom probes. A separate python-chess reader
checked 28,944 moves in a stratified sample of 2,084 diagrams.
The first preflight found the four promotion tables missing in the
smaller local directory. No positions were generated in that attempt.
All 16 file hashes passed in the complete firstpass directory.

### Where extra search helped

The [full scan](answers.json) compared fallback policies used if
the search cannot finish one iteration. The older policy solved
4,318,312 positions, firstpass solved 4,873,690. The [12,000-node
searches](outcomes.json) ran on the stratified sample only. Its
composition deliberately gives rare classes extra weight.

| Policy on the same 2,084 puzzles | Solved |
| --- | ---: |
| Firstpass emergency fallback | 911 |
| Firstpass search | 1,968 |
| Capture history search | 1,969 |

The [only changed answer](compare.json) found **1…Nf5+** instead
of 1…Kxg7. This saves a draw. The diagram is
`8/6P1/2P2k2/8/3K4/6n1/8/8 b - - 0 1`. One changed answer
does not establish a strength gain.

In rook endings, 73 of the original 116 misses needed a king move.
We [retried the first miss](deeper.json) in each of 11 affected
classes for capture history. Seven were solved at 120,000 nodes
and nine at 600,000. These were selected failures.

* In `5K2/3P4/8/5P2/5r2/3k4/8/8 b - - 0 1`, 1…Rd4 loses.
  At 2.4 million and 8 million nodes the engine found **1…Rxf5+**,
  the only draw.
* In `8/P7/8/2P5/5r2/8/6K1/3k4 b - - 0 1`, **1…Rf8** wins.
  The engine still chose 1…Ra4 at 8 million nodes, scoring it
  +357 cp for Black. The [tablebase trace](rooks.json) shows a draw
  after 1…Ra4 and throughout the 600,000-node continuation.
  After 2.Kf3 Rxa7, the remaining rook against one pawn is drawn.

### Testing the four-piece evaluation

The [separate follow-up](DRAW.md) changed one static score. In a
scratch diagnostic executable only, if the material was White's
king and pawn versus Black's king and rook, an unconditional draw
from the local WDL tables returned zero. The lookup could never
see the five-piece starting puzzle. No game engine used this probe.

| Test | Capture history | With four-piece draws recognized |
| --- | ---: | ---: |
| All sampled rook cases at 12,000 nodes | 664/768 | 674/768 |
| Five selected misses at 120,000 | 1/5 | 4/5 |
| Same five at 600,000 | 3/5 | 4/5 |
| Two persistent misses at 2.4 million | 1/2 | 2/2 |
| Same two at 8 million | 1/2 | 2/2 |

The [rechecked lines](diagnosis.json) give a specific reason to
improve draw evaluation. With four-piece draws recognized, the
search chose **1…Rf8** at both larger budgets and **1…Rxf5+**
as early as 600,000 nodes. On the full rook sample it changed 69
answers, gained 28 solutions and lost 18. The sample and selected
failures overlap. These extra probes cannot establish playing strength. A future independent test should measure
an original draw evaluator on fresh positions and audit those
18 regressions before considering integration.

## Reproduction and scope

[Commands and dependencies](REPRODUCE.md) reproduce the experimental
crates, fixed samples, game replays and diagnostics. The parent
predates the separate game-history change in [#284](https://github.com/eqqorin/grandmaster-academy/pull/284).
Both comparison binaries share that earlier behavior. The independent
game runner adjudicates from the real game history. These results do
not measure the current website build. Use the updated repetition
logic for a new baseline before drawing deployment conclusions.
