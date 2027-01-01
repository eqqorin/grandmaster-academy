# Early defense after the build 369 draw

Test two independent changes to the released native engine at 51288e1.
The first measures weakness near the king using attacked squares and
potential safe checks. The second adds reply-specific move ordering
and protects high-priority replies in late move reductions. Neither uses
moves from the opponent during a game.

Use the historical 17.Qxb7 and 16...Nxd2 cases to check progress.
They motivated the experiments. Use the whole 1,279 problem bank at
10,000 nodes. Compare native and browser behavior, tests and strict
Clippy before any release. Report the games even if these tests fail.
Do not promote a general change based on a single win or fixed puzzles.

Use seed 5410273 and 160 disjoint eight-move opening pairs. Each game
starts after the same 16 opening plies as its color reverse. No hints,
no early adjudication, no strength limitation or pondering. Use the
same native Stockfish 19 binary, skill 20, one thread, equal requested
time per move, and a shared CPU for the players of each game.

| Offset | Candidate | Opponent | Pairs | Per turn |
| --- | --- | --- | ---: | --- |
| 0–15 | 369 | Stockfish | 16 | 200 ms |
| 16–23 | 369 | Stockfish | 8 | 500 ms |
| 24–55 | King safety | 369 | 32 | 16,000 nodes |
| 56–63 | King safety | Stockfish | 8 | 200 ms |
| 64–71 | King safety | Stockfish | 8 | 500 ms |
| 72–103 | Reply history | 369 | 32 | 16,000 nodes |
| 104–111 | Reply history | Stockfish | 8 | 200 ms |
| 112–119 | Reply history | Stockfish | 8 | 500 ms |

Rank the candidates by paired score against the parent and break ties
by tactical hits. Use pairs 120–143 for confirmation against build
369 at 250 ms, and pairs 144–159 for a 1,000 ms reference match with
the higher scoring candidate. Play each trial in both colors from move
one at 1,000 ms per move as well. Report selection separately.
