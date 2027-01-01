# Real repetitions and tactical pressure

Use the 366 website commit b685a6b as the baseline. Keep the two
experiments separate. Generate fresh openings with seed 561901, excluding
balanced8, all eight previous development books and twopawns/validation
at both plies 8 and 16. Use synthetic chess positions only. These games
are for development. Reserve new independent data for any strength claim.

## Game history

Check the actual game history once before the search. Discard singletons
from the repetition prefix, preserve two occurrences of repeated keys
and stop at a third occurrence of the current position. Leave the
in-search loop shortcut and null-move boundary alone. Test with full
histories ending in forced mate and actual draw opportunities. Require
no changes to the 1,279 ordinary tactical positions or previous endgame
tests. Compare the release and build 366 at 12,000 nodes per move on
32 pairs, offsets 0–31. Run against the reference on 8 pairs at 32–39
with 150 ms per move and play one more pair from the standard starting
position with one second per move. Retain every result. This is a rule
correction. Investigate any clear regression before publication.

## Pressure experiment

Build from 366 without the history change. Account for attacked pieces
and multiple threats, especially on exposed pieces and around the king.
Examine the five previous persistent errors and their alternatives,
rerun the same tactical bank and compare against 366 on 64 pairs at
12,000 nodes per move at 40–103. Test independently against full native
Stockfish on 8 pairs at 104–111 with 150 ms per move. Keep this out of the
release absent a significant paired gain, replication and a clean
regression screen. Do not combine outcomes with the history study.

## Setup

All offsets are zero-based. Reverse colors for every opening. Use the
same binary of Stockfish 19 as in twopawns with skill 20, strength
limiting and pondering disabled, one thread per engine and equal requested
times on the same CPU. Replay with python-chess and chess.js. Report
the paired two-sided sign test for internal matches. Do not convert
these games to Elo. Record zero-depth searches, timing and file hashes.

## Follow-up to the draw

After a draw by threefold repetition in round 34 of the 150 ms series,
reproduce all of Crownforge's decisions at their recorded node counts
with both builds and with the original history. Analyze the position
before each black move for improvements. Play both colors again from
that opening at 300 ms per move. This is a selected rematch, separate
from the results on new openings. Also play 12 new pairs with the
history candidate at 250 ms per move from offsets 112–123. Use CPU 5
for these two series, separately from the original schedule on CPU 6.
Do not stop after an interesting result. Preserve all games.

## Independent pressure check

The initial 64 pairs ended 51–41–36. The paired score was inconclusive
and 13 previously correct tactical first moves changed to other moves.
Freeze exactly the same trial, baseline and 12,000-node budget. Use the
64 untouched pairs at offsets 124–187 as a separate replication. Report
the paired test separately even if it goes in the opposite direction.
Check all 33 changed tactical answers using equal forced reference
budgets and the two builds at a larger budget. No additional puzzle
credit for these replays. All pressure changes remain in research.

## Deeper follow-up

At 47 of 64 pairs in the second pressure series the trial led by
40 wins to 25, with 29 draws. Because both 12,000-node samples so
far favor pressure but the tactics check showed real regressions,
test whether the effect persists at a larger budget and with the
repetition fix. Apply the unmodified pressure patch to the website
candidate at a1b0ad9. Use the website candidate itself as control.
Generate a third sample from seed 671429, excluding all previous sets
including the entire 192-position book here. Use 48 pairs, offsets
0–47 of deeper.pgn, at 24,000 nodes per move on both sides, and
offsets 48–55 for eight pairs against the same full Stockfish 19
on one CPU with 200 ms per move. Check all 1,279 tactics at 20,000
nodes against the history candidate and compare with the 10,000-node
results. Keep this separate. The patch is experimental and lacks
tuner integration. Do not publish it based on these screens.

## Diagnostic after both tactical screens

Isolate the three evaluation terms using every combination. Test both
persistent regressions, the seven persistent gains and the previously
documented sacrifice 06O8q. At each of six budgets from 10,000 to
320,000 nodes, check the unmodified control and full patch as well.
These are selected diagnostics and are excluded from the game count.

## Remove the reward for attacking undefended pawns

In both persistent misses, all four combinations including the
attacked-piece term failed at 10,000, 20,000 and 40,000 nodes while
every combination without that term passed. In 0232z there are only
kings and pawns, so the pawn part can be isolated. Remove just the
nine-centipawn reward per attacked weak pawn from the combined build.
Keep all other terms. Check the tactical bank at 10,000 and 20,000
nodes, the five prior mistakes, and the remaining four unused opening
pairs at offsets 188–191 in development.pgn against Stockfish 19
at 150 ms per move on CPU 5. Those eight additional games are a small
development test, separate from the other matches. No rating estimate.

## Revised internal test

The revised patch gained 16 and lost 11 tactical moves at 10,000
nodes and gained 17 and lost eight at 20,000. It fixed both previous
persistent misses but still missed Kf2. Freeze this variant and
compare it once against 367 at 12,000 nodes on 64 fresh pairs, seed
834613. Exclude the entire deeper book and all sets used to generate
it. This is a development screen after several related tests. Report
the paired results separately. No release based on this screen.

## Second draw review

Round 191 of the revised test ended in a drawn rook ending after 110
moves. Reproduce Black's decisions at the recorded node counts with
both the revised build and build 367. Check the 102 decisions with
the reference at 150,000 nodes, then repeat the best position, largest
improvement and selected transitions at moves 30, 59 and 72 with the
same deeper tests used on round 34. These are retrospective diagnostics.

## Round 191 follow-up

Play a selected rematch of opening 191 on CPU 6 with both colors
and twice the time (300 ms). Use exactly the revised binary that drew
as Black. Count both outcomes separately. Compare all 17 decisions in
the original game where 367 and the revision disagreed using 400,000
reference nodes per forced move. Retain the timed fallback in round 56
of combined-external. Recheck its position at the median node count of
the same build in that series and analyze both choices.
