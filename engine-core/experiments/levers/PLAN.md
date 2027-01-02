# Pawn breaks and overloaded pieces

Freeze before generating any new search results. Use the [last defensive build](../dispatch/README.md) from 4dbe9223686c944530f532c0a905a32a49b5dae1 as the parent. Stay in local copies, without changing the default, production binaries or website.

## Questions

* After ...b5 and Bf1 in the two persistent misses, does a fresh search from the resulting position value the intended defense? Compare every different archived choice from the seven large misses, using full history and equal fresh budgets of 150,000, 600,000 and 2,400,000 nodes per child. Negate child scores for the moving side. Test the unrestricted parent at the same budgets. These are diagnostics. Forced branches have more resources per move and an extra ply, and cannot prove the exact cause of a miss.
* The existing rescue rule excludes a defended bishop hit by a knight and a rook. A pawn break can also be missed if a quiet advance challenges a pawn chain without attacking any pieces. Can we improve ordering and selective search in these cases?

## Interventions

Test **break**, **rescue** and **both** separately. Break protects a quiet pawn push challenging a pawn that supports another enemy pawn. Rescue extends the current escape rule to pieces attacked by multiple units when their side has at most one defender. Require the existing geometric safety checks on the destination. Both classes receive priority ahead of killers and protection against shallow quiet pruning and late reductions. No learned game moves, square-specific exceptions, new evaluation terms or external advice during play.

## Decision before games

1. Require mirrored unit tests, legal move and perft checks including Kiwipete, the short mate defense regression, a clean warning-denied Clippy run and legal principal variations within the fixed budgets on the seven examples. Record every change on the 1,279 earlier exercises at both 10k and 20k nodes, and the 80 rook diagrams at both 500 and 4k. Repeats do not count as new exercises.
2. Eligible trials may lose at most three ordinary solutions per budget relative to the parent and at most two rook solutions per budget. Rank eligible trials by total ordinary solutions, then total rook solutions, then fewer individual ordinary regressions, then rescue, break, both in that order. These permissive development limits allow us to measure tradeoffs. Do not rank using the seven motivating cases. If none qualify, play the previously unpaired defensive parent. Verify selected native and WebAssembly answers at 10k nodes before games.
3. Freeze binary hashes before matches. Use fresh offsets 36–47 in [the development book](../escapes/development.pgn) for 12 color-reversed pairs against full native Stockfish 19 at 150 ms per move, one thread each on the same CPU, serially. Play 20 pairs at 12,000 nodes per move against default at 48–67. If a new trial qualifies, play another 20 pairs against the defensive parent at 68–87. Finish all scheduled pairs, retain any failures, check every result by independent replay and preserve the PGNs and ledgers.
4. No inference of superiority or release from these exploratory matches. Require a statistically positive preregistered paired trial with an independent replication on new openings before claiming superior strength. No online opponents or substitutes for Torch.
