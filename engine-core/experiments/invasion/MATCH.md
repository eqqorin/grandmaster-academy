# Matched test of quiet moves against king cover

Lock this protocol before starting any game. The control is the
research branch integrated with build 370. The trial changes quiet
move ordering and late move pruning and reductions. It uses no
opponent scores, keys or prior opening moves during search.

The 10,000-node bank has already been seen. The trial scored
1,145/1,279 against 1,149 for the control. Keep the change offline.
Freeze this one version for both schedules. The purpose is to
investigate transfer to real games. These games cannot satisfy
the release gate or demonstrate general strength.

* Use [the pressure book](../pressure/development.pgn). These
  32 unused lines complete the book. Use both colors from each.
* Offsets 32–43 play 12 pairs against full native Stockfish 19.
  Run on CPU 6 sequentially with one thread per engine. Give both
  250 ms per move, maximum skill, no rating limit and no pondering.
* Offsets 44–63 play 20 pairs against the control. Each side gets
  24,000 nodes per move. Run two games concurrently.
* Use real game endings. Keep all failed searches, timing anomalies,
  and losses. Do not stop on the first win or replace games.
  Check both schedules with python-chess and chess.js, verify any
  win individually, and retain every pair's search log and hashes.
* Check every different first choice in the internal pairs at
  60,000 and 240,000 reference nodes. Run cold retries of any
  zero-depth trial moves. Do not count rechecks as new games.
* Revisit all seven [reply cases](../pressure/replies/README.md)
  with full history at 150,000 and 600,000 nodes. Include the
  failed confirmation and the near-tie. Independently test all
  110 new compositions at 256, 1,024 and 10,000 nodes per engine.
  Separate first move agreement from an actual mate announcement.
  These examples are synthetic and cannot establish playing strength.

## SHA-256
* Trial 3aeab8b88d57cca768ecfe5b1cdecabb27e53cbfc4eb937b0317ba3aeeee3edb
* Control 20e17ac60c13145d57367ea7d0715524649a22b65ea6b13b01cbe80d68de891b
* Reference 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd
* Book 3d42ce74fa0adbe03b2c540fbc47cad4363ba3521554923d288c9478df4c783a
* Prior 78e7ba5b2bd43ea59fd607d11a5959eb17722aa228226a337e359933e95fa1d2
* Inputs 2dd4c7e36617c5d04c6e2789df0fb770ab343df6cb14a996987172e52a5d4ef9
