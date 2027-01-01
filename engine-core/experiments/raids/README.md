# Queen capture extension

**Do not promote this rule.** It improved one selected example, but
the [independent games](matches.json) produced no win or draw against
Stockfish 19 and no clear advantage over firstpass. Keep firstpass as
the research control. The website and its released engine are unchanged.

## Games

[Before play](https://github.com/eqqorin/grandmaster-academy/commit/9524c026744023b95cedfb829cf6d2d62ed83244),
we recorded the [binary identities](screen.json), opening offsets and
[settings](MATCH.md). All 32 new openings were played both ways.
[Independent replay](replay.json) checked 8,671 plies against the game
logs. No game was discarded.

| Opponent | Wins | Draws | Losses | Points | Pairs won, tied, lost |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Native Stockfish 19](raids-external.pgn) | 0 | 0 | 24 | 0/24 | 0, 0, 12 |
| [Firstpass](raids-parent.pgn) | 11 | 16 | 13 | 19/40 | 0, 19, 1 |

Stockfish checkmated the candidate in all 24 games. It ran with
[Skill Level 20 and strength limiting off](verified.json). Both
engines used CPU 6, one search thread each and 150 ms requested per
move. Pondering was disabled. Crownforge completed all 1,022 searches.
Median wall times were 150.36 ms for Crownforge and 158.97 ms for
Stockfish. [Timing records](cumulative.json) retain all 16 and 17
turns respectively that took at least twice the requested time.

The internal match used 24,000 nodes per turn. The [paired sign
test](paired.json) has only one non-tied pair, two-sided p = 1.
[Round 110](split.json) was the only pair whose move sequences
diverged. Both games reached the same position after White's twentieth
move. The trial's extra search applied to 20...Qxa2, but both
builds chose a bishop move. The trial preferred 20...Bxf3 and the
parent 20...Be4. With 2.4 million nodes per forced move, the
reference scored those moves −537 and −479 cp from Black's side.
Black was already in trouble. This does not show that the first
different move alone determined either game.

## How often it mattered

[Postgame analysis](impact.json) counted legal opportunities. An
opportunity need not lead to an extension inside a completed iteration.
Of 1,022 external turns, 76 in 16 games had an eligible move. The
trial played one on four turns. In the internal match 124 of 2,795
trial turns had an eligible move and eight were played.

Using the original full histories and node counts, the trial repeated
the recorded depth and move on all 76 eligible external turns. The
control differed on just three. The diagnostic scored each game's first
disagreement by forcing both moves separately at 2.4 million reference
nodes. All three differences were in different games.

| External game | Prior choice | Trial choice | Score change for mover |
| --- | --- | --- | ---: |
| 6 | 17...Be7 | 17...Qc7 | +71 cp |
| 15 | 10...Bd7 | 10...Qxb2 | −23 cp |
| 24 | 14.Na3 | 14.Rd1 | −76 cp |

Only one of those three changes was itself a queen capture. Searching
one candidate more deeply can change how much time remains for other
moves. See the [full probes](opportunities.json) and [short mate
review](tactics.json). These are exploratory findings.

## Why we tested it

The [pilot](PLAN.md) reacted to rounds 61 and 63 in the
[previous study](../priority/README.md). On a private firstpass
copy, a non-checking queen capture of a pawn on the sixth rank or
farther receives one extra ply at the root. The moving side must
be out of check and its opponent must still have a queen and rook.
This consumes one of the existing check extensions. No static scores
or priorities change.

The [twelve selected examples](summary.json) exposed the limits
of this rule. At the game budgets, only round 61 changed. Replacing
13.Qxc6 with 13.Nde4 gained 91 cp but still trailed 13.Be2 by 416 cp.
At 2.4 million nodes, 13.Nc4 gained 337 cp against the control's
13.Ra4, while a different position lost 51 cp. Both builds persisted
with 18.Qxb7 in round 63. Passing this small screen was enough to
justify new games. It provides no independent evidence of a gain.

The initial eligibility test failed before the extension was enabled.
The trial then passed 77 Rust tests, Clippy with warnings denied,
[1,279 native/WASM comparisons and depth-four perft](parity.txt).
See [reproduction](REPRODUCE.md) for the commands.

## Running record

The [complete archive](all-external.json) has **0 wins, 2 draws
and 654 losses** against two native Stockfish 19 builds in 38 series
and 328 pairs. Across 492 games with search logs, 15 of 21,430
Crownforge turns had no completed search. These are development
matches across different versions. No Elo conclusion follows.

No new puzzle credit was claimed. The total remains **32,629,816
distinct verified synthetic puzzles**. The next unused [book
offset](../rookrace/development.pgn) is **120**. No standalone
offline Torch was available.
