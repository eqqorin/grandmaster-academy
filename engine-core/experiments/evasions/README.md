# Crownforge search efficiency and pin trial

[Website code](https://github.com/eqqorin/grandmaster-academy/commit/1d839dbf0e0fab502e30615edd070812830b672a)
· [Game records](matches.json) · [Draw](pins-external.pgn)
· [Normal start](start.pgn) · [Repeat](evasions-retest.pgn)

The website release improves short search latency. No win was
recorded against full native Stockfish 19. The website version
lost all twenty games, including the two additional tests below.
The separate pin trial drew once and lost seven games. No research
weights, pin term, reference engine or game logs ship with this change.

## Two follow-up pairs

With one second requested per move, both [normal-start games](start.pgn)
ended in checkmate. Crownforge lost as White on move 59 and as Black
on move 60. Both sides completed a search on every turn, with [median
times](standard.json) of 965 and 1,005 ms for Crownforge and Stockfish.

The [repeated opening](evasions-retest.pgn) from the draw gave
the website release two losses at 150 ms. As White the website build
played 9.Nd2 instead of the trial's 9.O-O and never reached the
13.Nd3 position. [Both games](followup-proof.json) are included in
the website total, with the repeated opening flagged separately.

A [review of the first sixteen decisions](openings.json) in each
one-second game flagged 16.Bxg8 and 10...Qe7. At one million nodes
per forced move Stockfish scored the bishop capture at −290 and
16.Re3 at −63 centipawns for White. At 2.4 million nodes Crownforge
still chose a poor alternative, 16.b3. As Black, 10...Qe7 scored
−230 against −84 for 10...c5. Both firstpass at the recorded budget
and the release at 2.4 million nodes found the pawn push.

## Browser performance

[PR 282](https://github.com/eqqorin/grandmaster-academy/pull/282)
reuses the private search table across requests. A new tag isolates
each search, and a full clear on wrap prevents old entries resurfacing.
Quiet root moves share the neural feature transform. Check evasions
are filtered after ordering. A move that cannot expose the king skips
one attack test. The activity evaluator uses a separate call per piece
type with the same scoring terms. The shared table protocol and
network weights are unchanged.

| Single worker | Searches per build | Prior total | New total | Change |
| --- | ---: | ---: | ---: | ---: |
| Node, 1,000 nodes | 576 | 1,181.57 ms | 952.99 ms | −19.35% |
| Chromium, 1,000 nodes | 384 | 635.6 ms | 540.6 ms | −14.95% |
| Node, 12,000 nodes | 576 | 9,566.39 ms | 8,625.85 ms | −9.83% |
| Chromium, 12,000 nodes | 384 | 4,212.3 ms | 4,295.2 ms | +1.97% |

[Node trials](speed.json) · [Independent Chromium sample](chromium.json)
· [Short CPU sample](finalcpu-1000.json) · [Long CPU sample](finalcpu-12000.json)

Each benchmark alternated the order of the two modules. The browser
test used the next 96 eligible positions after the 48 in the initial
screen. The test is local to this host and excludes downloads and UI.
The short median in Chromium fell from 1.5 to 1.3 ms. The longer median
rose from 11.6 to 12.3 ms and was also higher in all three Node runs.
A separate coarse Node thread CPU sample used 17.3% less time at 1,000
nodes and 12.9% more at 12,000 nodes. The data support a short-search
benefit only. The host had variable load and some very long pauses.
The four Node trials retain the original, recycled, ray and final
piece-specialized results, including failed intermediate timings.

## Correctness checks

The [native comparison](signatures.json) matched the previous website
release at all 1,297 positions for moves, full returned principal
variations, scores, node counts and depth. Both found 1,149 of the
1,279 tactical first moves at 10,000 nodes. The other 18 cases
replayed historic decisions with the actual game history. Browser and
native moves matched for all 1,279 tactics. Perft checks included the
starting position and Kiwipete. All 68 Rust and 36 JavaScript tests
in the focused runs passed. Clippy passed with warnings denied.
The [endgame test](endings.json) matched all 1,024 expected moves
at each of depths 1, 4 and 8. These are existing tests, not new puzzles.

[Browser checks](browser.log) covered 390 × 844 and 1,440 × 900.
The [worker check](smp.log) covered single and multiple threads,
unavailable shared memory and a failed shared module. The
[installed app check](upgrade.jsonl) loaded build 364, upgraded
to 365, then searched with the new module offline. Served and
cached bytes agreed at every step.

After the four CI workflows passed, the website served cache 365.
The [eight public file hashes](production.sha256) matched the merged
tree with and without a build query. The downloaded module passed
the 3,072 endgame checks, matched all 1,279 native tactical search
results and returned 197,281 nodes at perft depth four.

## Paired matches

The timed reference was native Stockfish 19 with its full network,
skill 20, strength limiting disabled, pondering off and a single
thread per side. Both engines in each timed reference match ran
serially on core 6. The host was shared. Requested move times were
UCI limits with no clock forfeits. The internal fixed-node trials
used four workers running one thread per engine. All scores are
from the candidate's perspective.

| Candidate | Opponent | Budget per move | Wins | Draws | Losses |
| --- | --- | ---: | ---: | ---: | ---: |
| [Website](smoke.log) | Prior website | 100 ms | 3 | 5 | 2 |
| [Website](evasions-parent.pgn) | Firstpass | 12,000 nodes | 19 | 11 | 18 |
| [Website](evasions-external.pgn) | Stockfish 19 | 150 ms | 0 | 0 | 16 |
| [Pin trial](pins-parent.pgn) | Firstpass | 12,000 nodes | 21 | 17 | 26 |
| [Pin trial](pins-external.pgn) | Stockfish 19 | 150 ms | 0 | 1 | 7 |

One draw in the ten-game website smoke test was a 312-ply cutoff.
All 136 [planned book games](matches.json) reached board results
and the website rules [replayed 19,867 plies](replay.json). In the
website games against Stockfish at 150 ms, median turn times were
151.2 and 159.4 ms. Median completed depths were 8 and 14, which
are engine-specific measurements. Crownforge reported zero nodes
twice in 746 turns, on 33.Qd3 in round 170 and 42.Ke2 in round 173.
Both games are included. Both engines reported positive search
depths on every turn in the pin trial against Stockfish.

[Reference verification](verified.json) · [Build hashes](builds.json)
· [Plan](PLAN.md) · [Reproduction](commands.md)

These are development samples with reversed colors. The 68 new
opening pairs used zero-based offsets 145 through 212. Together with
the [previous study](../initiative/longer) the development book is
used through offset 212. Reserve different openings for blind tests.
The smoke test, normal start and repeated opening are separate.
These samples cannot establish an Elo gain or superiority.

## Why the pin trial stays in research

[Adding a penalty](pins.md) for absolute pins to firstpass gained
seven tactical answers and lost eleven, finishing at 1,150 of 1,279
against 1,154. The [diagnostics](probe.json) show the trial repeated
11...b5 in the previous normal-start game while firstpass played
11...exd5. The trial also lost the internal comparison. Its full
native and WASM searches agreed across the tactical bank.

As White in [round 210](pins-external.pgn), the trial held a draw
after 134.Ba1 under the fifty-move rule. Both engines reported at
least depth five throughout the game. At move 13, the [same node
budget](draw.json) of 66,368 gave 13.Qd6 for firstpass and 13.Nd3
for both the pin trial and the website build. With one million nodes
per choice, [Stockfish](confirm.json) scored 13.Nd3 at +22 and
13.Qd6 at −441 centipawns after 13...Ne8. These estimates are from
White's perspective. The draw does not establish that the penalty
caused the result.

## Where deeper search helped

We [reviewed](diagnosis.json) the first twelve decisions after each
of the eight-move openings, selecting the largest apparent error per
website game against Stockfish at 40,000 nodes per search. Each
selected move and alternatives were rechecked at 600,000 nodes each.
All sixteen moves were reproduced using game histories and recorded
node counts. [Repeating the searches](budget.json) at increased
node limits gave the following numbers of choices at least 100 or 200
centipawns behind the deeper reference choice. Mate scores use a
sentinel and count as large errors. These are selected errors, not
an unbiased sample.

| Search budget | Gap ≥100 | Gap ≥200 |
| ---: | ---: | ---: |
| 1× | 9 | 5 |
| 1.5× | 8 | 4 |
| 2× | 7 | 2 |
| 3× | 6 | 2 |
| 4× | 4 | 0 |
| 6× | 3 | 0 |
| 10× | 3 | 0 |

In round 171, 18...cxd4 allowed 19.Nb5. At 44,352 nodes Crownforge
chose 18...Qb7 and kept an approximately equal position. In round
177 the rook grab 15.Rxb7 allowed 15...Nb6. At four times the
recorded budget it chose 15.Nf3. Three errors remained above 100
centipawns even at ten times the nodes. Investigate early pruning
and move ordering on those positions and test changes on fresh
games at the original clock. Simply raising the time limit would
change the comparison.
