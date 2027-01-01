# Test two distinct endgame changes

Use 368 as the control. The race trial protects and prioritizes early
passed-pawn pushes with queens off and a pawn already on the sixth
or seventh rank. Evaluate a second passer on a distant file. Check
the 41.Rd5 and 43.f4 cases at the recorded budget, 1.2 million and
four million nodes. Preserve failed choices. Keep this exploratory
change separate from the three-piece solver.

For a separate trial, generate mate distances locally for king with rook
or queen against king. Check every legal entry against independently
generated reference outcomes and optimal moves, including stalemates,
captures, clock boundaries and color symmetry. Require exact progress
on unambiguous wins, legal draws and no changes in the ordinary tactical
suite outside the targeted material class. Check Rust, UCI and browser
implementations before promotion. Only an independently verified, narrow
improvement may ship. A general strength claim needs independent matches.

Use seed 2726261 and 84 new disjoint opening pairs. The race trial uses
offsets 0–23 against 368 at 12,000 nodes per turn and 24–31 at 200 ms
and 32–35 at 500 ms against native Stockfish 19. The solver uses
36–59 against 368 at 12,000 nodes and 60–67 at 200 ms and 68–71 at
500 ms against the reference. Set aside 72–83 for further tests.
Also play from move one with both colors at 1,000 ms for each candidate.
Each reference pair shares one CPU with identical requested times, one
thread, maximum skill, strength limiting and pondering off. Keep all
results and report timings. No adjudication or opponent move hints.

## Follow-up after the initial 52 reference games

Both trials lost every game. Use all 12 reserved openings with the
solver at 1,000 ms per move per side. Split the pairs into six groups
of two on distinct cores. Keep each game separate from the first tests.
Record whether any of the new games could benefit from the solver.

## Targeted rematch

The only initial screen of +100 or higher was the same game at turns
17 and 21 in pair 28. Recheck both players’ choices and the two most
interesting alternatives at higher node limits. Replay this selected
opening with build 369 on both sides at 1,000 ms. Log the rematch
separately. Do not force a continuation or treat it as a new opening.

## King safety follow-up

After identifying the two opening misses, test extra pressure for an
advanced queen that controls empty squares beside the enemy king which
enemy pawns do not defend. Ignore queens under pawn attack. Reuse the
existing danger curve. Test the four recorded decision budgets in
defense.py and all 1,279 puzzles. Require an improved choice at both
budgets in at least one position and no net tactical loss to move on
to new matches. These positions informed the change, so they cannot
establish a general strength improvement.
