# Quiet threats and piece activity

Keep build 368 as the comparator. Create a new evaluation term for restricted defenders, safe attack squares and threats against loose pieces. Study the positions before and after 15...Bxb2 and the 14.Nb3 and 22.f5 defenses. Retain the entire 1,279-puzzle benchmark. Test an independent search idea if the first change leaves large errors.

Use seed 1920317. Exclude the existing development lists plus the sister research branch at 9221a615, including rookhold. The synthetic generator rejects positions outside ±35 cp on the final 24k-node pass. Allocate the 160 openings as follows. All matches use both colors. No score adjudication. Equal hardware and budgets, one thread, skill 20 without rating limit, no pondering against the native Stockfish 19 reference.

| Offsets | Purpose |
|---|---|
| 0–31 | Activity vs 368, 12k nodes |
| 32–47 | Activity vs Stockfish, 150 ms |
| 48–51 | Activity vs Stockfish, 500 ms |
| 52–83 | Second candidate vs 368, 12k nodes |
| 84–99 | Second candidate vs Stockfish, 150 ms |
| 100–103 | Second candidate vs Stockfish, 500 ms |
| 104–135 | Independent equal-time comparison of the stronger fixed-node trial vs 368 at 100 ms |
| 136–159 | Additional games against Stockfish for that candidate |

External runs are a search for an individual win. Even a win would need confirmation in larger samples to support a strength claim. Keep regressions, short searches and unfavorable outcomes in the results. No release from a small or inconclusive strength screen.

Use 136–151 for 16 pairs at 150 ms, 152–157 for 6 pairs at 250 ms and 158–159 for 2 pairs at 1,000 ms. Break any tie in the 12k results by the 10k tactical score then choose activity. Keep the old pawnfilter game separate. Run diagnostic continuations from the actual move-32 position with 368 at 150 and 500 ms, each color. Do not force Ra4, count those as fresh games or pool them with the balanced samples.

Repeat the same diagnostic as both colors using the quiet-check candidate because it also selected Ra4 at 300k nodes. Separate the old position results from all fresh starts. Neither candidate may use opponent output to play. Run the selected candidate from move one against the same native reference at 2,000 ms per turn, both colors, to compare with the earlier normal-start controls.

## Extra targeted rematches

After the move-32 continuation drew, set aside a second, explicitly selected
sample. Start from the first 16 plies of each of the three historical draws.
Use the same 150 ms per turn for each engine. Run one color-reversed pair
for each opening for each of build 368, the earlier neural evaluator and the
quiet-check trial. Keep these 18 entire games out of the fresh sample.

## Round 160 follow-up

After activity drew as White in the one-second set, retest that exact
16-ply opening at 500 ms. Give 368, net, activity and forcing one pair
each. Analyze all four pairs separately as targeted tests. Check all
114 Crownforge decisions in the original draw at 50,000 reference nodes
and investigate the three highest estimates and two largest gaps at
1.5 million nodes. Preserve the fifty-move clock and game history.

## Conversion exercise after the new draw

The postgame screen flagged move 41. Re-search moves 41 and 43 with
the recorded node counts, 1.2 million and 4 million nodes for the four
builds. Ask the native reference to check both the suggested move and
the actual move at five million nodes each, plus an unrestricted
five-million-node search. Play one separate diagnostic pair each with
activity and forcing from the same position after 40...Ra2. One second
per turn, no move hints and no forced continuation. The first 80 plies
are fixed. Any win here is a conversion exercise only.

## Selective search trial

The forcing prototype found 41.Rd5 at all three fixed-node budgets.
Its unconditional search lost seven puzzle solutions on net. Test an
independent variant of 368 with the extra search enabled only for
queenless roots with advanced pawns on both sides. No position IDs or
reference moves in the code. Compare all 1,279 tactical solutions, the
two actual race decisions, Rust tests and browser parity. Use round 160
again for one targeted pair at one second per turn. Keep this pair out of
the fresh score. Generate four disjoint openings with seed 1920318
for four fresh pairs at 500 ms. No release on this small sample.
