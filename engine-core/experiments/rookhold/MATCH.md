# Development matches after the draw study

The static trial tied the early exit on the original sample. Keep the
preselected arm. It trailed the control on both samples. This short
match is diagnostic and cannot promote a build.

1. Play openings 1–12 twice against full native Stockfish 19.
   Alternate colors with the same opening per pair, 150 ms per move
   each, one thread each pinned to CPU 6, max skill 20, strength limiting
   disabled, no pondering, same machine. Keep the normal timing logs.
2. Play openings 13–32 twice against the integrated default at
   24,000 nodes per side per move. Two workers, same paired scheme.
3. Finish both schedules. Retain timing failures and losses. All games
   use the unchanged runner, its automatic board outcomes and draw rules.
   No adjudication based on score. Replay with python-chess and chess.js.
   Record any verified win individually with both engine hashes and PGN.
   Report paired scores, with no Elo claim.
4. Reserve openings 33–64. Retire the previous book at offset 216.

All SHA-256 digests below bind this plan before the first game.

* Trial 18f818bd3b28a15de8e127bb7304907771075facc994c1ca18f6955134f6ce5a
* Stockfish 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd
* Control 9cdf2e90306aa3630e4a002538e3ffaa64c524a463c8698ccf668ede7b962ec6
* Book e45c059f52a21cf34fe7a70fe0bb4c6336b2f03309c628aba6be0c3db676bf0a
* Prior e63e8832e8e0e879bac13b5c697652615b93f3ea43a02da5ccc99e76fda067b4
* Inputs ef198e66317f454399192ede1d93c62ed25eedd0a5594ad09b9af584829390c7
