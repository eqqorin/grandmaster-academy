# Rook lifts and queen attacks

The [screening plan](https://github.com/eqqorin/grandmaster-academy/blob/ab5e7b0607930e9b1807bd4bf4cdff6f6a4e068e/engine-core/experiments/lifts/PLAN.md) came before the comparisons. The [match schedule and binary hashes](https://github.com/eqqorin/grandmaster-academy/blob/db53563a343049608ac646cfadf9b8d61aab5341/engine-core/experiments/lifts/MATCH.md) came before play. This entire study runs outside the shipped engine.

## What changed

In [06O8q](../shelter/regression.json), 24.Qxg6+ Kf8 allows 25.Ra3. That quiet move brings a rook into the attack. [Three builds](prepare.py) start with the same central pawn cover change. Each uses a [geometric test](lifts.rs) for an advanced queen near the enemy king and a rook that can support it directly or by moving across an open rank. A clear path does not guarantee a safe move.

* **Order** searches a qualifying quiet lift ahead of killer moves and protects it from quiet pruning and late move reductions.
* **Value** awards 24 centipawns once per side for having the formation.
* **Combined** does both.

The [combined build](sacrifice.json) played 24.Qxg6+ at all eight doubling budgets from 10,000 to 1,280,000 nodes. It still chose 24.Nxg6 at 4,000. When searched separately after 24.Qxg6+ Kf8, the [order and combined builds](comparison.json) first found 25.Ra3 at 20,000 nodes among the limits tested. The previous build needed 320,000. At 10,000 and 20,000 nodes the combined build still predicted 25.Qh6+ from the original position. The correct first move alone would hide that difference.

## Tactical screen

Counts show correct first moves. The first two columns use the same 1,279 benchmark positions at two budgets. The last two use the 80 new compositions. Each position counts once in its respective set.

| Build | 10,000 nodes | 20,000 nodes | 500 nodes | 4,000 nodes |
| --- | ---: | ---: | ---: | ---: |
| Default | 1,149 | 1,163 | 11 | 80 |
| Central pawn cover | 1,150 | 1,165 | 10 | 80 |
| Order | 1,151 | 1,167 | 12 | 80 |
| Value | 1,151 | 1,167 | 11 | 80 |
| Combined | 1,151 | 1,169 | 13 | 80 |

Combined won the screen. Compared with default it gained four and lost two at 10,000 nodes, then gained eight and lost two at 20,000. The [independent comparison](costs.json) used 240,000 requested nodes per forced choice. It favored the benchmark move on all 15 distinct changes. **06dkb** regressed twice. The trial played 31.Qg6 (−6 cp) where 31.Rxg7 scored +587 cp. The other misses were 0MioD at 10,000 and 02nDq at 20,000. Keep these losses for future testing.

All three builds passed the 64 Rust tests and Clippy with warnings denied. The [selected build](parity.txt) matched native and WebAssembly at 10,000 nodes on all 1,279 positions and passed perft to depth four.

## New compositions

[Enumeration](study.mjs) placed a black king on a8 through d8, a white queen a knight jump away, a white rook on the first two ranks, a nearby black pawn on rank six or seven, and a white king. From 64,320 placements, 53,759 legal candidates yielded [40 unique quiet rook lifts](diagrams.json) forcing mate in two. Adding a black pawn, knight, bishop, rook or queen to these diagrams gave 11,227 placements. Of 9,213 legal candidates, [40 more](defenders.json) passed, all with the extra pawn. A preliminary generator dropped the sixth piece. Those results were discarded, the material check corrected, and both sets regenerated.

The [independent verifier](certify.py) checked [2,993 legal first moves](certified.json) across all 80 retained diagrams. Each contains one winning key, no immediate mate and one legal reply to the key. For example, in `1k6/p2Q4/8/8/8/8/8/RK6 w - - 0 1` the solution is 1.Ra6 Ka8 2.Qc8#. These related positions test a specific idea. They are distinct by board and material but provide little evidence of general strength. The [previous total](../races/WIDE.md) of 16,667,618 increases to **16,667,698**. Repeated searches, rejected candidates and game analysis add zero.

## How often did it matter?

The [prior 368 games](archive.json) offered Crownforge 96 legal lifts on 45 of 16,299 turns in 22 games. It played two. Stockfish had 603 choices on 247 of 16,483 turns in 91 games and played seven. The engines faced different positions. Across [184 opening pairs](choices.json) the engines diverged immediately after the book in 91 pairs. On the first different move Crownforge entered the opposing half 40 times and castled 13 times, compared with 25 and 17 for Stockfish.

[Full-history analysis](opportunities.json) compared the actual move and every available lift on those 45 Crownforge turns. The 139 distinct searches each requested 64,000 nodes from native Stockfish 19. The best lift scored higher eight times, tied twice and scored lower 35 times. Even the best of the eight improvements left Crownforge at −220 cp or worse. No case reached the planned deeper search threshold of a 50 cp gain with at least −150 cp remaining.

## Paired results

[All 64 games](matches.json) finished. Two independent implementations replayed [8,857 plies](replay.json) including the openings.

* [Native Stockfish 19](lift-external.pgn) checkmated Crownforge in all 16 games. Both engines ran on one logical CPU with 150 ms requested per move, maximum skill and no pondering. Median wall times were 145.79 ms for Crownforge and 152.83 ms for Stockfish. Seven and five searches respectively took at least 300 ms. No time forfeits counted.
* [Default Crownforge](lift-default.pgn) faced the combined trial at 12,000 nodes per move. The trial scored **26/48** with 19 wins, 14 draws and 15 losses. Across 24 pairs it led in seven, tied 13 and trailed in four. That small sample is inconclusive.

The [move audit](report.json) found **zero qualifying lifts** for Crownforge in its 718 played turns against Stockfish. Stockfish had eight opportunities and played none. Changes lower in the search tree can still affect moves. The combined build made one lift against default in 3,195 turns. Five of the 24 internal pairs followed identical moves.

The [mate audit](tactics.json) found no missed mate in one or two for Crownforge. Two moves could have avoided mate within two, and one more could have held out beyond mate in three. [Rechecking all ten alternatives](delays.json) at 160,000 requested nodes per choice found forced mate against Crownforge in every case. In round 171, 46.Kf3 delayed mate from two to four moves. In round 173, 48.Kg2 extended three to five. In round 175, 32.Re4 and 32.Rg1 each extended two to three. These positions offer no evidence of a missed win.

The [verified archive](series.json) covers 384 games across builds and 192 distinct paired opening positions against native Stockfish 19. There are **0 wins, 2 draws and 382 losses**. Of those games, 364 used 150 ms, 12 used 250 ms and eight used 350 ms per move. Earlier matches lacking full records remain separate. This is a development archive. Keep the default and live site unchanged. Offsets 200–255 remain unused in this book.

## Earlier mistakes worth testing

For [each of 192 pairs](branches.json), replay both games until the first different move. Compare the two actual choices from that common position, including the preceding moves. The same native Stockfish 19 binary judged every move separately with a fresh search. As one of the players also serves as judge, these estimates are exploratory. No paired game or exercise has been added by this analysis.

At 32,000 requested nodes per move, the judge preferred Stockfish's choice 157 times, tied five and preferred Crownforge's 30 times. The median gap was 15.5 cp. In [34 pairs](gaps.json) the gap reached 50 cp. Rechecking the ten largest at 320,000 nodes retained all ten above 50 cp. Only those ten received the second pass. Choosing positions this way inflates apparent errors and cannot establish a rating.

Two errors persisted in the combined build at both 150,000 and 600,000 nodes.

* [Round 43](../center/centralrisk-external.pgn), White to move. After 10.Nd5 the trial expected 10…Qd6. The reference gave 10…Nxd5 11.cxd5 Nb4 and scored 10.Nd5 at −255 cp and 10.Be2 at +11. Test why the exchange on d5 followed by a knight attack on the queen was missed.
* [Round 101](../continuation/combined/both-external.pgn), White to move. Both builds played 9.Bb5+ at both budgets. The reference scored it −254 cp after 9…c6, compared with −21 for withdrawing the other bishop with 9.Bc1. A useful next test is whether the search overlooks defensive retreats while following checks.

The first attempt to summarize these comparisons resolved an unrelated module with the same name and failed its validation step. The corrected script uses the same variation checker as the tactical screen. The full comparison was rerun, then checked against the archived games. Only the completed run is recorded.

## Reproduce

Run at the repository root with the project Node dependencies and python-chess installed. For the match audit use the pinned native reference as `REF`. The first four commands regenerate the study inputs. Generation can take several minutes.

```bash
set -eo pipefail
L=engine-core/experiments/lifts
V=$(mktemp -d)
node "$L/study.mjs" games | cmp - "$L/archive.json"
node "$L/study.mjs" choices | cmp - "$L/choices.json"
node "$L/study.mjs" generate | cmp - "$L/diagrams.json"
node "$L/study.mjs" defenders | cmp - "$L/defenders.json"
node "$L/study.mjs" prove
python3 -B "$L/certify.py" | cmp - "$L/certified.json"
python3 -B "$L/validate.py" | cmp - "$L/check.json"
node "$L/../races/replay.mjs" --lifts | cmp - "$L/replay.json"
node "$L/../races/tactics.mjs" --lifts | cmp - "$L/tactics.json"
python3 -B "$L/delays.py" --audit | cmp - "$L/delays.json"
python3 -B "$L/branches.py" --audit | cmp - "$L/gaps.json"
python3 -B "$L/report.py" | cmp - "$L/report.json"
python3 -B "$L/match.py" "$L" "$REF" --audit "$V/audit"
for f in matches series verified; do cmp "$L/$f.json" "$V/audit/$f.json"; done
```

To repeat the screen, supply the unmodified UCI binary as `CONTROL` and the [central pawn cover build](../shelter/README.md) as `PARENT`. Binary digests depend on CPU and toolchain. Use the cached locked dependencies, Rust with the wasm32-unknown-unknown target, and matching wasm-bindgen CLI. The original trials used native CPU optimization for UCI.

```bash
export CONTROL PARENT
V=$(mktemp -d)
bash "$L/build.sh" "$V"
for name in order value combined; do
  cargo clippy --locked --manifest-path "$V/$name/shelter/Cargo.toml" --all-targets -- -D warnings
done
python3 -B "$L/probe.py" "$CONTROL" > "$V/default.json"
python3 -B "$L/probe.py" "$PARENT" > "$V/shelter.json"
bash "$L/bench.sh" "$V"
bash "$L/browser.sh" "$V"
python3 -B "$L/../shelter/sacrifice.py" "$V/combined-uci" | cmp - "$L/sacrifice.json"
python3 -B "$L/costs.py" "$V" "$REF" | cmp - "$L/costs.json"
python3 -B "$L/delays.py" "$REF" | cmp - "$L/delays.json"
python3 -B "$L/branches.py" "$CONTROL" "$V/combined-uci" "$REF" | cmp - "$L/branches.json"
python3 -B "$L/review_lifts.py" "$REF" | cmp - "$L/opportunities.json"
```
