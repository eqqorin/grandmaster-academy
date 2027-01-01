# Crownforge 369 and the draw after 43.Qf7+

[Release #286](https://github.com/eqqorin/grandmaster-academy/pull/286) ·
[Plan](PLAN.md) · [Results](results.json) · [Reproduction](REPRODUCE.md) ·
[Site file hashes](production.sha256)

Crownforge recorded **one draw and 75 losses** across 76 games with native
Stockfish 19. Build 369 scored the draw. The 76 games include two different
Crownforge candidates, 36 fresh opening pairs and four games from the
initial position. Two additional games replayed a selected opening and
both were losses. There was no win. The main deficit appeared between
moves 9 and 21.

## The draw

See the [second game of round 75](finish-reserve-1.pgn#L19-L35).
Crownforge had Black. The first eight moves came from the shared opening.
Each engine requested 1,000 ms per move. Stockfish exchanged its rook and
bishop for the queen on d7, then forced Black to keep responding to queen
checks. The same position occurred after 39.Qf7+, 41.Qf7+ and 43.Qf7+.
The game ended on the third occurrence, with Black to move.

In a [postgame check](repetition.jsonl), the reference gave the position
a score of zero before every Black move from 25 through 42 at 80,000 nodes.
At 600,000 nodes per candidate it still gave zero for three king replies
on turn 37 and three on turn 41. Earlier, 13...Be7 scored +21 versus
−86 for the played 13...Bg6. These are estimates from Black's perspective.
The analysis found no verified winning continuation.

## What changed on the website

Build 369 generates its own distances to checkmate for king and rook or
king and queen against a bare king. The two tables take 163,840 bytes
before compression. The paired browser modules together are 439,450 bytes
gzipped. The solution is restricted to compatible three-piece roots. Castling
rights and retained repetition history use the ordinary search. The engine
follows legal replies within the search budget and reports mate only when
the line reaches checkmate. A checkmate on half-move 100 still wins.

* [All legal boards](proof.json) matched the independent Syzygy outcomes
  on 1,535,128 placements with colors and sides to move. The distance
  recurrence was checked using 18,721,760 legal transitions. There were
  2,886,768 boundary checks on the draw clock.
* [1,024 selected positions](endings.json) each have exactly one move
  that wins in time or saves a draw. Build 368 solved 429 at depth one
  and 656 at depth four. Build 369 solved all 1,024 at both depths.
  The companion mate test replayed 16,456 legal half-moves and finished
  all 1,024 lines with checkmate at half-move 100.
* Both builds solved the same 1,149 of 1,279 tactical problems at
  10,000 nodes. Native and WASM choices matched. The prior pawn-ending
  and capture checks were unchanged. All 4,073 double-capture choices
  were correct at depths one and four.
* 74 native tests and 40 website checks passed, along with strict Clippy,
  desktop and mobile browser tests, multithreading with fallback and
  [an installed-app upgrade](upgrade.py) from 368 to 369.

No reference game in the 76-game series reached a qualifying three-piece
root on Crownforge's turn. The new solver has a measured endgame benefit.
These games give no evidence that it caused the draw or increased Elo.

## Match results

Each row below reports Crownforge's score. The time settings are requested
milliseconds per move on both sides. Every opening pair reverses colors.
The reference ran with one thread, skill 20, pondering off, strength limits
off and its native network. No hints or analysis were supplied during play.

| Candidate | Start | Time | W | D | L |
| --- | --- | ---: | ---: | ---: | ---: |
| Pawn race | 8 opening pairs | 200 | 0 | 0 | 16 |
| Pawn race | 4 opening pairs | 500 | 0 | 0 | 8 |
| Pawn race | [Move one](stride-start.pgn) | 1,000 | 0 | 0 | 2 |
| Build 369 | 8 opening pairs | 200 | 0 | 0 | 16 |
| Build 369 | 4 opening pairs | 500 | 0 | 0 | 8 |
| Build 369 | [Move one](finish-start.pgn) | 1,000 | 0 | 0 | 2 |
| Build 369 | [12 reserved pairs](reserve-verified.json) | 1,000 | 0 | 1 | 23 |

[Initial opening checks](verified.json) and [reserved opening checks](reserve-verified.json)
verify the reference settings. The logs preserve time variability.
In the 200 ms games 10 Crownforge and 13 Stockfish searches took at least
twice the requested time. None did in the longer games. All searches
reported positive depth. Across the reserved pairs the respective median
wall times were 968 and 1,009 ms and median reported depths were 10 and 17.
Engine depth conventions differ. The match used no time forfeits.

At 12,000 nodes per move against build 368 the [pawn race](stride-parent.pgn)
scored 19 wins, 11 draws and 18 losses. [Build 369](finish-parent.pgn)
scored 17 wins, 14 draws and 17 losses. Each scored a two-sided paired
sign-flip p-value of 1. These 96 control games are separate.

## Why Crownforge loses early

[First 52 games](initial-timeline.jsonl) · [Next 24 games](reserve-timeline.jsonl)

Offline Stockfish 19 searches used 60,000 nodes per sampled position,
just before Crownforge's turn. Scores are from Crownforge's perspective.
Finished games drop out of later samples. The analysis describes these
games and does not isolate the effect of search depth or evaluation.

| Move | Still playing | Median centipawns | At least 150 cp behind |
| ---: | ---: | ---: | ---: |
| 9 | 76 | −2 | 0 |
| 13 | 76 | −42 | 5 |
| 17 | 76 | −128 | 34 |
| 21 | 75 | −259 | 56 |
| 25 | 74 | −432.5 | 68 |
| 29 | 73 | −566 | 70 |
| 33 | 70 | −663.5 | 69 |

The [four move-one screens](opening.jsonl) selected one decision per game
between moves 5 and 20 and retested alternatives at 350,000 nodes.
Two losses of at least 100 cp survived. The new [regression set](defense.py)
replays each game history and leaves ungraded alternatives open for review.

* In the first game with White, Crownforge chose 17.Qxb7 at both the
  original search budget and four times that. The reference gave Qc2
  −116 and Qxb7 −345. In the [continuation test](horizon.jsonl),
  even 3.2 million nodes predicted 17...Nb8. Black played 17...Nd8,
  followed by ...Ne6 and ...Bh4. After all three moves Crownforge
  still scored the position level while the reference gave −392.
* As Black, Crownforge gave up its advanced knight with 16...Nxd2.
  The independent searches gave Nf6 −114 and Nxd2 −227. Six half-moves
  later Crownforge estimated −77 at 3.2 million nodes while the
  reference estimated −289. Both cases need more than a modest
  increase in search time.

The [one opening with a promising score](opportunity.jsonl) came from
the pawn experiment, pair 28. At 1.2 million nodes the reference scored
21.b3 +83, 21.c3 +58 and the played 21.Ra2 +46. Build 369 picked b3
at all three recheck budgets. In the [selected rematch](rematch.pgn)
at 1,000 ms Stockfish changed its ninth move to ...cxd5 against
Crownforge as White. The earlier position never arose. Both rematch
games ended in checkmate. They are excluded from the 76-game series.

## Experiments kept off the website

[Pawn race](stride.patch) protects earlier passer pushes and rewards
distant passers. It found 41.Rd5 twice but missed 43.f4 at all three
[historical decision budgets](stride-decisions.json). It gained four
puzzles and lost five. [Queen pressure](shelter.patch) gives extra
weight to empty king escape squares controlled by an invading queen.
It missed [both defensive choices](shelter-defense.json) at both
budgets, gained five puzzles and lost six. Neither passed the screen
for release. The next experiment should measure how often Crownforge
spots quiet attacking moves like ...Nd8 and ...Bh4 while defending.
