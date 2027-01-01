# Quiet move evaluation and playing strength

**Reject these weights.** Crownforge estimated scores more accurately
but made worse choices against its predecessor. Keep the
[firstpass build](../firstpass/README.md) as the research baseline.

| Opponent | Wins | Draws | Losses | Score |
| --- | ---: | ---: | ---: | ---: |
| [Native Stockfish 19](quietpairs-external.pgn) | 0 | 0 | 24 | 0 / 24 |
| [Previous Crownforge](quietpairs-parent.pgn) | 8 | 9 | 23 | 12.5 / 40 |

We finished both colors of all 32 [scheduled openings](MATCH.md).
The internal comparison used 24,000 nodes per move for each build.
The candidate won four opening pairs, tied three and lost thirteen.
The [two-sided sign test](paired.json) on the 17 decisive pairs gives
p = 0.049. This is a small exploratory comparison in a series of tests.

Stockfish won every game by checkmate with skill 20, strength limiting
off, the original network and pondering off. Both engines had one
thread on the same CPU core and 150 ms requested per move. The
[driver](cumulative.json) measured medians of 145.15 ms for Crownforge
and 152.25 ms for Stockfish. Each engine took at least twice the
requested time once. All 1,013 Crownforge turns completed a search.
The [other build](quietpairs-parent.jsonl) also completed every turn
in the fixed-node games.

The machine disconnected after three pairs had been saved. The prior
process was gone. We verified the saved header, binaries and driver,
then [resumed](resume.py) at offset 27. Each pair uses fresh processes.
The first 22,681 bytes of the external log are unchanged. The
[recovery audit](prefix.py) reconstructs the [original checksums](recovery.json)
of the prefix and continuation files. Any unflushed part of an interrupted
pair was unavailable. No pair was counted twice.

[Python replay](matches.json) and [independent JavaScript replay](replay.json)
verified the 64 games and 8,452 plies. The [full recount](all-external.json)
covers 608 development games against Stockfish 19 across builds on
304 paired openings, with **0 wins, 2 draws and 606 losses**. Of those,
444 games have detailed timing logs with 15 unsearched Crownforge turns
among 19,321 moves. The next unused [opening offset](../rookrace/development.pgn)
is 56. No offline Torch binary was available. No rating, promotion or
deployment follows from these games.

## What was tested

The [study plan](https://github.com/eqqorin/grandmaster-academy/commit/47234ffe256604ceb11b20b6c1a2ee714f5c092b)
fixed the sampling, fitting objective and match schedule before training.
The [locked build](https://github.com/eqqorin/grandmaster-academy/commit/569fbfeb8734669d1ec1160d03b3f25846124fe7)
includes the fitted weights, validation and test results, the earlier
decision replay, checks and [match settings](MATCH.md) before any game.
This is a private search experiment. The live engine and public analysis
interface are unchanged.

The earlier pilots on [king shelter](../firstpass/stopper/README.md)
and [root reductions](../firstpass/window/README.md) did not recover
9...h5. Neither is in this build. The present trial changes how search
scores quiet positions by fitting the existing tapered piece-square,
mobility, pawn, king-safety and other positional terms. It keeps
material values, search rules, time handling and threat code fixed.
No external evaluator runs inside Crownforge.

### Data and model

* [Sampling](sampling.json) replayed 1,904 internal games, 1,729 unique,
  from 56 frozen files. Each of 27,530 decisions compares the actual
  quiet move with a deterministic legal alternative. Color reversal
  with vertical flip and file reflection are included in deduplication.
  There are 55,060 distinct child placements. None of the [32 match
  starts](overlap.json) shared an opening group or appeared among the
  82,590 parent and child placements.
* An [offline teacher](labels.json) searched 143,228,653 nodes with
  2,600 nodes requested per child. We excluded 14,518 pairs with
  tactical first replies and 4,041 pairs with scores outside the
  allowed range. Of 8,971 remaining pairs, 7,070 trained the fit, 864
  chose its regularization and scale and 1,037 tested the locked
  result. All three sets have disjoint eight-ply opening groups.
* [Selection](selection.json) chose ridge 64 and full gain from twelve
  alternatives by validation error. The fit changes 347 middlegame and
  356 endgame integer entries. Endgame weights contribute to blended
  positions. The new values only apply in search with at least six
  phase units and six pawns. All 17,942 retained evaluations matched
  [independent integer inference](comparison.json) including signed
  rounding and unchanged additive terms.

These are approximate scores for internal training. They add **zero**
distinct puzzles. The [verified synthetic total](../firstpass/keys.json)
remains **32,629,816**. The same positions are reused in the following
checks, and no player data enters this study.

### Scoring and choosing a move

The fitted objective is mean squared error on the two child evaluations
plus squared error on their difference. A clear preference separates
the two teacher evaluations by at least 30 centipawns. Exact ties count
separately. Each row compares the same examples in both builds.

| Test | Previous | Trial |
| --- | ---: | ---: |
| [Held-out objective](comparison.json), lower is better | 47,011 | 41,485 |
| Mean absolute error in cp | 123.91 | 113.67 |
| Correct order on 698 clear pairs | 525 | 518 |
| Reversed order / tied | 166 / 7 | 176 / 4 |
| [Deeper objective](stability.json), 242 pairs | 66,491 | 59,051 |
| Correct order on 170 clear pairs | 125 | 124 |
| [After 24,000 nodes per child](ordering.json), same clear pairs | 143 | 137 |
| Average cost of wrong preference in cp, all 242 pairs | 11.98 | 13.09 |

The overall held-out loss fell 11.76%. With equal weighting per
opening group, 62 improved and 20 regressed. The 95% interval for
the average change across groups was −8,031 to −4,256 squared cp
under 10,000 group resamples.

The [deeper check](deep.json) requested 150,000 nodes per child
for a hash-selected sample of up to three pairs per test group. All
484 positions were retained. Loss fell 11.19% but move ordering also
slipped here. In an exploratory [search comparison](searched.json)
of those same pairs, choosing the worse move costs the reference
gap and a tie costs half. There were 17 improvements and 21
regressions. The 95% interval for equal-group mean cost change was
−2.23 to +4.43 cp. It includes zero. Searching the children separately
does not measure full root move selection.

### Correctness and failed builds

The first cache fixture failed to distinguish the two modes. A lone
white pawn on e5 exposed reuse of an ordinary score during search
with a deliberately exaggerated isolated-pawn coefficient. Tagging
the cached value with the active weight set fixed the mismatch.

Applying the trained values without a material restriction failed
the existing pawn-ending test, returning 28 in place of 15. The
[material check](region.rs) restores the previous evaluation outside
the training range. A new test crosses the boundary with the same
pawn key. The original test and the fitted weights were unchanged.

The [candidate](build.json) passed all 77 Rust tests, including both
perft suites, and Clippy with warnings denied. The native and WASM
builds agreed on all 1,279 checks at 10,000 nodes. Browser perft
passed at depth four.

### Earlier opening decisions

The [48 decisions](diagnostic.json) were replayed from their full game
histories. We kept the previous reference lines and scored only the
21 new alternatives. The gap compares the forced scores of the
reference choice and the engine choice at 300,000 nodes. Separate
searches can give a negative gap. A lower sum is favorable.

| Crownforge nodes | [Previous sum](../firstpass/opening.json) | [Trial sum](gaps.json) | Improved | Worse | Gaps ≥75 cp, previous / trial |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 12,000 | 1,005 | 828 | 11 | 9 | 3 / 1 |
| 150,000 | 1,026 | 969 | 12 | 9 | 4 / 3 |
| 600,000 | 772 | 950 | 11 | 12 | 2 / 4 |

At 600,000 nodes, 9...Nbd7 improved on the previous 9...Bg4 in
round 14. A [2.4 million node recheck](recheck.json) of every changed
choice involving a gap or change of 75 cp or more removed this gain.
Both builds now chose 9...Nbd7. The reference preferred 9...h5 by
100 cp. In round 18 the trial stuck with 9.Qb3 and missed 9.g4 by
156 cp. In round 23 the reference changed its preference to 10.Be3,
which the parent chose. The trial's 10.Qd1 trailed by 49 cp.
The [recheck](confirm.json) keeps the full set of scores and variations,
including reused lines from the [earlier study](../firstpass/deep.json).

## Where the new losses began

A [short-mate scan](tactics.json) found no forced mate in one or two
for Crownforge on any of its 1,013 turns. On the 48 turns after which
Stockfish could force mate in one or two, no legal move avoided that
horizon. This says nothing about longer combinations.

The [opening review](early.json) screened the first ten Crownforge
decisions in each of 24 games at 24,000 reference nodes. We selected
the largest estimated gap per game, then used forced searches at
240,000 nodes on the original choices and alternatives. The resulting
24 positions are selected for suspected errors. The numbers below
do not estimate a general error rate.

| [Crownforge budget](slips.json) | Better than played | Equal score | Worse | Still ≥100 cp behind |
| ---: | ---: | ---: | ---: | ---: |
| 150,000 | 4 | 20 | 0 | 9 |
| 600,000 | 8 | 13 | 3 | 6 |
| 2,400,000 | 13 | 11 | 0 | 5 |

At 240,000 nodes, ten decisions had a gap of at least 100 cp on
the played move or the deepest retry. A [tenfold recheck](revisit.json)
of every one of those decisions gave [eight large gaps](confirmed.json)
for the played moves. With both Crownforge builds also at 2.4 million
nodes, the candidate retained three and the parent retained two.
Only those ten cases had this extra reference search.

In round 30, Black used 89,024 nodes and reached depth eight. After
**11...O-O-O? 12.Nb5**, the white knight threatened the newly
castled king's position. The reference line continues
12...Bh6 13.Bxa7 Qc6 14.Bd4 dxc4 15.Na7+. At 2.4 million nodes the
forced score was −485 cp for castling versus −119 cp for **11...Nxe3**,
both from Black's perspective. Both engines under development found
the capture at the larger budget. A better defense still leaves Black
worse in this analysis.

The next search experiment should check when the knight jump first
enters the principal variation after castling. Test the other nine
positions as controls. The deeper results suggest investigating this
specific search failure before investing in a larger fit to the same
static target. These games remain a diagnostic sample.

## Reproduction and scope

Use the [reproduction guide](REPRODUCE.md) for the frozen experiment.
The [manifest](screen.json) covers 52 files. After the games, we ran
these additional checks from the same environment.

```bash
python3 "$E/prefix.py"
python3 "$E/confirm.py" --audit | cmp - "$E/recheck.json"
python3 "$E/early.py" --audit | cmp - "$E/slips.json"
python3 "$E/revisit.py" --audit | cmp - "$E/confirmed.json"
```

To regenerate the extra analysis with the exact binaries, run
the following separately from timed games.

```bash
python3 "$E/confirm.py" "$P/target/release/uci" "$W/trial/target/release/uci" "$REF" | cmp - "$E/confirm.json"
python3 "$E/early.py" "$W/trial/target/release/uci" "$REF" | cmp - "$E/early.json"
python3 "$E/revisit.py" "$P/target/release/uci" "$REF" | cmp - "$E/revisit.json"
```

The original driver invocation in the guide was interrupted. Its
continuation used the following command once. Replaying the complete
archived files does not require this step.

```bash
python3 "$E/resume.py" "$W/games" "$W/resumed" "$REF" "$W/trial/target/release/uci" "$P/target/release/uci"
```
