# Quiet pairs development matches

Follow the [plan](PLAN.md) with [validation selection](selection.json)
and all four identity checks below. The current build only changes
search evaluation in the scratch copy.

| SHA-256 input | Digest |
| --- | --- |
| [Frozen manifest](screen.json) | 8b9cd65f8413ebc2d1719f8d2d653514bad1113453fdcceec027d1f7bbc5828e |
| Crownforge native | 8cb07ec547c06caf3e76cf0d05586f6984ae2c9e6706022469bda173dd19991f |
| Firstpass parent | cb3f694b75a9e115d4d54703e8099f19d4252f6bc2e4aac69fd85dc69225dbc5 |
| Frozen search weights | 1eee4d721629344812bf688902a43a130fa906a72ccaae50b9815035f6e20b8c |
| Stockfish 19 native | 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd |
| [Synthetic opening book](../rookrace/development.pgn) | a156c4256eb1d9977ace6216ef8970c92f15865e08cc9532bfb27f514a9b76ea |
| [Earlier record](../firstpass/series.json) | e0f8403d8be84a1e843196a769820fc06634f67cf338144d3024ad82b1641ee7 |

Play 24 games with colors reversed at offsets 24 through 35 inclusive
after 16 plies. Run a single pair at a time on CPU 6, one search thread
each, with 150 ms requested per move. Use native Stockfish 19 with
Skill Level 20, UCI_LimitStrength false, nn-1a298aa575a0.nnue and
pondering off. Enable stage logging for Crownforge. Preserve all games
and timing failures. Zero depth or nodes fails reliability. Recheck
every such Crownforge turn at the four [fixed budgets](delay.py).
Next play the same build against firstpass at offsets 36 through 55,
both colors, 24,000 nodes per move each, two workers. Never interrupt
a schedule on account of a win or loss. Independently replay both
PGNs. These games cannot establish a rating
or superiority and cannot authorize promotion or deployment.
