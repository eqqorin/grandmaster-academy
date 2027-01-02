# Isolate the effect of the quiescence mate check

Lock the builds and sample before play. [The previous trial](../rim/README.md)
combined two separate changes. In its five first differences, the
build with just the quiescence change agreed with the control every
time. Use that build alone on new positions. It checks for an immediate
mate before accepting a static score in sparse positions near the root.
No pruning exception. Do not change engine parameters or use any opening
or game labels during search.

Use the [previously screened openings](../invasion/book-check.json)
from offset 20, in order. Each pair plays the same 16 plies, then
switches colors. Play to the game ending. Keep every game, failed
search and time overrun. Do not stop for a win.

* Offsets 20–27 play eight pairs against native Stockfish 19 at
  maximum skill, no rating limit and no pondering. Give both programs
  250 ms per turn and one thread on the same CPU 6. Play sequentially.
* Offsets 28–39 play twelve pairs against the integrated control at
  24,000 nodes per turn. Two games may run concurrently.
* Check the PGNs, hashes, timings, node counts and final boards. Use
  python-chess and chess.js. Replay any win separately and inspect
  the whole pair for legal moves, correct settings, genuine search
  and a decisive on-board result. Keep failures in the score.
* Use the two-sided sign test on point differentials per opening.
  Report identical internal games and the first different choice in
  every other pair. Compare these moves at 60,000 and 240,000 native
  reference nodes. No release or rating claim from this small trial.
  The remaining book starts at offset 40.

## SHA-256

- Control 20e17ac60c13145d57367ea7d0715524649a22b65ea6b13b01cbe80d68de891b
- Challenger e911f48a24b3c0870cc6ceccfbdc594cee989a4394e57f5446545c1b6702b6f3
- Stockfish 19 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd
- Book 1a42693ba2135ef35edc779888b4ec3e2b50b2fcddb300b02c8c7ceed6604b79
- Lock d13818e06b5039cf49dd6021c190453d8f62ebdf2e4f30c62cb4d792e35732d7
