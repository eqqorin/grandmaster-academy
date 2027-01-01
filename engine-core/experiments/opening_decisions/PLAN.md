# Back rank search trial

Use the 12 previous 150 ms losses as development data. Screen up to 60 plies of engine play in each game, keeping the actual history. Request 20,000 nodes from Stockfish 19. Recheck plausible early losses at 300,000 nodes for each of the unrestricted and forced choices. A screen can miss mistakes. It does not prove that a move was the first error.

In game nine Crownforge repeatedly chose 20.Bxb6. Examine the full line through 23...Ba2. Compare move ordering, quiet moves in quiescence and extra search for the rook attack and follow-up. Select a simple version before the comparison against the historical sample. We also used the relevant subset of the existing tactics for screening.

* Compare the selected change to the pawn-race build at 10,000 and 20,000 nodes across the existing 1,279 positions. Require identical full search outputs for ineligible roots. Verify native and SIMD WebAssembly parity.
* Retry game nine with the original moves. Record low and high node limits, then play out both versions against the same reference with 20,000 nodes per move from that decision.
* Take the first eligible queenless position per game in earlier external archives, deduplicating the first four FEN fields and excluding development cases. Use a deterministic sample of up to 100. Compare both engines at 20,000 nodes. Evaluate different choices with a fresh Stockfish search at 300,000 nodes each.
* Play both colors in six normal opening pairs against the prior build at 50 ms per move and maximum-strength Stockfish 19 at 150 ms per move. Separate all exercises from the opening matches. Clocks vary on a shared machine.
* No live release or rating estimate follows from this screen.
