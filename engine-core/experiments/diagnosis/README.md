# Why Crownforge 368 lost to Stockfish 19

[Plan](PLAN.md) · [Aggregate data](report.json) · [Individual games](verified.json) · [Reproduction](commands.md)

**The main deficit appeared in the middlegame.** Crownforge often
judged a deteriorating position as playable and expected weaker
replies than Stockfish could find. Search depth and positional evaluation
both warrant attention. These experiments cannot isolate their exact
shares of the loss rate. Keep [368](https://github.com/eqqorin/grandmaster-academy/pull/285)
live. The experimental changes failed to establish an improvement.

## When the games turned

A fresh 300,000-node Stockfish search evaluated the board after every
fourth full move in [24 previous losses](../exchanges/README.md). All
opening positions at move eight were within 43 centipawns of equal. Each
was played with both colors. A negative number favors Stockfish.
Material uses 1/3/3/5/9 for pawn, knight, bishop, rook and queen.

| After both players moved | Median score, cp | Down at least 100 cp | Equal or more material |
| --- | ---: | ---: | ---: |
| 8 | 0 | 0/24 | 23/24 |
| 12 | −54.5 | 6/24 | 18/24 |
| 16 | −204 | 15/24 | 20/24 |
| 20 | −411 | 19/24 | 13/24 |
| 24 | −477 | 24/24 | 13/24 |

[Board records](trace.jsonl). These are evaluation estimates, not
material counts or forced losses. A second test put both engines on
[identical boards with Crownforge to move](compare.jsonl) at five
checkpoints. It reproduced the 120 original choices and depths from
their recorded node counts. On the turn following move 16, Stockfish
judged 15 positions at least 100 cp worse for Crownforge. Crownforge
scored 11 of those at −50 cp or better. Different evaluation scales
can account for some of the numerical disagreement.

### What the browser and native engines actually use

The [binary check](network.json) found the exact 402,092-byte starter
network in both builds. The [build script](https://github.com/eqqorin/grandmaster-academy/blob/92412f5862a96fa187380917cc1b98ac3d91fd33/engine-core/build.rs)
identifies those weights. In
[Search::init_evaluation](https://github.com/eqqorin/grandmaster-academy/blob/92412f5862a96fa187380917cc1b98ac3d91fd33/engine-core/src/search.rs)
the starter network seeds ordering of quiet moves at the root. Regular
leaf scores use the [classical evaluator](https://github.com/eqqorin/grandmaster-academy/blob/92412f5862a96fa187380917cc1b98ac3d91fd33/engine-core/src/eval.rs)
with [seed weights](https://github.com/eqqorin/grandmaster-academy/blob/92412f5862a96fa187380917cc1b98ac3d91fd33/engine-core/src/params.rs).
Solved endings and rule checks have separate paths. Simply activating
the starter network for every leaf has no demonstrated benefit.

## Did more time help?

Build 368 played the same four fresh openings with colors reversed
at each budget, alternating which time control came first. The last
two games started from move one. Each used one thread on the same
CPU per game, maximum skill, strength limiting off and no pondering.
The shared machine introduced scheduling noise. The two engines had
equal requested times per move and no clock adjudication.

| Requested per move | W–D–L | Median ms, Crownforge / Stockfish | Median reported depth |
| --- | ---: | ---: | ---: |
| 150 ms | 0–0–8 | 150 / 158 | 8 / 14 |
| 1,000 ms | 0–0–8 | 969 / 1,009 | 10 / 18 |
| 2,000 ms, [standard start](start.pgn) | 0–0–2 | 1,970 / 2,012 | 12 / 20 |

Depth and node accounting differ between engines. They cannot be
converted directly to strength. In the [paired comparison](controls.jsonl),
the median score at move 16 improved from −348.5 to −125 cp with more
time, but by move 24 it was about −527 cp at both clocks. The
[standard-start games](standard-trace.jsonl) also deteriorated early.
All 18 games ended by checkmate. The four openings are too small a
sample for a general estimate of the effect of extra time.

[All 2,230 turns](chances.json) in the prior 24 and new 18 games were
checked. There was no mate in one, missed draw claim or move ending the
game in an immediate rule draw for Crownforge. This does not rule out
longer drawing lines. No available capture entered the newly supported
pawn endings. All five turns that began in those endings were already
lost. Across the 29 turns at four pieces or fewer, offline
[Syzygy tables](endings.json) showed 20 losses. The other nine positions
are covered by [mating trees](mates.json) whose [verifier](mates.py)
plays every legal defense from the actual game history.

## Which decisions were missed?

At 10,000 requested nodes, the engines chose the recorded first moves
on the following [existing exercises](themes.json). The reference
actually searched a median of 10,005 nodes, with a maximum of 10,033.
These are exact matches to a single recorded solution, so alternatives
can be penalized. There are no new puzzles in this study.

| First move | Build 368 | Stockfish 19 |
| --- | ---: | ---: |
| Check, including checking captures | 799 / 833 | 827 / 833 |
| Other capture | 143 / 167 | 162 / 167 |
| Quiet move | 207 / 279 | 270 / 279 |
| Total | 1,149 / 1,279 | 1,259 / 1,279 |

Quiet moves account for 63 of the 110 net difference. At 60,000 nodes,
368 [found 237 of 279](quiet.json), gaining 36 and losing six.
Turning off reductions for root moves at 10,000 nodes gave 216, with
17 gains and eight losses. Turning off all five tested shortcuts gave
200. This makes quiet attacks and defenses a useful training and
evaluation target. It does not justify turning pruning off globally.

For [24 selected early mistakes](horizon.jsonl), ten times the original
node budget yielded 14 better, eight unchanged and two worse assessed
moves at 200,000 reference nodes per forced choice. The five moves that
persisted across all three budgets are in [the report](report.json).
For example, after 13...O-O-O in round 144 the search still expected
14.Rc1. White could instead play 14.Nb3 and head for c5. The [deeper
check](../exchanges/recheck.json) preferred 13...Ne7 by 392 cp.

The [switch experiment](ablate.jsonl) reproduced the original choices,
then disabled one search shortcut at a time. Each comparison used the
same node budget and full history. The alternatives were scored at
200,000 Stockfish nodes each. The apparent benefit of removing shortcuts
from selected failures disappeared on [36 fresh positions](fresh.jsonl)
with 60,000 Crownforge nodes per decision.

| Change | Better / tied / worse on 24 errors | Better / tied / worse on 36 fresh boards |
| --- | ---: | ---: |
| No root move reductions | 8 / 14 / 2 | 3 / 25 / 8 |
| Disable all five filters | 10 / 14 / 0 | 4 / 26 / 6 |

## Performance and release decision

The [static score cache](speed.patch) gave identical answers, lines,
scores, depths and node counts in the [browser timing test](perf.json).
Aggregate CPU time rose 6.5% on the tactical sample and fell 14.4% on
the opening sample. Only 18 of 32 openings improved. Timing was noisy.
The trial [tied 368](speed-parent.pgn) with nine wins, 14 draws and
nine losses. It lost all 16 [150 ms games](speed-external.pgn) and all
eight [500 ms games](speed-longer.pgn) against Stockfish. A
[zero-depth move](stall.json) took 905 ms at a 150 ms budget in a
position Stockfish already scored about seven pawns down. No such
stall occurred in the 42 games of release 368. The cause of that stall
is undetermined.

The separate [compact move list](compact.patch) changed the reported
search result in [16 of 48 cases](compact-check.json), including one
different first move. It failed the requirement to preserve results.
The [switch build](probe.patch) is diagnostic only. All three went
through [separate Rust builds and Clippy](checks.log). None shipped.

The 74 new games comprise 18 with build 368 against Stockfish, 24 with
the cache trial against Stockfish and 32 internal games. Python chess
and chess.js checked 9,269 plies including opening moves. The
[40 games from the book](verified.json) and [two standard games](standard.json)
have separate manifests. Do not add the previously reviewed 24 games
to the new count. All 100 positions in [this book](development.pgn)
were used for play, timing or diagnostics. Exclude them from future
validation.
