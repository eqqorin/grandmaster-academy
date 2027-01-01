# Root ordering matches

The [game schedule](SCHEDULE.md) follows the [development pilot](summary.json).
Only quiet root move ordering changes.

| SHA-256 input | Digest |
| --- | --- |
| [Frozen manifest](screen.json) | c454e61a79019ac1b75b20f020f5a2ad203df08507c932a5fe1ee537a62b9267 |
| Crownforge native | b2ace651deb5455c16145386838a2c47a2dcf4284c210a5e1a3ca2bdacf8dad9 |
| Firstpass parent | cb3f694b75a9e115d4d54703e8099f19d4252f6bc2e4aac69fd85dc69225dbc5 |
| Root ordering | 918227a6aac3a702967230a71392cadb4759f6fab5f81eb6460a7a5eefbf7486 |
| Stockfish 19 native | 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd |
| [Synthetic opening book](../rookrace/development.pgn) | a156c4256eb1d9977ace6216ef8970c92f15865e08cc9532bfb27f514a9b76ea |
| [Earlier record](../leaves/series.json) | 2472ff3c2f3d5ad6647a432f38dbe31a709c5a99522195040b45a7dbbfe15a40 |

Play 24 games with colors reversed at offsets 152 through 163 inclusive
after 16 plies. Run a single pair at a time on CPU 6, one search thread
each, with 150 ms requested per move. Use native Stockfish 19 with
Skill Level 20, UCI_LimitStrength false, nn-1a298aa575a0.nnue and
pondering off. Enable stage logging for Crownforge. Preserve all games
and timing failures. Zero depth or nodes fails reliability. Recheck
every such Crownforge turn at the four [fixed budgets](delay.py).
Next play the same build against firstpass at offsets 164 through 183,
both colors, 24,000 nodes per move each, two workers. Never interrupt
a schedule on account of a win or loss. Independently replay both
PGNs. These games cannot establish a rating
or superiority and cannot authorize promotion or deployment.
