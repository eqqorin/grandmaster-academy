# Leaf calibration matches

The [game schedule](SCHEDULE.md) follows the [held-out evaluation](assessment.json).
Only the search evaluation is retuned in this experiment.

| SHA-256 input | Digest |
| --- | --- |
| [Frozen manifest](screen.json) | da156d92d26856c5868f3d57e2a593a7838bb14ced7adda2c9d1a4d248cad3dc |
| Crownforge native | fb3fc898008ced06e89b260db88737101fe3bc9dbbafda6ba8763540da4ef59f |
| Firstpass parent | cb3f694b75a9e115d4d54703e8099f19d4252f6bc2e4aac69fd85dc69225dbc5 |
| Selected weights | bdd67ae76f40fde618e3e7c83cc0ceb431d90613900cde4a291d1b757b8c2844 |
| Stockfish 19 native | 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd |
| [Synthetic opening book](../rookrace/development.pgn) | a156c4256eb1d9977ace6216ef8970c92f15865e08cc9532bfb27f514a9b76ea |
| [Earlier record](../raids/series.json) | 1256ad8af5f80bba527412495ec21644bbec59187817462456f01cdba08594ed |

Play 24 games with colors reversed at offsets 120 through 131 inclusive
after 16 plies. Run a single pair at a time on CPU 6, one search thread
each, with 150 ms requested per move. Use native Stockfish 19 with
Skill Level 20, UCI_LimitStrength false, nn-1a298aa575a0.nnue and
pondering off. Enable stage logging for Crownforge. Preserve all games
and timing failures. Zero depth or nodes fails reliability. Recheck
every such Crownforge turn at the four [fixed budgets](delay.py).
Next play the same build against firstpass at offsets 132 through 151,
both colors, 24,000 nodes per move each, two workers. Never interrupt
a schedule on account of a win or loss. Independently replay both
PGNs. These games cannot establish a rating
or superiority and cannot authorize promotion or deployment.
