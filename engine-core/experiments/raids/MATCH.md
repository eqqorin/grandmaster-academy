# Queen capture extension matches

The [game schedule](SCHEDULE.md) follows the [pilot](summary.json).
Only the extra search depth after specific queen captures is enabled.

| SHA-256 input | Digest |
| --- | --- |
| [Frozen manifest](screen.json) | 597288b9289d1a7b3b247be543377073d134311dd77167a151e2bb0c34dd6f7a |
| Crownforge native | bb3e2672eb7672d3ef96535483bd06c88ac1aa1182af376bbdf43169f776ee6a |
| Firstpass parent | cb3f694b75a9e115d4d54703e8099f19d4252f6bc2e4aac69fd85dc69225dbc5 |
| Queen capture rule | b8834d2f9c99c77ed8e32059ac335c4294ef20dc3108df0eed55fcf39005fb9f |
| Stockfish 19 native | 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd |
| [Synthetic opening book](../rookrace/development.pgn) | a156c4256eb1d9977ace6216ef8970c92f15865e08cc9532bfb27f514a9b76ea |
| [Earlier record](../priority/series.json) | 00663468c46f9ab5b9ebf6ae5469079d16763ce9bb826884a5d87eccf384c9a3 |

Play 24 games with colors reversed at offsets 88 through 99 inclusive
after 16 plies. Run a single pair at a time on CPU 6, one search thread
each, with 150 ms requested per move. Use native Stockfish 19 with
Skill Level 20, UCI_LimitStrength false, nn-1a298aa575a0.nnue and
pondering off. Enable stage logging for Crownforge. Preserve all games
and timing failures. Zero depth or nodes fails reliability. Recheck
every such Crownforge turn at the four [fixed budgets](delay.py).
Next play the same build against firstpass at offsets 100 through 119,
both colors, 24,000 nodes per move each, two workers. Never interrupt
a schedule on account of a win or loss. Independently replay both
PGNs. These games cannot establish a rating
or superiority and cannot authorize promotion or deployment.
