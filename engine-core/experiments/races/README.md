# Can Crownforge afford to search pawn endings more deeply?

**Keep the change experimental.** It scored 23.5/48 against default and lost 16/16 to full native Stockfish 19. The large gain on 50 selected positions shrank to two extra correct moves on 1,024 new diagrams at 4,000 nodes. The same change lost one answer at 32,000 nodes.

## Implementation

The [preregistered development plan](PLAN.md) at b4dd02f, SHA-256 `72cdb631c4b7256dff969beafdb09a632d05fced199a2617983dc10975e69bff`, follows [an unsuccessful preparation attempt](https://github.com/eqqorin/grandmaster-academy/actions/runs/53032294856) with no games. The [successful run](https://github.com/eqqorin/grandmaster-academy/actions/runs/53032766208) fixed the patch context. No changes to the ordinary engine, learned weights or site.

The [private patch](search.patch) and [three new unit tests](races.rs) protect pawn races with up to eight pieces and at least one pawn on its fifth rank or further. No null moves, reverse futility or quiet trimming at these nodes. Reduce the late-move penalty by one ply for king or pawn moves. The build passed 64 Rust tests, starting-position perft at depth four and native versus browser parity on 1,279 positions at 10,000 nodes. Toolchain on the runner was Rust 1.100.1 and wasm-bindgen 0.2.100.

## Complete paired matches

| Opponent | Opening offsets | Per move | Won | Drew | Lost | Pairs ahead / tied / behind |
| --- | --- | --- | ---: | ---: | ---: | --- |
| [Full Stockfish 19](race-external.pgn) | 0–7 | 150 ms | 0 | 0 | 16 | 0 / 0 / 8 |
| [Default Crownforge](race-default.pgn) | 8–31 | 12,000 nodes | 21 | 5 | 22 | 1 / 21 / 2 |

The [logs](matches.json) record two games per opening with reversed colors and 8,349 plies including opening moves. On a shared AMD EPYC 9V74 host, the timed match used one thread per side on logical CPU 3 and ran one game at a time. Median response times were 144.08 and 150.69 ms. All moves reported positive nodes and depth. No measured turn took twice the requested budget. Internal games ran two at a time on CPUs 0 and 1. [Independent JavaScript replay](replay.json) checked each move, both colors, headers, hashes and terminal results in addition to the Python verification. All 16 external games ended by checkmate.

[The full reference](verified.json) used maximum skill, no limiting and no pondering. [Cumulative results](audit.json) cover 288 games in 21 verified PGNs, with 0 wins, 1 draw and 287 losses across different Crownforge builds and clocks. Two reference checksums are tracked separately. The 64 older games without full manifests are outside this series. No individual result or pooled total here establishes superiority.

[Postgame review](tactics.json) checked all 664 Crownforge decisions after the opening. There was no mate in one or two for Crownforge. The only moves allowing mate within two were the last two decisions of each game. No alternative avoided mate within that horizon. Six plies before each checkmate no alternative kept the opponent from forcing mate within three. This does not rule out chances earlier in the games or beyond those horizons.

## Position tests

| Suite | Nodes | Default | Trial | Gains | Losses |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Ordinary, 1,279](test-10000.json) | 10,000 | 1,149 | 1,147 | 5 | 7 |
| [Ordinary, 1,279](test-20000.json) | 20,000 | 1,163 | 1,163 | 3 | 3 |
| [Selected win, 50](../passers/exceptions.json) | 4,000 | 11 | 28 | 20 | 3 |
| Selected win, 50 | 32,000 | 41 | 43 | 3 | 1 |
| [New endgames, 1,024](positions.json) | 4,000 | 896 | 898 | 29 | 27 |
| New endgames, 1,024 | 32,000 | 960 | 959 | 20 | 21 |

Ordinary scores measure first-move agreement. The selected examples were chosen after an earlier comparison. For fresh synthetic endgames, require exactly one move preserving a win or draw, at least three legal moves and no conditional labels. Check every move with the [pinned WDL files](../passers/syzygy.sha256). Engines had no access to these tables. Two intervening files between White's pawns separate these exercises from [previous groups](../continuation/SEPARATED.md). A separate regeneration using python-chess on the original host matched the full sample digest `02e4421465159c23b731e8672118c9850c98f0a5e9c96bc7e4d6757c42d5453f`. Counting only new diagrams brings the total to **13,919,674**. In the report Y means the move preserves the exact outcome, first letter default and second letter trial.

## Reproduction

From the repository root with cached Cargo dependencies, Python chess 1.11.2, Node, the wasm32-unknown-unknown target and wasm-bindgen 0.2.100. The first three checks need no opponent. The fourth needs the exact offline binary used on the runner. For separate experiments use fresh directories, the matching builds and the original command sequence in the [archived workflow](https://github.com/eqqorin/grandmaster-academy/blob/b4dd02f135d41aa14a588725eac208c39ef9f1aa/.github/workflows/crownforge-race-pruning.yml). The checked-in reports contain no binaries.

```bash
set -euo pipefail
E=engine-core/experiments/races
D=$(mktemp -d)
node "$E/replay.mjs" | cmp - "$E/replay.json"
node "$E/tactics.mjs" | cmp - "$E/tactics.json"
python3 "$E/audit.py" | cmp - "$E/audit.json"
mkdir "$D/audit"
python3 "$E/study.py" "$E" "$REFERENCE" --replay "$D/audit"
for report in verified matches; do cmp "$D/audit/$report.json" "$E/$report.json"; done
```
