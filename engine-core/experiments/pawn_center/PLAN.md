# Opening center experiment

Start from the default build on the forcing-replies branch, with quiet discoveries and the earlier development trial both off. Use the two losses with Black from that branch for development. Recreate the history, require the original decisions at their original node limits, and compare alternatives with one million Stockfish 19 nodes each. Preserve the original budgets in regression tests.

Select one candidate before looking at separate positions. From the existing balanced opening collection take the first 48 distinct positions with a two-pawn center for one side after 5 to 14 plies, one position per game. Exclude both examples and alternate the side to move. Skip checks. The balanced collection yielded 46 distinct roots, so continue in the same order through the earlier synthetic development collection to fill the sample before testing. Compare full searches at 20,000 nodes and estimate the value of every changed first move with 300,000 nodes for each forced choice. Revisit any changes of at least half a pawn at one million nodes.

Compare both builds on 1,279 puzzles at 10,000 and 20,000 nodes. Play both colors from the next 16 eligible openings with 10,000 nodes per move. Also play the two training continuations against Stockfish with both builds and one pair of 150 ms games from move one using the new build. Record every result. No production change or rating claim from small samples.

## Follow-up after the first 48 positions

Index 14 gave up a bishop. Use that example and the two original decisions for development. Check for 5.g4 and 6.f3 in addition to avoiding 4...e6. Compare the final result against the earlier default on 48 more disjoint roots from the remaining opening games and older external matches, with the same side alternation and a maximum of 18 half-moves. Play the next 16 in both colors. The original 48 now count as development examples. Keep both sets of games and all puzzle comparisons.
