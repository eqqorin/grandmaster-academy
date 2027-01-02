# Pawn pushes that uncover an attack

## The question from round 37

After 18.Bxg7 Rg8 19.Qxh7 O-O-O 20.gxf3, 20…f6 opens the
queen's line from e7 to the bishop on g7. Crownforge expected a
knight capture on c5. The [follow-up](lines.json) starts from the
[original game](../critical.json) with its history intact. Both
20…Nxc5 and 20…f6 left Black ahead in the native reference search.
The respective forced-move estimates at 2.4 million nodes were
+253 and +579 cp for Black.

The [prototype](uncover.rs) protects a quiet pawn push that opens
a rook, bishop or queen attack on an enemy knight, bishop, rook or
queen. It checks the origin rank and both diagonals before the move.
On a diagonal it verifies the slider ray with the pawn advanced.
In ordinary non-check positions these moves escape late-move reductions
and the shallow skip for quiet moves. Evaluation and move legality
are unchanged. There is no position key, expected move or external
engine in the rule.

At **8 million nodes** this change found 20…f6 as Black. It still
chose 20…Nxc5 at 150,000, 600,000 and 2.4 million nodes. The control
chose 20…Nxc5 at every budget. Both builds still chose **18.Bxg7**
as White at all four budgets, missing 18.gxf3.

## Wider screen

We picked up one early decision per game from four completed studies,
in [dispatch](../../dispatch/early.json), [priority](../../priority/early.json),
[quietpairs](../../quietpairs/early.json) and [rookwins](../early.json).
Each study had picked the first maximum suspected regret from up to ten
early moves per game. The same 96 boards appear at both budgets. These
are previously selected development examples. They cannot measure Elo.

Each [search](sample.json) used the integrated control or the isolated
prototype with full history and a new game signal. Each distinct
disagreement was scored with 240,000 requested nodes per option by
the offline reference, from the mover's point of view. Agreements
count as zero in the mean. No mate scores entered the [summary](summary.json).

| Nodes per engine | Unchanged | Better | Equal score, different move | Worse | Mean change over 96 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 150,000 | 83 | 7 | 0 | 6 | −2.35 cp |
| 600,000 | 69 | 15 | 1 | 11 | +1.88 cp |

A [second look](confirmed.json) at **all five changes of at least
100 cp in either direction** used 2.4 million requested nodes per
move. The original direction held in all five. This deeper check
was added after the first comparison. The two sets of scores are
from the same reference model at different budgets.

| Study and game | Control | Trial | 240k difference | 2.4M difference |
| --- | --- | --- | ---: | ---: |
| Dispatch 4 | Nf3 | Rfd1 | −176 | −166 |
| Dispatch 5 | d4 | Nf3 | −181 | −238 |
| Dispatch 22 | a5 | a6 | +147 | +151 |
| Quietpairs 14 | Bb5 | Bd6 | +152 | +185 |
| Rookwins 6 | e3 | Rf8 | −307 | −386 |

**Reject this version.** It helps spot a discovered attack in a deep
search. It still misses the earlier defense and has costly regressions
in the wider sample. Keep the default. No new full-game match was
started for this pilot. No new puzzles, positions or games are added
to the archive.

## Independent opening check

The [separate kingnet study](https://github.com/eqqorin/grandmaster-academy/tree/ce4ad518b31d655e5179b7bc55e16f93160ecd29/engine-core/experiments/kingnet)
has 48 games from 24 opening pairs and two games from move one
against the same native reference, all lost by checkmate. The
[cross-check](overlap.json) replayed all 50 and found no repeated
games among the 776 in the local archive. The two sets of external
openings share no board after 8 or 16 plies, including file and color
reflections. The entire 64-line rookhold book and the 404 kingnet
lines share two positions after 8 plies and none after 16. Exclude
all three kingnet books along with the earlier exclusions in the
next opening generator. Keep separate ledgers for the two branches.

## Reproduce

Use the [original environment](../../rookhold/REPRODUCE.md)
with the archived native control, the capture trial and the pinned
native reference. The independent overlap check requires git object
`ce4ad518b31d655e5179b7bc55e16f93160ecd29` in this checkout.
The [builder](build.sh) starts from `9221a61` in a new directory.
The pilot passed 74 Rust tests and Clippy. Its native and browser
results were identical for 1,279 positions at 10,000 nodes. The
browser returned 197,281 for initial-position perft at depth four.

Run these commands at the repository root with Python and python-chess.

```bash
set -euCo pipefail
D=engine-core/experiments/rookwins
T="$D/uncover"
export PYTHONPATH="$D:${PYTHONPATH:-}" PYTHONDONTWRITEBYTECODE=1
python3 "$T/line.py" --audit | cmp - "$T/lines.json"
python3 "$T/pilot.py" --audit | cmp - "$T/summary.json"
python3 "$T/confirm.py" --audit | cmp - "$T/confirmed.json"
python3 "$T/overlap.py" | cmp - "$T/overlap.json"
```

For fresh searches set `CONTROL` to the default native executable,
`CAPTURE` to the winning-capture executable from rookhold and `REF`
to the native reference. The scripts verify all three hashes.
The first line diagnostic evaluates the capture trial. The pilot
and confirmation evaluate the new rule against the integrated control.

```bash
W=$(mktemp -d engine-core/data/uncover.XXXXXX)
bash "$T/build.sh" "$W"
python3 "$T/line.py" "$CAPTURE" "$REF" | cmp - "$T/lines.json"
python3 "$T/pilot.py" "$W/test" "$CONTROL" "$W/uncover/target/release/uci" "$REF" | cmp - "$T/summary.json"
cmp "$W/test/sample.json" "$T/sample.json"
python3 "$T/confirm.py" "$REF" | cmp - "$T/confirmed.json"
```
