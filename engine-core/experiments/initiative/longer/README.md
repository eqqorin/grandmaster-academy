# Crownforge results at longer time controls

[Website release](https://github.com/eqqorin/grandmaster-academy/pull/281)
· [Initial position games](start.pgn) · [Opening pair](longer.pgn)
· [Plan](PLAN.md) · [Checks and timing](verified.json)

Stockfish 19 won all four games by checkmate. Combined with the
[earlier games](../README.md), the website release lost twelve and
the rejected king-pressure build lost sixteen. These development
matches establish no rating.

| Starting position | Requested per move | Crownforge as White | Crownforge as Black | Median turn time, Crownforge / Stockfish |
| --- | ---: | --- | --- | --- |
| Standard start | 1,000 ms | Lost on move 39 | Lost on move 34 | 971 / 1,012 ms |
| Opening 113, after Black's eighth move | 500 ms | Lost on move 41 | Lost on move 58 | 481 / 505 ms |

Both [executables](../builds.json) ran serially on CPU 6 with one
search thread per side, no pondering, maximum Stockfish skill and no
strength limit. The normal-start games used fresh processes and no
forced moves. The eight-move pair used the standard development
gauntlet. The shared host ran other checks on separate cores.
Move time was a UCI request, with no clock forfeits. The
[start](start.jsonl) and [book](longer.jsonl) logs retain all time
overruns. Both engines completed a search on every turn.
Python and GM Academy's chess rules independently replayed all
342 plies, including the opening moves.

## Two early mistakes

The [analysis](opening.json) screened each side's first sixteen
Crownforge decisions at 120,000 Stockfish nodes per search. For the
largest estimated gap in each game, a fresh one-million-node search
evaluated each choice. The scores are from Crownforge's perspective.

| Side | Played | Reference estimate | Alternative | Reference estimate |
| --- | --- | ---: | --- | ---: |
| White | 7.e5 | −60 cp | 7.Bd3 | +13 cp |
| Black | 11...b5 | −694 cp | 11...exd5 | −454 cp |

The website build reproduced both moves at their recorded budgets of
408,960 and 420,928 nodes. At 2.4 million nodes it found both alternatives.
Firstpass found both at the original budgets. Black was already much
worse before 11...b5. Neither position should be used as a blind test.

## Reviewing the bishop sacrifice

Two [pilots](pilots.json) considered direct rook and queen checks to
empty squares where an immediate exchange does not lose material.
One [ordered them earlier](direct.py) in full search. The other
[extended the first quiescence ply](frontier.py). Neither avoided
13...Bxf2+ in round 109 at the recorded node count. The ordering
pilot also reverted to 11...O-O-O in the earlier knight case.

| First moves at 10,000 nodes | Solved of 1,279 | Gained | Lost |
| --- | ---: | ---: | ---: |
| Website | 1,149 | 0 | 0 |
| Earlier checks | 1,151 | 11 | 9 |
| Extra checks at the horizon | 1,147 | 14 | 16 |

Neither pilot ships. A count of matched puzzle answers does not
measure match strength.

## Endgames and installed apps

All 165,676 valid symmetry-reduced table entries agreed with the
independent Syzygy KPvK table on wins and draws. There were 111,282
wins for the pawn and 54,394 draws. This tested outcomes only.
The [same 1,024 samples](depth.json) were correct at depths one,
four and eight. The deeper searches add no new positions.

In a [local browser test](upgrade.jsonl), the service worker first
cached the previous engine at build 363. Updating to 364 replaced the
binary and removed the old cache. With network probing disabled the
new engine found both required moves, then repeated them offline.
The website's browser tests passed at 390 × 844 and 1,440 × 900.
A separate worker test covered one and four threads, no shared memory
and a failed shared module. It used a simulated tablebase response.

## Internal comparison

After the opening review, a [separate comparison](compare.md) gave
firstpass 26 wins, 18 draws and 20 losses against the website release
at 12,000 nodes per move. It finished ahead in 14 pairs, behind in
10 and level in eight. This small sample compares the whole builds.
It cannot isolate evaluation from search or establish a reliable
advantage under a clock. No model is promoted from this result.

[All 64 games](compare.pgn) · [Raw decisions](compare.jsonl)
· [Summary](comparison.json) · [Reproduction](commands.md)

Offsets 112 through 144 were used for development in addition to the
[earlier schedule](../PLAN.md). Reserve different openings for future
held-out testing. The second pair here adds two book games beyond
the parent directory's subtotal. Keep the two games from move one separate.

## Website release checks

On the [five fixed openings](smoke.log) with reversed colors at
100 ms per move the update scored two wins, six draws and two losses
against the previous website build. All ten games ended by chess
rules. Python independently verified each outcome after the JavaScript
match. The [120-position sample](tactics.json) had the same 114
solutions for both engines. This sample overlaps the larger bank
and these short games are diagnostic only.
