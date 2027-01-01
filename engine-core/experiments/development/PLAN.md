# Opening development study

Use the two unseeded games from the queen-fork study for development. Check the first 16 decisions on each side at 300,000 reference nodes. Recheck losses of at least 50 centipawns where the estimated best move was at least −250 with one million nodes per choice. Compare both Crownforge builds at the original search budgets and the same fixed budgets. The two actual games inform the new terms, so they are development examples.

After selecting the candidate, run both builds at 10,000 and 20,000 nodes on the 1,279 distinct puzzles. Take 40 positions independent of those games from the existing synthetic development opening suite, offsets 0–39, alternating eight and seven-and-a-half completed moves. Compare the two engines at 20,000 nodes per position and evaluate each changed first move with Stockfish 19 at 300,000 nodes.

Play the candidate against the parent from both sides of 16 further openings at offsets 80–95 in the same suite. Request 10,000 nodes per side per move. Play Stockfish 19 from move one, one game per color at 150 ms per move. Verify the prior move 46 and move 48 conversions with the original history. Keep time-based, position-based and internal comparisons separate. No deployment.

## Follow-up after the first 16 pairs

Without changing the engine, score all changed moves and additional candidate choices at one million reference nodes. Test the same binaries on the remaining 32 openings at offsets 96–127. Use both colors and 20,000 nodes per side per move, reporting this second block separately.
