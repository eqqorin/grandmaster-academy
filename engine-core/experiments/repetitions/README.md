# What happens on a second visit?

The [default search](../../src/search.rs) uses a twofold shortcut below the root. It gives a repeated position a zero score as soon as the position has appeared once in the visible path. The game itself still uses the proper draw rule. This [isolated trial](search.patch) requires two prior visits below the root and retains the same null-move boundary. More repeated branches can now consume the budget. No change to the default.

## A forced mate that looks like a draw

From `7k/8/5KQ1/8/8/8/8/8 w - - 0 1`, play 1.Qf5 Kg8 2.Qg6+. Black can choose 2…Kh8 3.Qg7# or 2…Kf8 3.Qf7#. The [native comparison](analysis.json) gave 2…Kh8 a draw score at depth 64 because it returns to the starting diagram. The trial saw mate against either move at depth two. On a second circuit of the same line both engines scored 4…Kh8 as a draw. Only the latter return gives a third occurrence.

The [first run](AMENDMENT.md) exposed a conflict with a test that explicitly expects the shortcut. The [next run](https://github.com/eqqorin/grandmaster-academy/actions/runs/53041495037) passed 61 original tests on control and 63 tests on the trial, including the new mate example. One expectation changes only in the temporary trial build and checks both visit counts from the winning and losing sides. The [native build used for play](screen.json) matched WebAssembly on all 1,279 benchmarks at 10,000 nodes, including scores, lines and node counts. Starting position perft passed at depth four.

## Decisions from earlier games

The [inventory](summary.json) covers all 140 games in the eight earlier matches with comparable per-turn records. Of 6,177 Crownforge turns after the openings, 79 could revisit a position for the second time, 75 did, and eight had no other option. That leaves 67 voluntary returns in 38 games, starting at ply 47. None of the 6,177 moves could produce a third occurrence. The reference had 17 such opportunities and played one. The positions and scores of the two sides differ throughout the games, so these frequencies cannot compare strength.

* At 30,000 nodes the control repeated on all 67 decisions. The trial repeated on 45, scoring 43 of those with a nonzero evaluation. At 120,000 nodes it repeated on 54, all with nonzero scores. This is a selected sample. Choosing to repeat can still be best.
* On the 1,279 ordinary benchmarks, the trial solved 1,146 vs 1,149 at 10,000 nodes (eight gains, eleven losses) and 1,165 vs 1,163 at 20,000 (thirteen gains, eleven losses). These are first-move comparisons. The total remains [16,667,618 distinct synthetic exercises](../races/WIDE.md). These retests, the queen example and the match positions add nothing to that count.

[Forcing both choices](choices.json) with the native reference at 600,000 requested nodes covered 52 distinct choices in 24 histories. In the 30,000-node set the new choice received a higher numeric score in eight cases and a lower score in fourteen. At 120,000 nodes those counts were four and nine. All returned evaluations were negative for the player to move. Scores encode mates relative to 5,000 and can include extreme endgame scores. This comparison does not establish a saved or lost game.

## Paired results

The [schedule](MATCH.md) was committed at [faea20e](https://github.com/eqqorin/grandmaster-academy/commit/faea20ec75ea6b35b7946dc16d8715494dae021b) before play. All 32 opening pairs finished, and a second replay using the website's chess library verified [8,945 plies](replay.json) including the book. No adjudicated wins or time forfeits. The trial has no demonstrated strength advantage. Keep the default unchanged.

| Opponent | Opening offsets | Won | Drawn | Lost | Pairs ahead / level / behind |
| --- | --- | ---: | ---: | ---: | --- |
| [Full native Stockfish 19](visit-external.pgn) | 72–79 | 0 | 1 | 15 | 0 / 0 / 8 |
| [Default Crownforge](visit-default.pgn) | 80–103 | 14 | 17 | 17 | 5 / 12 / 7 |

* Against Stockfish both engines used one thread on the same logical CPU, 150 ms per move, no pondering, no strength limit and maximum skill. The [match report](matches.json) records median responses of 146.48 and 154.07 ms, with ten and seven responses at or above 300 ms respectively. Against default the budget was 12,000 nodes per move. The full [development series](series.json) across builds and budgets is 0 wins, 2 draws and 334 losses against Stockfish 19. The earlier 64 games lacking complete manifests remain separate.
* Offsets 104–255 of the [development book](../continuation/development.pgn) remain available. Reserve fresh independent openings for any eventual strength claim.

## Round 74 as White

After 106…Bf2, opposing bishops and locked pawns remained on the board. There had been exactly 100 consecutive plies without a capture or a pawn move. The fifty-move draw survived replay. The [review](bishops.json) reproduced all 98 post-book White decisions at their recorded node counts. The unmodified engine agreed with 53. There was no zero-depth turn in the draw.

The 60,000-node reference screen from White's perspective ranged from −169 to +48 cp. Rechecking the three most favorable readings at 1.2 million requested nodes gave +26 on move 10, +17 on move 28 and 0 on move 65. On move 18, White had only 8,256 reported nodes. Forcing 18.Rxd8 gave −51 compared with −170 for the played 18.Rd5. The later push 27.d6 was the reference choice. The checks found no clear forced win. Individual search scores cannot prove a draw or credit a change for the game result.

## Short threats

The [tactical audit](tactics.json) checked 784 Crownforge decisions against the reference. No forced mate in one or two was available to Crownforge. Two moves allowed mate within two where another move could avoid it at that horizon.

* In round 75 as White, 41.c3 Rxf1+ 42.Kg2 Qe2# followed a response with zero reported depth and nodes. The elapsed time was 452.75 ms. The logs cannot identify what caused that delay. [Fresh searches](interruption.json) at 12,000, 150,000 and 800,000 nodes all preferred Qxe1. The reference agreed, evaluating the position at −1,224 cp before the move. The loss stands.
* In round 79 as White, 37.Bc1 Kg7 38.h5 Qd8# followed a completed depth-seven search. Five alternatives avoided mate within two. A separate check in round 78 found an alternative to 40…e5 that prolonged resistance past three moves.

[The deeper follow-up](followup.json) forced all 15 choices from round 78 and all ten from round 79 at 400,000 requested nodes per choice. The reference reported forced mate against every option. In round 79 Crownforge expected 37…fxg4+ and missed the quiet 37…Kg7. At 600,000 nodes both builds chose Kxg6, which still permits mate in four. In round 78 the trial switched from e5 to Rfe8 at that budget, extending the reported mate from three to five. These are engine evaluations. The shorter horizon counts above come from enumerating legal moves.

The same follow-up revisited the draw. At 1.6 million requested nodes the reference preferred 18.a3 over the 18.Rxd8 it suggested earlier. The clearest shift was on Black's move 26. The match reference had used only 7,361 nodes and played 26…Bh6. Forcing that move in the review returned 0 cp against +131 for 26…g5 from Black's side. On move 29 the alternative Nf3 returned +22 against +6 for the played Nb5 from White's side. This draw includes an apparent missed opportunity for the opponent.

## Reproduction

From the repository root, use Python with chess 1.11.2 and Node to check the evidence. The [regression screen](PLAN.md) also needs Rust and the locked dependencies locally. The [native build](native.sh) for play used Rust 1.101.0 with CPU optimizations and wasm-bindgen 0.2.100. REFERENCE, CONTROL and TRIAL below are absolute paths to the three pinned binaries. Binary digests vary across machines and toolchains.

```bash
set -euo pipefail
R=engine-core/experiments/repetitions
D=$(mktemp -d)
node "$R/replay.mjs" | cmp - "$R/summary.json"
node "$R/replay.mjs" --cases > "$D/cases.json"
node "$R/../races/replay.mjs" --repetitions | cmp - "$R/replay.json"
node "$R/../races/tactics.mjs" --repetitions | cmp - "$R/tactics.json"
python3 "$R/check.py" | cmp - "$R/check.json"

# With the original binaries, audit the games and recheck the selected decisions.
python3 "$R/paired.py" "$R" "$REFERENCE" --audit "$D/audit"
for f in matches verified series; do cmp "$D/audit/$f.json" "$R/$f.json"; done
python3 "$R/recheck.py" "$D/cases.json" "$REFERENCE" > "$D/choices.json"
mkdir "$D/native"
ln -s "$TRIAL" "$D/native/trial-uci"
python3 "$R/../scouts/interruption.py" --repetitions "$D/native" "$REFERENCE" > "$D/interruption.json"
python3 "$R/followup.py" "$CONTROL" "$TRIAL" "$REFERENCE" > "$D/followup.json"
python3 "$R/bishops.py" "$R/visit-external.jsonl" "$CONTROL" "$TRIAL" "$REFERENCE" > "$D/bishops.json"
```

The [paired runner](paired.py) used the [frozen schedule](MATCH.md) with a new data directory and the native trial. Do not duplicate those openings as a fresh sample. The evidence is for development. The live engine, tests, networks and website remain unchanged.
