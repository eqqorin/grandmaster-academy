# Connected pawns and defensive choices

The [screening plan](https://github.com/eqqorin/grandmaster-academy/blob/5320d1e0984254a8f89ddb4cf460a775a64c04b1/engine-core/experiments/levers/PLAN.md) selected **rescue** from three trials. The seven historical positions do not enter the ranking.

## Pinned SHA-256 values

* [Screen](screen.json) d0ba708a65ce32fab256ff99525e30bb832785e60149507996f36e7e4620ceb5
* [Book](../escapes/development.pgn) dd131edfac9d79a7c4aec7d96d3d69151eeee32515cdd825a81b5c9e87668c76
* Default Crownforge 4ed259452b55288432799ee854fbba0f6cc66af44b875fb1e52fccb955cab4a8
* Selected Crownforge 60553b291741e86ab871891f868eb0829162b34a8684f77ba3dca0fd3e9affe5
* Full native Stockfish 19 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd
* Prior defensive build 22be726c03b2812f66fd335c676f096ad7a3cad8bd0ba632cb0f14ebd0f583d0

## Fixed schedule

Play all 104 games, swapping colors at each opening. No time forfeits, early stopping, resignations or evaluation adjudication. Retain every PGN, move log and failed search. Classify legal board results separately from search reliability. Any zero-node or zero-depth choice fails the reliability check. Both opponents are offline.

1. Use unused offsets 36–47 for 12 pairs against the native reference. Both engines use one search thread, one game at a time on logical CPU 6, 150 ms requested per move. Use Skill Level 20, UCI_LimitStrength false, full network nn-1a298aa575a0.nnue, no pondering. Record actual elapsed times. Do not run a concurrent study during these games.
2. Use offsets 48–67 for 20 pairs against default. Both engines get 12,000 nodes per move, two games at a time on CPUs 0 and 1.
3. Use offsets 68–87 for 20 pairs against the prior defensive build under the same internal conditions.

Independently replay all board results and retain the entire series even after a win. This is a development trial with no release decision or rating claim. Confirmation of superiority still requires its own preregistered paired match and independent replication on new openings.
