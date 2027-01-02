# Quiescence leaf calibration

**Keep firstpass as the research control.** Fitting the endpoints of
forcing lines reduced held-out error, with no clear move-choice or
match gain. Keep these weights in the experiment only. The live site
and its engine are unchanged.

## Paired games

The [pregame commit](https://github.com/eqqorin/grandmaster-academy/commit/91845ae4779f8ae640acc741dbdde1de72bb8ad8)
fixed both [schedules](MATCH.md) and [binary identities](screen.json).
The [move logs](matches.json) and [independent replay](replay.json)
cover all 9,021 plies. No games or openings were removed.

| Opponent | W | D | L | Points | Pair wins, ties, losses |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Stockfish 19](leaves-external.pgn) | 0 | 0 | 24 | 0/24 | 0, 0, 12 |
| [Firstpass](leaves-parent.pgn) | 12 | 13 | 15 | 18.5/40 | 8, 3, 9 |

Stockfish won all 24 by checkmate. Both engines ran sequentially on
CPU 6 at one thread with 150 ms requested per move. [Verification](verified.json)
confirms native Stockfish 19 at maximum skill with the full network,
strength limiting and pondering off. [Median elapsed times](cumulative.json)
were 145.51 ms for Crownforge and 152.72 ms for Stockfish. Eight Stockfish
turns reached twice the budget. No Crownforge turn did. All 1,091
[Crownforge searches](stages.json) completed at least one iteration.

The internal comparison used 24,000 nodes per move each. The
[two-sided paired sign test](paired.json) gives p = 1, with 17
decisive pairs. The lower point score alone cannot establish a regression.

## What changed

After a quiet move the opponent can still force exchanges. This trial
adjusts weights at the position where Crownforge actually stops calculating
those exchanges and evaluates the board. The [search trace](probe.rs) follows
the original principal variation. [TDLeaf](https://arxiv.org/abs/cs/9901001)
motivated using search endpoints. The [fit](model.py) uses supervised
errors against saved scores, with no temporal-difference updates.

The [plan](https://github.com/eqqorin/grandmaster-academy/commit/82cc136df5d769e6be44073aefb50dd8623a32b5)
predates fitting. We reused all 55,060 child positions from internal
synthetic games and their 2,600-node teacher labels. The [sample](sample.json)
contains 23,489 pairs after 4,041 exclusions for missing or out-of-range
scores. Of 46,978 retained children, 17,982 needed at least one move to
reach their evaluation point. Only 18 endpoints repeated under the
mirror and color key. No canonical position was shared across splits,
and the reserved opening filter found no intersections.

The [lock](https://github.com/eqqorin/grandmaster-academy/commit/b59f4abcae5b6659b4e80bfba9586a0c1e47c662)
fixes all 28 tapered terms across both phases after six validation
comparisons. Material, piece-square tables, threat offsets and search
parameters are unchanged. The chosen ridge was 512 with full gain.
The Rust probe exactly reproduced all 46,978 frozen predictions.
Once the candidate could choose its own lines, 156 of the 5,348 held-out
lines changed. Rankings changed on 71 of the 2,674 test pairs.

| Held-out measurement | Firstpass | Retuned, fresh lines |
| --- | ---: | ---: |
| Mean robust loss | 35,731.44 | 34,979.50 |
| Mean absolute error per position, cp | 144.38 | 142.35 |
| Mean absolute error in the gap, cp | 145.12 | 142.75 |
| Agreement on 2,193 clear decisions | 87.25% | 87.16% |

The [10,000 opening-group resamples](assessment.json) give a descriptive
95% interval of −913 to −594 for the loss change and −0.59 to +0.40
percentage points for the agreement change. Ties receive half credit.
The lower error did not translate into a clear improvement in picking
the better move. These 82 test opening groups belong to a reused
development corpus. They cannot establish an independent strength gain.

The two-mode cache test detected contamination with the sentinel
weights, then passed with separate cache entries. Five Python tests,
[76 Rust tests and Clippy](build.json) passed. Native and WASM
matched on [1,279 positions and depth-four perft](parity.txt).
[Reproduction steps](REPRODUCE.md) include the checks and binary pins.

## First move where the versions disagree

Each of the 20 openings led to a different move at some point in
the two internal games. We recorded this [diagnostic](https://github.com/eqqorin/grandmaster-academy/commit/817f7674d15e88e995aa03e2447f9b0cf50ea503)
after external play began, before internal play. We preserved the
full position history and tested each played move separately with
the native reference. An unrestricted reference search picked the
candidate move four times and the parent move six times.

| Reference budget per move | Candidate better | Equal | Parent better | Median change |
| --- | ---: | ---: | ---: | ---: |
| 200,000 nodes | 6 | 1 | 13 | −14.5 cp |
| 1,200,000 nodes | 8 | 0 | 12 | −11.5 cp |

In [three cases](differences.json) the candidate gained 30 cp or more
at both budgets. Four lost at least 30 cp at both. For example, at
offset 139, 9.Qa4 scored 159 cp below 9.O-O at the larger budget.
At offset 151, 9...Bf5 gained 86 cp against 9...g4. The [saved
variations](splits.json) cover all pairs regardless of the outcome.

## How much did deeper search recover?

After reviewing these results, we [repeated the seven largest consistent
differences](choices.json) at four budgets with both builds. All 14
original choices matched at 24,000 nodes. At 2.4 million nodes the
candidate changed the four worse moves and retained all three better
ones. The table compares candidate choices with the original parent
move using the same 1.2 million node reference probes. Positive scores
favor the player choosing the move.

| Offset | Candidate at 24k | Candidate at 2.4M | Original parent |
| --- | --- | --- | --- |
| 136 | dxe5 (−75) | O-O (−6) | O-O (−6) |
| 138 | Ne5 (−43) | g3 (−7) | g3 (−7) |
| 139 | Qa4 (−152) | Qb3 (−96) | O-O (+7) |
| 142 | Bd6 (−87) | c5 (−56) | dxe4 (+16) |

The [additional probes](extra.json) show why changing moves is
insufficient. Both versions chose 9.Qb3 at the higher budget in
opening 139. It gained 56 cp over 9.Qa4 but still gave up 103 cp
relative to castling. At offset 142 the candidate found 9...dxe4
at 600,000 nodes and abandoned it at 2.4 million. These two positions
are useful for studying instability across search depths. The seven
selected examples cannot measure overall strength.

## Archive

The [recount](all-external.json) across 39 series and two native
Stockfish 19 builds gives **0 wins, 2 draws and 678 losses** over
340 pairs. Across the 516 games with per-turn records, 15 of 22,521
Crownforge turns had no completed search. This combines different
Crownforge versions and budgets. It gives no rating estimate.

The distinct validated synthetic puzzle count remains **32,629,816**.
Reused child positions, endpoints, variations, nodes and games add
zero new puzzles. The next unused [opening](../rookrace/development.pgn)
is offset **152**. No authorized offline Torch executable was available.
