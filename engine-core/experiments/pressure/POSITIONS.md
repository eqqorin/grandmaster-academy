# Postgame comparison

Use only the fourth, eighth and twelfth Crownforge decisions after
the eight-move opening, for both colors in every external game.
Report the numbers of games reaching each position. This diagnostic
was specified while the match ran, before analyzing the boards.
Do not count these positions as puzzles or reuse them as a fresh match.

Retain history and start a new UCI game per search. Give the default
and selected trial 150,000 nodes each. Check all distinct choices
including the actual move and the unrestricted reference choice with
240,000 requested nodes per move in native Stockfish 19. Retain the
full set, including equal moves and failed confirmations. Save mate
encodings separately from ordinary score differences.

Measure material with pawn, knight, bishop, rook and queen worth
1, 3, 3, 5 and 9. Record when the moving side is even or ahead in
material and the offline reference still gives it −150 cp or worse.
Compare the two fixed-node choices in the same position. Clock games
use warm searches, so the actual move can differ. These are correlated
observations on one candidate's games and cannot measure general strength.
