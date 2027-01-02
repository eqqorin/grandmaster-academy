# Testing the winning-capture rule in complete games

**Keep the integrated control.** The capture-only trial lost all
24 games against full-strength native Stockfish 19 by checkmate.
It scored 20/40 against the default. [All 20 control pairs](differences.json)
had identical move sequences with colors reversed.

[Registered schedule](https://github.com/eqqorin/grandmaster-academy/commit/bb5d91e5238a0f319a1684037352f7af0719716e) · [Frozen inputs](lock.json) · [Build instructions](../rookhold/REPRODUCE.md) · [Seven exercises](winning-captures.pgn)

## What this trial tests

The [new rule](../rookhold/trade.py) recognizes a root capture into a
won rook versus pawn ending. It is separate from the earlier draw
trial. It can also influence emergency selection when there is no
completed iteration. It runs entirely in Crownforge. Both builds were
derived from the same integrated control. The external opponent was
used only in offline development.

Both native and browser engines recovered seven unique winning moves
at 12,000 nodes, with [no regressions in these tests](../rookhold/captured.json).
The [exercise PGN](winning-captures.pgn) gives all seven positions,
the prior drawing move and every drawing reply to it. Black has a
single win at each root. The [exporter](drills.py) independently
checked the replies with Syzygy and replayed each variation. None
of these are wins over an opponent. The total remains **50,735,783
distinct synthetic exercises**.

## Game record

| Opponent | Budget per move | Pairs | Wins | Draws | Losses |
| --- | --- | ---: | ---: | ---: | ---: |
| [Full Stockfish 19](rookwins-external.pgn) | 150 ms | 12 | 0 | 0 | 24 |
| [Default Crownforge](rookwins-parent.pgn) | 24,000 nodes | 20 | 10 | 20 | 10 |

The [external log](rookwins-external.jsonl) covers book offsets 32–43
and the [control log](rookwins-parent.jsonl) covers 44–63. One CPU,
one thread per engine, no pondering, maximum skill, no strength limit.
The fixed-node control used two concurrent games on the same host.
Both engines searched every move. The [independent PGN check](replay.json)
replayed 8,800 plies. The 64-opening [book](../rookhold/development.pgn)
is exhausted. Use new openings for any further matches.

The [material audit](reach.json) found zero rook-versus-pawn positions
on the board during the 24 external games. Two control games reached
that material but neither entered through a marked winning trade.
The puzzle gains had no observable effect on control moves. This
audit does not count internal search nodes.

The [archive replay](all-external.json) verifies **0 wins, 3 draws,
773 losses** in 43 series and 388 opening pairs. The 612 games with
search logs include 16 unsearched Crownforge turns in 27,053. All of
these failures came before this trial. Keep this as a cumulative record
of different builds and budgets. No offline copy of Torch was available.

## Clock variation

The workspace reconnected between the two external matches. Both
engines reported fewer nodes per move in this run at the same
requested 150 ms. The control experiment has fixed node counts.

| Median per turn | Prior draw trial | Capture trial |
| --- | ---: | ---: |
| Crownforge nodes | 148,416 | 29,376 |
| Stockfish nodes | 62,569 | 13,509.5 |
| Crownforge elapsed ms | 145.74 | 153.665 |
| Stockfish elapsed ms | 152.99 | 161.97 |

The [timing record](timing.json) includes the first ten decisions and
whole games. Engine implementations count nodes differently. Compare
the same engine across runs. Different openings and scheduling prevent
attributing this variation to the capture rule. Neither timed run is
a controlled speed comparison.

## Which early decisions deserve more work?

The [diagnostic](DECISIONS.md) checked the first ten Crownforge moves
in each external game. It selected the largest suspected gap per game
at 24,000 reference nodes, then evaluated each distinct proposed move
at 240,000 reference nodes. [Twelve of 24](decisions.json) still
trailed the reference choice by at least 100 cp. No mate scores
entered that comparison. The selection process emphasizes likely
mistakes. The results cannot estimate an average cost per move.

| Cold Crownforge search | Better than played | Same reference score | Worse | Still at least 100 cp behind |
| --- | ---: | ---: | ---: | ---: |
| 150,000 nodes | 13 | 10 | 1 | 4 |
| 600,000 nodes | 16 | 7 | 1 | 3 |
| 2,400,000 nodes | 17 | 5 | 2 | 5 |

The largest persistent miss occurred in [round 37](rookwins-external.pgn).
White played 18.Bxg7, allowing …Rg8. The alternative was 18.gxf3,
eliminating Black's pawn on f3. Crownforge repeated the bishop capture
at all three budgets. The [recorded lines](early.json) show a 375 cp
gap between these two choices at the 240,000-node confirmation.
That is a reference evaluation of this position. Even the preferred
move scored below equality for White.

The [short mate check](tactics.json) found no forced mate for
Crownforge in one or two moves across 1,176 decisions. Twice an
alternative could avoid allowing mate within two moves. An escape
from a short mate can still be a lost position.

A [deeper check](critical.json) kept the original game history.
At 8 million nodes Crownforge still played 18.Bxg7. From White's
perspective its separate searches after each move gave −105 cp for
18.Bxg7 and −153 cp for 18.gxf3. Stockfish preferred 18.gxf3 and
scored those same moves at −538 and −152 cp in restricted searches.
Each follow-up requested 2.4 million nodes. The two engines agreed
on the first five plies of the bishop line, then Crownforge expected
20...Nxc5 where Stockfish played 20...f6 in its analysis. Investigate
the cost of leaving White's king in the center before adjusting search.
One postgame example cannot establish the cause.

## Reproduce

Use a clean checkout at this study and the
[rookhold build instructions](../rookhold/REPRODUCE.md), including
its capture-only follow-up. The paths below use its scratch directory
`W`, the pinned native Stockfish binary `REF` and the local 16-file
WDL directory `TB`. No human games or live services are used.

To audit the archived games and diagnostics without playing again, run
the following commands at the repository root.

```bash
set -euo pipefail
export PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1
D=engine-core/experiments/rookwins
python3 "$D/run.py" --check "$REF"
python3 "$D/replay.py" replay | cmp - "$D/replay.json"
python3 "$D/replay.py" tactics | cmp - "$D/tactics.json"
python3 "$D/recount.py" "$REF" | cmp - "$D/all-external.json"
python3 "$D/reach.py" "$W/capture/trial/wins.bin" "$TB" | cmp - "$D/reach.json"
python3 "$D/delay.py" "$D" --audit | cmp - "$D/delay.json"
python3 "$D/splits.py" --audit | cmp - "$D/differences.json"
python3 "$D/timing.py" --audit | cmp - "$D/timing.json"
python3 "$D/drills.py" "$TB" | cmp - "$D/winning-captures.pgn"
python3 "$D/critical.py" --audit
python3 "$D/early.py" --audit | cmp - "$D/decisions.json"
```

To repeat the postgame searches on the same positions in an
independent environment, use the capture engine, including the same
game-history handling. The cold comparison runs are deterministic.

```bash
C="$W/capture/trial/target/release/uci"
python3 "$D/critical.py" "$C" "$REF" | cmp - "$D/critical.json"
python3 "$D/early.py" "$C" "$REF" | cmp - "$D/early.json"
python3 "$D/delay.py" "$D" "$C" "$REF" | cmp - "$D/delay.json"
python3 "$D/splits.py" "$REF" | cmp - "$D/splits.json"
```

Only after verifying that these experiments are no longer running,
a separate clock replication can use an idle CPU 6. Use an unused
folder and do not aggregate a duplicate set of openings. Clock results
can vary. A zero-depth turn is retained and the audit exits with
status 2 after saving the reliability failure.

```bash
R=$(mktemp -d engine-core/data/rook-replay.XXXXXX)
python3 "$D/run.py" --play "$R/games" "$REF" "$C" "$W/control/target/release/uci"
python3 "$D/run.py" --audit "$R/games" "$REF" "$R/results"
```
