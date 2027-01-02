# Threatened pieces development match

[Original plan](https://github.com/eqqorin/grandmaster-academy/blob/2f0baa5ce916d58d09da22980d335f74ee8b2b3b/engine-core/experiments/escapes/PLAN.md) and [selection](comparison.json). Use **both** for development only. No release decision, rating claim or promotion from these games.

## Pinned SHA-256 values

* Unmodified Crownforge 4ed259452b55288432799ee854fbba0f6cc66af44b875fb1e52fccb955cab4a8
* Candidate 49467fc804b64f31027bdb5e6a83f55dd89501778829fcd3d266cffcf46622a7
* Native Stockfish 19 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd
* Previous combined rook build aa34b196866f36ee7e0155b8b0683ecbb0083474ab07a85cc2cdf9cd99ae5d96
* [Screen](screen.json) 3b5d1377f4914b378213f46663dff1375e0379a82614648bdb9b28ac9174dbd5
* [Development book](../continuation/development.pgn) 1e0b323f8f8a4588add99f9e5097b34052fb57ea7e3996d467d34a4ef92a52e0

## Schedule

Use offsets 200 through 255 in order. Earlier trials consumed 0 through 199. Each synthetic opening is played twice with colors reversed. Preserve every game, including draws and failed trials, in PGN and JSONL with digests. No early stop, time forfeits, resignations, adjudication or post hoc opening selection. Replay all games to board results or rule draws. Each engine gets a single thread. Do not run any parallel matches during the time-controlled segment.

* **Offsets 200–215** cover 16 pairs against native Stockfish 19 with both engines pinned to logical CPU 6. Request 150 ms per move for both, one game at a time. Full-strength settings are Skill Level 20, UCI_LimitStrength false, full network nn-1a298aa575a0.nnue and no pondering. Report actual elapsed times.
* **Offsets 216–235** cover 20 pairs against unmodified Crownforge. Both engines get 12,000 nodes per move, two games at a time on logical CPUs 0 and 1.
* **Offsets 236–255** cover 20 pairs against the previous combined rook build with the same fixed node settings.

The recorded White scores for the 16 external openings run from −32 to +33 centipawns. These are short synthetic development games. An isolated win requires full replay and independent checking. Any superiority test still needs its own preregistered match and independent replication on fresh openings. Generate a different verified book after this schedule.
