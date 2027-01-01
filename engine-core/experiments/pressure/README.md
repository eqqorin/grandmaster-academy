# A compact learned correction for positions with both queens

**Keep the default engine.** The four-unit model scored 23.5/40 against
the integrated control at equal nodes and lost all 24 games to full
native Stockfish 19. It regressed at the shallow puzzle budget and
failed the clock reliability check once. No website or default engine
change is included.

[Training plan](PLAN.md) · [Registered game schedule](https://github.com/eqqorin/grandmaster-academy/commit/aad90891197aa1ecc507630ec1758f3c5b3eef3d) · [Fixed-turn protocol](https://github.com/eqqorin/grandmaster-academy/commit/cdaf71a2b115f4219049bf8eb1f5c991c8f01409) · [Reproduce](REPRODUCE.md)

## Paired games

| Opponent | Budget each per move | Opening pairs | Wins | Draws | Losses |
| --- | --- | ---: | ---: | ---: | ---: |
| [Stockfish 19](pressure-external.pgn) | 150 ms | 12 | 0 | 0 | 24 |
| [Crownforge control](pressure-parent.pgn) | 24,000 nodes | 20 | 15 | 17 | 8 |

[Both schedules](matches.json) completed in full. Each pair used the
same opening with reversed colors. Against the full native reference
both engines used CPU 6, one thread each, no pondering, maximum skill
and no strength limit. All external games ended by checkmate.
The internal match used two games concurrently. The new model
[won 10 pairs, tied seven and lost three](paired.json). The exploratory
two-sided sign test over the 13 untied pairs gave p = 0.0923.
We did not measure equal-time performance in this internal match.

The [first different move](differences.json) in each of the 20 pairs
favored the model in eight cases and the control in twelve at each
reference budget. Median score changes were −14.5 cp at 60,000 nodes
and −12 cp at 240,000. Three gains and five regressions reached at
least 30 cp at both budgets. The two builds each matched the
unrestricted reference choice three times. A positive game score
on these openings is insufficient to promote the model.

[Independent PGN replay](replay.json) covered 8,574 plies including
the openings. The [main research ledger](all-external.json) covers
44 series with 400 paired openings and **0 wins, 3 draws, 797 losses**
against native Stockfish. Budgets and builds vary. The separate
[kingnet archive](../rookwins/uncover/overlap.json) is excluded.
We found no authorized offline Torch executable. All tactics
and learning examples were reused. The total remains **50,735,783**
distinct synthetic exercises.

The [fresh book](development.pgn) contains 64 synthetic eight-move
openings from 213 attempts. Both balance checks required scores
within ±35 cp. The final estimates range from −34 to +33 cp. We
excluded 20 prior books, including the three kingnet books, with
color and file reflections at plies 8 and 16. The [book audit](book.json)
contains all accepted lines and source hashes. Offsets 0–11 went
to the external match, 12–31 to the control. Next unused offset 32.

## Missed search

In round nine 29.Qa3 returned after 425.22 ms with no search.
[Four fresh searches](delay.json) from 12,000 through 2.4 million nodes
all chose 29.Nd3. Stockfish also chose Nd3. Its restricted searches
gave −711 cp for Nd3 and −1,009 cp for Qa3. Both left White in severe
trouble. The log cannot identify the reason for the stall. Keep
the loss and the failed check. Across this run 30 of 1,124
Crownforge turns and 34 of 1,136 reference turns took at least
twice the requested time. The [cumulative reliability log](cumulative.json)
contains 17 unsearched Crownforge turns in 28,177 recorded decisions.

## What changed

The [offline trainer](fit.py) learns a correction to Crownforge's
classical evaluation. Both colors share four clipped hidden units.
The forward pass rounds the weights, biases and output coefficients
during training. The two outputs are subtracted, capped at ±80 cp
and tapered with the material phase. The engine omits the fitted
tempo term and applies the model only during search with both queens.
The [integer evaluator](four.rs) packs four bounded partial sums
into a 64-bit word. A compile-time bound prevents carries between
16-bit lanes. Tests compare against scalar calculations.

[Existing Crownforge self-play labels](corpus.json) supplied 28,469
training, 3,411 validation and 3,607 test positions. We reused the
[earlier study's](https://github.com/eqqorin/grandmaster-academy/tree/ce4ad518b31d655e5179b7bc55e16f93160ecd29/engine-core/experiments/kingnet)
split and training target of 0.8 times the offline evaluation.
The earlier study saw aggregate test results. This is a development
comparison. Of four variants, the [validation rule](fit.json) selected
17 features and double weight on near-equal positions. No puzzle
answers or clock-game results selected the model.

| Mean absolute error in cp | Positions | Classical | Four units |
| --- | ---: | ---: | ---: |
| Test split | 3,607 | 116.85 | 112.78 |
| Within ±150 cp before scaling | 2,215 | 54.02 | 52.96 |

All [35,487 corrections](inference.json) matched NumPy. The audit
also checked 366 color reflections, repeated access to the pawn
cache, two positions without both queens and zero overlap with
128 opening diagrams. All 74 Rust tests passed, Clippy reported no
warnings and native and browser builds agreed on 1,279 searches
at 10,000 nodes with depth-four perft of 197,281.

## What still went wrong

At the original 644,160 nodes both the [control](parent-regression.json)
and [compact model](regression.json) still chose 15…Bxb2 and missed
15…d6. The compact model expected 16.Nbc3 instead of the actual 16.d6.

At [three fixed decisions per external game](checkpoints.json) the
reference estimated a deficit of 150 cp or more 25 times. In 19 of
those cases Crownforge was even or ahead in material. A fresh search
with the compact model returned a non-negative score in six. The
control and trial changed moves on 12 of 72 boards. The reference
preferred the new move six times and the control six times. These
checks used full history, 150,000 nodes per Crownforge build and
240,000 reference nodes per option. The observations within games
are correlated.

| Crownforge turn after the opening | Positions | Behind by ≥150 cp | Also level or ahead in material |
| ---: | ---: | ---: | ---: |
| 4 | 24 | 2 | 2 |
| 8 | 24 | 7 | 7 |
| 12 | 24 | 16 | 10 |

[At 2.4 million nodes](horizon.json), the compact model still returned
a non-negative score on five of the six disagreements. Stockfish
still scored all six below −150 cp. For instance in round six,
at ply 40, both engines chose 20…Kg8 but scored it +204 and −168 cp
respectively. The [raw lines](deeper.json) include a separate
240,000-node reference search after the first eight plies predicted
by the original compact search. Those predictions left the moving
side ahead twice and close to level once according to the reference.
Check the opponent's replies as well as the final evaluation.
These six positions were selected after seeing the results.

## Tactics

The [same 1,279 exercises](bank.json) exclude mates in one. Quiet
moves account for 279. Gains and losses are changes against the
control on the same puzzle at the same node count.

| Nodes per position | Control | Compact | Gained | Lost | Quiet control | Quiet compact |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10,000 | 1,149 | 1,146 | 9 | 12 | 207 | 206 |
| 60,000 | 1,198 | 1,198 | 7 | 7 | 237 | 236 |

The [seven follow-ups](positions.json) cover every puzzle where
correctness differed at both budgets and three prior regression
cases. The unrestricted reference agreed with all seven keys.
The two persistent losses were pins. On 00p5I the trial played f4
and h5 at the first two budgets. On 03tkj it played Qg3 twice.
Both recovered at 240,000 nodes and held at 1.2 million.
The skewer on 04TQD improved at both early budgets.
On 0BNSS, even the deeper answer changed again with the node count.

| ID | Key | Score of key | Other move | Score of other move |
| --- | --- | ---: | --- | ---: |
| 00p5I | Rxe6 | +543 | h5 | −348 |
| 03tkj | Bg5 | +572 | Qg3 | 0 |
| 04TQD | Rh3 | +739 | Rg4 | −553 |
| 0BNSS | f6+ | +414 | Be4 | −56 |

Scores are in centipawns from [separate 480,000-node searches](probes.json)
with a single allowed move. All of these are repeated diagnostics.

The [short mate review](tactics.json) found no missed Crownforge
mate in one or two on 1,124 turns against Stockfish. Twice there
was a way to avoid conceding mate in two. Neither defense saved
the game in the [longer reference searches](defend.json). In round
five Stockfish reported mate in five after 27…Nf5 and mate in two
after 27…Qb7. In round seven it reported mate in four after 71…Qg6
and mate in two after 71…Qh7.

## Browser cost

A [second implementation](fuse.py) accumulates only the selected
features directly. It produced [the same corrections](fused.json)
on all 35,487 positions. Both compiled models passed the
[tests and parity checks](checks.json). The fused version was
a timing experiment only. It played no additional games.

We compared three browser modules in rotating order using Node on
CPU 3. Each of 32 earlier opening positions and 48 tactical
positions had one warm-up and six measured searches per build.
The two model implementations agreed on moves, scores, node counts,
depths and principal variations. For each position, divide total
CPU microseconds by total nodes for each engine, then take the
median of the position-wise ratios. The three ratios are independent
medians.

| [Isolated CPU run](isolated.json) | Compact / control | Fused / control | Fused / compact |
| --- | ---: | ---: | ---: |
| Openings, 32,000 nodes | 1.188 | 1.109 | 0.954 |
| Tactics, 12,000 nodes | 1.182 | 1.044 | 0.942 |

The fused version used less CPU per node than the compact
implementation in the isolated run. Both still cost more than
the control. These timings are noisy. The [preliminary comparison](perf.json)
with the older eight-unit implementation used three rounds. Two
later [timing](speed.json) [runs](overlap.json) overlapped when
a retry started before the first had finished. We retained both
records and excluded them from the table. We repeated the timing
alone after the other jobs finished. No games were repeated.

## Next test

The [reply analysis](replies/README.md) confirmed four quiet threats
where fresh searches from the opponent’s side also fell short.
Test these themes on independent positions. Track the two pin losses
at the existing node budgets, test against fresh positions, and
include equal-clock internal games. The current match and repeated
diagnostics are insufficient for a release.
