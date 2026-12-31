# Combining central king exposure with correction history

Plan recorded before play on 2026-12-31. Parent `1964b9a`. No changes to the deployed engine. Use the independent temporary copy from the [central king experiment](../center/README.md) and enable the original `correction-history` switch there. Keep the earlier parameter values fixed.

Use zero-based offsets from [128 synthetic openings](../forks/development.pgn). The earlier trials end at offset 61. Test these new ranges separately. Each opening has 16 plies and is played in both colors. Do not stop after a favorable result. Replay all games to verify their terminations. Neither a time forfeit nor a score adjudication counts.

| Opponent | Offsets | Pairs | Budget per move |
| --- | --- | ---: | --- |
| Native Stockfish 19 | 62–71 | 10 | 150 ms |
| Unmodified default | 72–95 | 24 | 12,000 nodes |
| Correction history alone | 96–107 | 12 | 12,000 nodes |

For the timed match use CPU 6, one game at a time and one thread each, full native reference at its maximum skill without strength limiting or pondering. Use the same measured host and identical requested time per move. Fixed-node pairs use two simultaneous games, each with one thread per engine. These are development games. Superiority would require a separate, statistically powered paired test and replication on new openings.

Run all 1,279 ordinary tactical checks at 10,000 nodes. Compare with the same control at 20,000 nodes as a sensitivity check. Recheck the decisive positions from the earlier game with both builds. Require no illegal moves, a complete paired archive, and native and browser agreement before drawing conclusions. The saved tactical positions measure repeat behavior and are excluded from any claim of new unique puzzles or playing strength.
