# Native startup development games

The [original plan](https://github.com/eqqorin/grandmaster-academy/blob/12593fed3a7467b4f514e96dddc57ba37ce742b2/engine-core/experiments/dispatch/PLAN.md) names Buffer as the sole candidate. Its fixed-node startup median after the first move of each round was lower than Spawn. All three builds matched on the fixed-node comparisons. No inference about the original stalls or playing strength follows from the timing screen.

## Pinned SHA-256 values

* [Screen](screen.json) 8039550a56bcd77a29d5c05c559712b591c9bf904b6e209d2e69971301252374
* [New book](../escapes/development.pgn) dd131edfac9d79a7c4aec7d96d3d69151eeee32515cdd825a81b5c9e87668c76
* Unmodified Crownforge 4ed259452b55288432799ee854fbba0f6cc66af44b875fb1e52fccb955cab4a8
* Buffer d0748d289f6cc82f0209f184ec4b7535dcf4f3a5c29e6b15f532c4b46f9b1974
* Native Stockfish 19 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd

## Fixed schedule

Play all 72 games, swapping colors at each opening. No time forfeits, early stopping, resignations or evaluation adjudication. Retain every PGN, move log and failed search. Classify legal board results separately from search reliability. Any zero-node or zero-depth choice fails the reliability check. Both opponents are offline.

1. Use unused offsets 0–11 for 12 pairs against the native reference. Both engines use one search thread, one game at a time on logical CPU 6, 150 ms requested per move. Use Skill Level 20, UCI_LimitStrength false, full network nn-1a298aa575a0.nnue, no pondering. Record actual elapsed times. Do not run a concurrent study during these games.
2. Use offsets 12–35 for 24 pairs against default. Both engines get 12,000 nodes per move, two games at a time on CPUs 0 and 1.

Independently replay all board results and retain the entire series even after a win. This is a development trial with no release decision or rating claim. Confirmation of superiority still requires its own preregistered paired match and independent replication on new openings.
