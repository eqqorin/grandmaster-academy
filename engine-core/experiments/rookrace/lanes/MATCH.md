# Preregistered timed development match for sliding attacks

Only replace the defensive parent's sliding attack routine with the
[paired ray calculation](../lanes.rs). Do not include the rook evaluation.
The [fixed-node pilot](../throughput.json) has 96 matching responses on
24 positions and lower total CPU time. The question is whether the build
can score any points in a fresh development match. There is no planned
rating estimate or strength comparison with the parent.

| Artifact | SHA-256 |
| --- | --- |
| Trial | `d500aeb96fadf09622574a3d8327964e314b14dc9053c2a86eadd0fff2653744` |
| Native Stockfish 19 | `2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd` |
| [Fresh opening book](../development.pgn) | `a156c4256eb1d9977ace6216ef8970c92f15865e08cc9532bfb27f514a9b76ea` |
| [Previous ledger](../series.json) | `3f1b90c68c348fd671956c38a1ad7e9f14a33625f04aa03e8de0bb1dada289db` |
| [Inputs](screen.json) | `da269332f8948320ec95c5b4251cba987f1121abd2f320e959bcf318c8946b62` |

Run [the schedule](run.py) on CPU 6. Use one game at a time, one
search thread each, 150 ms requested per move on both sides and no
concurrent local testing. Stockfish uses Skill Level 20, strength limit
disabled, nn-1a298aa575a0.nnue and no pondering. Play both colors from
all 12 openings at offsets 0 through 11 after 16 plies. Keep every
outcome and all failures. No early stops. A zero depth or node count
fails search reliability even if the replay succeeds. Preserve both
logs and PGN, verify every move with two independent libraries and
carry all 24 results into the development history. No release or
superiority claim can follow from these games.
