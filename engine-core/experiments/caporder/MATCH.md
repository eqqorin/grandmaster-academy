# Game test of capture history

Freeze the [capture build](../lantern/build.json) from the
[previous experiment](../lantern/README.md). Its ordinary puzzle
gain at 10,000 nodes vanished at 60,000. It has played no games
in that study. Use it alone, with no other changes or tuning.

Use all remaining [screened synthetic positions](../invasion/book-check.json)
in the [development book](../invasion/development.pgn). Start after
16 plies. Play both colors in order. No opening selection, adjudication
or early stopping. Keep any failure and its effect on the score.

* Eight pairs at offsets 40–47 against Stockfish 19. Native release
  with one thread, skill 20, no strength limit, no pondering. Each
  engine gets 250 ms per move on the same CPU 6, sequentially.
* Sixteen pairs at offsets 48–63 against the integrated control at
  24,000 nodes per turn. Two games may run concurrently.
* Independently verify PGN replay, identity, optimal skill settings,
  clocks, legal turns and hashes. Inspect any first win and both
  colors of its pair individually. Require an on-board win with
  complete legitimate searches and no engine or protocol failures.
  Preserve all moves and timings even in failed games.
* Report wins, draws and losses plus a two-sided sign test on
  non-tied pair scores. Compare the first changed internal moves
  at 60,000 and 240,000 restricted native reference nodes. Include
  the unchanged pairs. This developmental schedule does not
  establish overall strength or authorize release.
* Make a new independent book before the next experiment.

## SHA-256

- Control 20e17ac60c13145d57367ea7d0715524649a22b65ea6b13b01cbe80d68de891b
- Capture history a9da0b878781e5d4d627e83545cebb1d9b47a5a618c3b413985cc7d52fe4bd99
- Stockfish 19 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd
- Book 1a42693ba2135ef35edc779888b4ec3e2b50b2fcddb300b02c8c7ceed6604b79
- Lock c9bf42be15e86028d54aa5f146a56990202f4cb980360769438e25f9d654f63e
