# Crownforge pressure evaluation trials

[Plan](PLAN.md) · [Reproduction](REPRODUCE.md) · [Build identities](builds.json) · [Replay totals](summary.json) · [Analysis](analysis.json)

**Keep the website on [build 368](https://github.com/eqqorin/grandmaster-academy/pull/285).**
The learned evaluator found better moves in some difficult middlegames.
The clocked test against 368 is inconclusive. A shallow tactical regression
and the cost of browser inference remain release concerns. Neither trial
established a general strength gain on equal time. No Stockfish code, model,
training set or game log belongs in the site bundle.

## Why the losses continue

Both of the two-second [normal start games](start.pgn) ended in checkmate.
The neural build lost as White on move 43 and as Black on move 30. In these
games the median completed depths were 11 and 20 plies for Crownforge and
Stockfish respectively. Nominal depths and node counts from two different
engines are not directly comparable.

[Reviewing both games](turns.json) exposed an example on move 15 as Black.
Crownforge took a pawn with 15...Bxb2. Stockfish replied 16.d6 and
Crownforge eventually lost to 30.Qg7#. At 1.5 million nodes per
forced move the reference scored 15...Bxb2 at −650 cp and 15...d6
at −162 cp, from Black's perspective. The 488 cp difference is a search
estimate. It does not establish a draw after the alternative.

[Re-running the exact 644,160-node decision](regression.json) reproduced
15...Bxb2 and a score of −11 cp. Its principal variation already included
16.d6 and matched the actual game for 11 consecutive plies. At the
twelfth it expected 21.Rc1. White actually played 21.Re1. A
[1.5-million-node check](forecast.json) scored the forecast board at
−719 cp and the actual board at −953 cp for Black. Crownforge severely
underestimated the danger even in the continuation it expected. Test
the evaluation and tactical search around those two leaf positions
before extending the entire root search.

In the White game, 18.Bc2 scored −666 cp and 18.Be2 scored −524 cp.
The deeper check judged both moves badly lost.

In the other [48 games](verified.json) an independent 300,000-node search
rescored the actual boards after moves 16, 20 and 24. Scores below use
Crownforge's perspective. The material count uses 1, 3, 3, 5 and 9.
A mate before a checkpoint counts as a loss there. There was one such game
at move 24. See [all evaluations](checkpoints.jsonl) and [totals](checkpoints.json).

| After move | Median cp | Material level or ahead | Down at least 150 cp | Both conditions |
|---|---:|---:|---:|---:|
| 16 | −132 | 38 | 23 | 17 |
| 20 | −361 | 29 | 38 | 24 |
| 24 | −516.5 | 21 | 42 | 17 |

Half the boards at move 20 looked fine by material yet had a disadvantage of
at least 150 cp. This also happened in the [previous release study](../diagnosis/README.md).
Opening and time controls vary between studies, so differences in
their medians cannot be credited to the new evaluation.

[Replaying 24 previously diagnosed errors](defenses.jsonl) at the original
node limits, the neural trial improved the forced-move Stockfish score eight
times and the smaller trial improved it nine times. All other scores were
unchanged. This sample deliberately selects earlier mistakes. Neither fixed
the two most persistent decisions as Black.

* In round 140, both still played 20...Rxf7. After 21.Rd8+ Bf8 neither
  expected 22.f5. The reference scored 20...Rxf7 at −656 cp and 20...Nd5
  at −241 cp. Even the better line was difficult.
* In round 144, both still castled queenside and expected White to castle.
  The reference found 14.Nb3. It scored 13...O-O-O at −391 cp and
  13...Ne7 at −53 cp.

On [32 fresh positions](fresh.jsonl), with both Crownforge engines searching
60,000 nodes and each distinct move checked separately at 200,000 nodes,
the neural choice improved nine scores, tied 17 and worsened six. The
mean gap to the best of the compared moves fell from 16.72 to 11.63 cp.
The median rose from 2.5 to 4.5 cp. These are estimates over the tested moves.

## Match record

Each paired comparison reversed colors. The timed reference used native
Stockfish 19, maximum skill 20, strength limiting off, one thread per
player, no pondering and equal requested time on the same logical CPU.
All 50 reference games ended in losses. There were no time forfeits,
score adjudications or artificial draws. A shared host also ran compilation,
generation and other tests concurrently. Some tasks shared CPU affinity
during the short-clock trials. Actual timing is recorded in the logs.
All 50 external games reported a completed search on every turn.

| Candidate | Opponent | Per move | W | D | L | Points |
|---|---|---:|---:|---:|---:|---:|
| Neural | [368 screen](net-parent.pgn) | 12k nodes | 46 | 22 | 28 | 57/96 |
| Neural | [368 replication](net-replication.pgn) | 12k nodes | 168 | 111 | 105 | 223.5/384 |
| Neural | [368 clock](net-clock.pgn) | 60 ms | 27 | 21 | 24 | 37.5/72 |
| Small | [368 screen](lite-parent.pgn) | 12k nodes | 39 | 29 | 28 | 53.5/96 |
| Small | [368 clock](lite-clock.pgn) | 50 ms | 20 | 15 | 13 | 27.5/48 |
| Neural | [Stockfish](net-external.pgn) | 150 ms | 0 | 0 | 16 | 0/16 |
| Neural | [Stockfish](net-longer.pgn) | 350 ms | 0 | 0 | 8 | 0/8 |
| Neural | [Stockfish from move one](start.pgn) | 2,000 ms | 0 | 0 | 2 | 0/2 |
| Small | [Stockfish](lite-external.pgn) | 150 ms | 0 | 0 | 16 | 0/16 |
| Small | [Stockfish](lite-longer.pgn) | 350 ms | 0 | 0 | 8 | 0/8 |

The fresh 192-pair replication scored 223.5/384 (58.20%).
Its one-sided 95% Hoeffding lower bound was 49.37%,
so it did not pass the fixed-node screen. The predeclared threshold was
226 points. This comparison fixes the number of nodes each side
can search. The independent equal-time run scored 37.5/72 (52.08%).
The different openings and clocks preclude attributing the entire
difference to speed.

The primary timed scores retain all games. At 60 ms the neural trial and
368 each had two moves with zero reported nodes. At 50 ms the small trial
had two and 368 had three. Dropping whole affected opening pairs only as a
sensitivity check gives 33/64 and 22.5/38 respectively. See [timing](clocks.json).
On [three repeats per affected turn](retry.json), all 27 searches
completed at least one ply. The exact cause of the original stalls is
unknown. Neither timed result supports a reliable clock advantage. The paired sign-flip
statistics are descriptive. The predeclared replication lower bound is
separate. No Elo estimate or automated model promotion follows from this run.

## Training and validation

[Prepare](prepare.py) reuses earlier Crownforge self-play positions and
offline reference labels with 1,200 or 2,600 nodes, retains both queens,
filters extreme labels and removes duplicates. [Input hashes](corpus.json)
cover the source files. The opening groups stay separated. The split is
28,469 training positions, 3,411 validation positions and 3,607 test
positions. The second trial followed inspection of the first test results,
so its evaluation on the same set is exploratory. Use its fresh games
to check transfer.

The [neural patch](net.patch) tracks geometric control while computing
mobility. It feeds 23 signals per side to eight shared clipped hidden
units. Subtract the two outputs, cap at ±110 cp and taper toward zero in
the endgame. A separate tempo term is fitted offline and omitted in the
engine. The [smaller patch](light.patch) uses 11 of these signals and a
±58 cp cap. Both are inactive when either side has no queen.

The [training code](fit.py) minimizes a robust residual using 0.8 times
the offline label as a target. The [linear fit](light.py) downweights
large residuals. The numerical scale is a modeling choice. All values
below are mean absolute differences from that scaled target, in cp.

| Test subset | Positions | 368 | Neural | Small |
|---|---:|---:|---:|---:|
| Entire test split | 3,607 | 116.85 | 113.06 | 113.34 |
| Reference score within ±150 cp | 2,215 | 54.02 | 58.00 | 52.93 |

[The inference audit](inference.json) checked all 35,487 integer outputs
per implementation against NumPy, cached versus uncached scores, and
315 reflected positions per build. No training-set or mirrored board
matched any of the 404 new opening endpoints. Exclude [development](development.pgn),
[followup](followup.pgn) and [replication](replication.pgn) in future studies,
including positions after ply 8 and 16.

## Tactical and browser checks

All puzzle rows below reuse the same 1,279 unique non-mate-in-one boards.
The quiet subset has 279 positions whose first move is neither check,
capture nor promotion. Counts measure agreement with the stored answer.

| Budget | 368 | Neural | Small | Quiet 368 | Quiet neural | Quiet small |
|---|---:|---:|---:|---:|---:|---:|
| 10k | 1,149 | 1,145 | 1,142 | 207 | 205 | 205 |
| 60k | 1,198 | 1,198 | untested | 237 | 239 | untested |

At 60k the neural trial recovered nine answers and lost nine others.
Browser WASM and native UCI agreed on all 1,279 searches at 10k, including
PV, depth, score, move and node count. See [compiler and parity checks](checks.json).

The [initial browser timing run](perf.json) used a single Node process
and the actual WebAssembly modules, with rotating order and one warm-up.
Median CPU time per node on the 32 openings rose 46.8% with the neural
trial and 3.8% with the small trial relative to 368. On the 48 tactical
boards, the respective increases were 24.8% and 5.5%.

The [packed arithmetic trial](packed.patch) computes four signed hidden
values in each 64-bit sum with bounds checked at compile time. In a
[second interleaved run](packed-perf.json) the opening overhead fell from
45.0% to 20.9% and the tactical overhead from 30.7% to 14.2%. These are
medians of per-position CPU ratios to 368 within that run. The packed
and original neural builds gave identical results on all timed boards
and matched the same native engine on 1,279 puzzles. Only the arithmetic
changed. No second set of match points is claimed. Timing on this host
is noisy and does not certify performance on every phone or computer.

The follow-up should retain both the deeper quiet improvements and the
shallow misses as regression cases. Trace when 14.Nb3 and 22.f5 first
enter the opponent variation, including the parent search window, reduction,
and cutoff. Use fresh openings to measure the cost of any change.
