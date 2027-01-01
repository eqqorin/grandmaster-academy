# Quiet discovered checks

Use the move 12 position from the development study as a **training example**. Try a single extra ply for a non-capturing root move that uncovers check from a different piece. This choice followed exploratory testing of extensions for all discoveries, captures, quiet moves and attacked destinations at the root and near it. Keep the opening evaluation off. Test for 12.Bxc5+ at 61,312, 100,000 and 200,000 nodes. Record lower budgets too. Check the old opt-in evaluation separately.

Select positions before looking at the outcomes. From existing Stockfish games in the repository, take up to 64 distinct positions with at least one legal quiet discovered check. Exclude games from this directory and the preceding opening study and its two source games. Use the real histories, the first qualifying position in each game and a fixed shuffle. Compare both builds at 20,000 nodes and score every changed move at 300,000 Stockfish nodes. Recheck the changes at one million nodes. Also compare the 1,279 puzzles at 10,000 and 20,000 nodes. Reject any changes outside this root condition.

Play the original move 12 position and any archive cases with a changed first move against Stockfish 19 with full history. Keep continuations separate from games played from move one. Verify the two earlier endgame conversions and play one timed game per color from the initial position. Do not promote a change based on the training position alone.

## Follow-up after the 64-position comparison

Restrict the extension to moves by bishops or knights. First repeat the original 64 positions. Replay the 12 changed positions from the broad trial, including the adverse move 33 pawn break and the missed mating route on move 97. Then take up to 64 fresh positions from games without Stockfish in the player tags, excluding the first sample, the training example and all new games from this directory. Use a distinct board and the first qualifying quiet minor-piece discovery in each game. Keep the 20,000-node screen and the deeper review of every change. Test the full puzzle set at the same two budgets. Keep the results for the two samples separate.
