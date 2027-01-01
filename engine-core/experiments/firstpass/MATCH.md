# First iteration development match

The [plan](PLAN.md) governs candidate selection. Use the tagged private
table and the positional tie break.

| SHA-256 input | Digest |
| --- | --- |
| [Frozen manifest](screen.json) | a57b658c88fb60a64b77f636943db8b846e0474f73effe7fa0bacfb38b397bec |
| Crownforge native | cb3f694b75a9e115d4d54703e8099f19d4252f6bc2e4aac69fd85dc69225dbc5 |
| Stockfish 19 native | 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd |
| [Synthetic opening book](../rookrace/development.pgn) | a156c4256eb1d9977ace6216ef8970c92f15865e08cc9532bfb27f514a9b76ea |
| [Earlier record](../rookrace/lanes/series.json) | 189367e12a075ea4bec98f95dd933dbbe697850cae418d0a5df502fecb6dc2c7 |

Play 24 games with colors reversed at offsets 12 through 23 inclusive
after 16 plies. Run a single pair at a time on CPU 6, one search thread
each, with 150 ms requested per move. Use native Stockfish 19 with
Skill Level 20, UCI_LimitStrength false, nn-1a298aa575a0.nnue and
pondering off. Enable stage logging for Crownforge. Preserve all games
and timing failures. Zero depth or nodes fails reliability. Recheck
every such Crownforge turn at the four [fixed budgets](delay.py).
Independently replay the PGN. This series cannot establish a rating
or superiority and cannot authorize promotion or deployment.
