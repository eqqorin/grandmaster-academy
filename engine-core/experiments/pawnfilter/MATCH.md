# Capture history matches

The [game schedule](CAPTURE.md) follows the [development checks](compare.json).
Only capture ordering changes. The two speed shortcuts are absent.

| SHA-256 input | Digest |
| --- | --- |
| [Frozen manifest](lock.json) | ec84ed758a5b4d9d5cab5a52a31b5fbb00a7aa04730997449bc971e72f966f32 |
| Crownforge native | 4604375d41207514ada13f2e7b815485a7d60de31ef2ad934166326613863f66 |
| Firstpass parent | cb3f694b75a9e115d4d54703e8099f19d4252f6bc2e4aac69fd85dc69225dbc5 |
| Capture history | ade9b9f8b95c65d0aacf0a36c4bfd4459a210e4923b0cfc0080e1be478ba5333 |
| Stockfish 19 native | 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd |
| [Synthetic opening book](../rookrace/development.pgn) | a156c4256eb1d9977ace6216ef8970c92f15865e08cc9532bfb27f514a9b76ea |
| [Earlier record](../rootcost/series.json) | ed0d888ceba01131b5fef5568ccb2e77ef47b32605b732f25605dd9c92fffa00 |

Play 24 games with colors reversed at offsets 184 through 195 inclusive
after 16 plies. Run a single pair at a time on CPU 6, one search thread
each, with 150 ms requested per move. Use native Stockfish 19 with
Skill Level 20, UCI_LimitStrength false, nn-1a298aa575a0.nnue and
pondering off. Enable stage logging for Crownforge. Preserve all games
and timing failures. Zero depth or nodes fails reliability. Recheck
every such Crownforge turn at the four [fixed budgets](delay.py).
Next play the same build against firstpass at offsets 196 through 215,
both colors, 24,000 nodes per move each, two workers. Never interrupt
a schedule on account of a win or loss. Independently replay both
PGNs. These games cannot establish a rating
or superiority and cannot authorize promotion or deployment.
