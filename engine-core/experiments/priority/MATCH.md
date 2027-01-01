# Learned quiet move order matches

Follow the [plan](PLAN.md) with [validation selection](selection.json)
and the pinned inputs below. This build changes early move order in
a scratch copy of the firstpass engine.

| SHA-256 input | Digest |
| --- | --- |
| [Frozen manifest](screen.json) | b568291b850522eb8a0554e7c71f72088133fb5506ec2c88b453d1ceebf79d34 |
| Crownforge native | 0afc5a6b4722fb6a624243b4a6431c881ddd84c1536e6916bd9120ea759115f2 |
| Firstpass parent | cb3f694b75a9e115d4d54703e8099f19d4252f6bc2e4aac69fd85dc69225dbc5 |
| Frozen search weights | f83b8a4c5388e79b629a844a7eb9490e1374aaa2722c1d15d2bcab9ea6ab98d4 |
| Stockfish 19 native | 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd |
| [Synthetic opening book](../rookrace/development.pgn) | a156c4256eb1d9977ace6216ef8970c92f15865e08cc9532bfb27f514a9b76ea |
| [Earlier record](../quietpairs/series.json) | 83b1ab5699fc326b12936e8700b3d67a104d05dbde0805b28b97d336dfd1d11b |

Play 24 games with colors reversed at offsets 56 through 67 inclusive
after 16 plies. Run a single pair at a time on CPU 6, one search thread
each, with 150 ms requested per move. Use native Stockfish 19 with
Skill Level 20, UCI_LimitStrength false, nn-1a298aa575a0.nnue and
pondering off. Enable stage logging for Crownforge. Preserve all games
and timing failures. Zero depth or nodes fails reliability. Recheck
every such Crownforge turn at the four [fixed budgets](delay.py).
Next play the same build against firstpass at offsets 68 through 87,
both colors, 24,000 nodes per move each, two workers. Never interrupt
a schedule on account of a win or loss. Independently replay both
PGNs. These games cannot establish a rating
or superiority and cannot authorize promotion or deployment.
