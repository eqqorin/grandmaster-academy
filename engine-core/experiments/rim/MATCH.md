# Paired test of the two mate-search changes

Register before play. Run the [combined search](../invasion/GUARD.md)
with no further tuning. The earlier [conversion study](../invasion/transfer.json)
already informed selection. The [book](../invasion/book-check.json)
was generated without human games and screened twice before play.
The previous study used none of its positions for games.

Use the control and challenger at the hashes below. Use the same CPU
for both players with one thread per engine, no pondering and no
opponent queries. Play each opening in both colors. Start at offset
zero. Do not shorten either schedule after a win or a failed move.

- First eight pairs against native Stockfish 19, 250 ms per move
  for each player. Use CPU 6 sequentially, maximum skill and strength
  limiting disabled. Keep time overshoots.
- Next twelve pairs against the integrated control at 24,000 nodes
  per move. Use two concurrent games. No score adjudication.
- Verify legal play with both python-chess and chess.js. Keep PGNs,
  per-turn search logs and hashes. Replay and individually report
  any external win. Count only properly completed games with no
  protocol or search failures toward a first win. Keep all failures
  in the archive. Check all internal pairs for their first differing
  choice, including completely identical move sequences.
- Report observed game results and a two-sided sign test on pair
  outcomes for each opponent. Small development samples are subject
  to selection effects. No public release, rating or superiority
  claim from this test. Reserve offsets 20–63 for other work.

## SHA-256

- Control 20e17ac60c13145d57367ea7d0715524649a22b65ea6b13b01cbe80d68de891b
- Challenger d3bca64a1ed08261b5b7277f566b70db093e23160deb02dce97d4ac92dfc6821
- Stockfish 19 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd
- Book 1a42693ba2135ef35edc779888b4ec3e2b50b2fcddb300b02c8c7ceed6604b79
- Lock 83176fb33a3ec1dfe1e95ea22920d7c9adc254d1e475712e6c240d73cc381ab2
