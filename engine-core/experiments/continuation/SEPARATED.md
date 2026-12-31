# Separated pawns and unique winning or drawing moves

**2,143,712 new exercises.** Starting from [11,774,938](../passers/README.md), the total is **13,918,650 distinct synthetic diagrams**. A file reflection is a different board arrangement in this count. These compositions are closely related. We check board legality without claiming full reachability from a historical game. Counts exclude node visits, discarded diagrams, alternative moves, repeated searches, openings and engine games.

White has a king and two pawns with one empty file between their files. Each pawn starts on rank five or six. Black has a king and one knight, bishop or rook. White to move, neither king in check, halfmove clock zero, no castling or en passant. The [first solver](separated.c) enumerates placements directly and probes the Syzygy win/draw/loss tables. Require at least three legal choices and exactly one move that wins, or exactly one move to draw when every other move loses. Exclude any position with conditional results in the choices. None of the eligible lists had conditional results. The pawn files separate this family from the adjacent-pawn exercises. The earlier forks, skewers and mates used different material.

| Black piece | Legal diagrams screened | Only win | Only draw | Legal choices rechecked |
| --- | ---: | ---: | ---: | ---: |
| Knight | 4,260,534 | 651,390 | 154 | 4,684,874 |
| Bishop | 4,064,632 | 727,328 | 0 | 5,199,172 |
| Rook | 3,707,392 | 557,954 | 206,886 | 5,133,676 |
| Total | 12,032,558 | 1,936,672 | 207,040 | 15,017,722 |

[All 12 groups and checksums](sample.json) are reproducible from the generator. The raw streams stay in ignored scratch space. Each ten-byte record contains piece kind (1 knight, 2 bishop, 3 rook), layout, left file, White king, Black king, Black piece, key origin, key destination, White outcome (4 win, 2 draw) and move count. Files start at zero, a1 is zero. Layout bit zero raises the left pawn to rank six and bit one raises the right pawn. The enumeration visits each ordered tuple once.

For every accepted record the [Rust checker](reprobe.rs) verifies strict ordering, board occupancy, check status, all legal moves, key uniqueness and exact resulting outcomes. It uses Crownforge's own move generator in a private copy of the crate and calls [a small C bridge](reprobe.c) to look up every successor. The first solver uses Fathom's root move generator. Both rely on the same WDL tables and Fathom lookup code. The C bridge is excluded from the match builds and production.

## Unassisted play

The [sample](sample.py) took the 64 smallest SHA-256 values of the ASCII prefix `separated-01` followed by the record in each piece, layout and outcome group, or all positions when fewer were available. Python-chess independently checked each board, key and all 7,562 legal moves across 1,178 positions. It read the same tables through its own decoder. The sampling gives extra weight to rare classes. In particular, it includes all 154 knight drawing exercises. Players searched without the five-piece tables.

| Correct at 4,000 nodes | Default | Combined |
| --- | ---: | ---: |
| Only winning move | 709/768 | 708/768 |
| Only drawing move | 285/410 | 286/410 |
| Total | 994/1,178 | 994/1,178 |

In the [results](sample.json), pairs give the default and combined outcome in that order, W for win, D for draw and L for loss. Each error row lists the sample index, packed record in hex, pair and both UCI moves. There were 59 wins and 120 saves both builds missed. [Larger budgets](recover.json) retested all 179 of these shared misses. Each Y denotes a recovered key.

| Keys recovered | Default at 32k | Combined at 32k | Default at 128k | Combined at 128k |
| --- | ---: | ---: | ---: | ---: |
| Winning (59) | 28 | 28 | 38 | 40 |
| Drawing (120) | 61 | 55 | 76 | 73 |

The larger budget still left 18 winning and 41 drawing keys missed by both builds. These cases are useful for studying pawn-race evaluation and defensive search. They are already in the distinct count. This study provides no estimate of rating change.

## Reproduction

From the repository root use the same external Fathom checkout and 12 Syzygy files as the [passer study](../passers/README.md). Both scripts check their versions. All tools operate offline. CONTROL and BOTH are native UCI executables from the [match study](FOLLOWUP-RESULTS.md).

```bash
set -euo pipefail
E=engine-core/experiments/continuation
D=$(mktemp -d)
bash "$E/separated.sh" "$D" "$FATHOM" "$TABLES"
bash "$E/reprobe.sh" "$D" "$FATHOM" "$TABLES"
export SYZYGY_DIR="$TABLES"
for k in 1 2 3; do
    "$D/check/target/release/reprobe" < "$D/$k.bin" > "$D/$k.recheck"
done
python3 "$E/sample.py" "$D" "$TABLES" "$CONTROL" "$BOTH" > "$D/sample.json"
cmp "$D/sample.json" "$E/sample.json"
python3 "$E/recover.py" "$TABLES" "$CONTROL" "$BOTH" > "$D/recover.json"
cmp "$D/recover.json" "$E/recover.json"
```
