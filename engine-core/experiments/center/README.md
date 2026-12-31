# Central king exposure

The [round 85 review](../forks/trace.json) suggested that Crownforge sometimes overvalues a captured pawn while its king is still on an open central file. This trial is based on `56d5b2e`. Its [builder](build.sh) applies the [search-only change](central.patch) to a separate temporary copy and checks the input source digest. The website, production evaluation and network weights are unchanged.

## Proposed term

Apply [the additional penalty](center.rs) only when the king is on the d- or e-file against a queen and at least one rook. Add 12 cp of risk if neither of the next two squares on the file contains a friendly pawn, 22 cp for a file clear of pawns, a further 22 cp for an opposing queen or rook on that open file and 9 cp for an open neighboring central file. Use the difference between sides, tapered by the material phase. The maximum penalty for one side is 65 cp. A rook or queen on the same file can be blocked by other pieces. The term measures exposure and does not assume an actual check. No position keys or expected moves are part of the evaluation.

## Plan

* Play six pairs with both colors against native Stockfish 19 at a requested 150 ms per move, one thread each, one game at a time on CPU 6. Use zero-based offsets 40–45 of the [new synthetic opening book](../forks/development.pgn). Complete all pairs whatever the intermediate results.
* Compare the candidate to the default using 8,000 nodes per move over 16 more pairs, offsets 46–61. Use two concurrent games. No resignation, time forfeits or score adjudication.
* Compare all 1,279 ordinary non-mate-in-one puzzles at 10,000 nodes. Replay the three diagnostic decisions from the single-view game at four budgets. After seeing a positive puzzle result, rerun the suite in its original order at 10,000 and 20,000 nodes. These follow-ups reuse the same puzzles.

## Diagnostic decisions

The [three decision retries](critical.json) start from fresh positions, without the earlier game history. The four columns give the central king trial's first moves. The reference column comes from the earlier million-node reviews.

| Black to move | Reference | 60,000 nodes | 240,000 nodes | 960,000 nodes | 3,840,000 nodes |
| --- | --- | --- | --- | --- | --- |
| 18 | h6 | exf3 | exf3 | O-O | exf3 |
| 19 | Bc5 | fxg2 | Bc5 | Bc5 | Bc5 |
| 22 | O-O | Ng4 | Nxh5 | Nxh5 | Rg8 |

The control and single-view model both found 19…Bc5 at all four retry budgets. The actual timed game differed. None of the three builds found 18…h6 or 22…O-O at these budgets. Even 64 times the smallest search allowance did not resolve those two decisions.

In a [deeper follow-up](defense.json), the default and trial both searched 15,360,000 nodes at move 22. Each reached depth 15 and chose 22…Rg8. Both anticipated 23.Bd6 and evaluated the position in Black's favor (+103 and +70 cp respectively). Starting fresh immediately after each candidate move and giving White 960,000 nodes also left both builds preferring the rook move. The [earlier review](../forks/trace.json) strongly preferred castling. The disagreement persists when the search starts after the move, so move ordering at the original root cannot fully explain this miss.

## Tactical and match results

The [first run](puzzles.json) improved from 1,149 to 1,154 first moves at 10,000 nodes. [Repeating the test in file order](retest-10000.json) reproduced all five gains and zero losses. The changed answers were Qf4+, c4, Rd7+, fxg4+ and Rdf1+. Both native and browser builds of the candidate returned matching searches for all 1,279 positions at this budget. Perft through depth four passed. The native binary rebuilt identically in an independent temporary directory.

At [20,000 nodes](retest-20000.json) the default found 1,163 answers and the trial found 1,165. Only the Qf4+ gain appeared at both budgets. The second extra answer here was Qd6. There were no new misses relative to the default at either budget. All 61 tests of the experimental Rust build passed.

| Opponent | Budget per move | Wins | Draws | Losses |
| --- | --- | ---: | ---: | ---: |
| [Default Crownforge](centralrisk-quick.pgn) | 8,000 nodes | 9 | 13 | 10 |
| [Stockfish 19](centralrisk-external.pgn) | 150 ms | 0 | 0 | 12 |

The [paired matches](matches.json) covered 44 games and 5,869 plies. Against the default the candidate was ahead on three pairs, tied on eight and behind on five. Against the reference every game ended in checkmate. The median measured times including communication were 146.99 ms for Crownforge and 154.48 ms for Stockfish. The [combined replay](verified.json) verified 92 losses and no draws or wins against full native Stockfish 19 in this trial and the two preceding studies. The additional 272 games were internal comparisons. The modest puzzle gains did not carry through to the matches. Leave the trial disabled and preserve the live engine.

## Reproduction

Use the [control and model build instructions](../perspectives/REPRODUCE.md). Set `CONTROL` to the default native UCI binary, `MONO` to the earlier single-view build, `REFERENCE` to full native Stockfish 19 and `CORE` to one available logical CPU. Run `bash engine-core/experiments/center/reproduce.sh` from the project root with GNU patch available. The script keeps new output under a temporary directory, including the experimental browser module. Rebuilding the native executable with other CPU features may change its hash. Shared hardware can change timed results. The last step independently rechecks the original archived reference games.
