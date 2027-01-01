# Queen forks and piece coordination

Parent 5447d8155f58715bb4361a885cd3ce39ebdbc3b7 missed 46.Na6 after the move 25 restart in game six of the minor-piece study. Use this game, the color-reversed position and related continuations for development. Compare the effect of extending defensive moves and of accounting for the exposed king or pieces against a lone queen. A good first move alone may still lose the game. Keep the strict move tests and report adverse results.

Once the code is selected, compare both default UCI binaries on the same 1,279 puzzles at 10,000 and 20,000 nodes. Select distinct additional positions from existing archived games against Stockfish 19, excluding the development game and other games in its directory. Sample up to 48 per category, one per game per category. Compare both builds at 20,000 nodes, give both moves in each disagreement 300,000 requested reference nodes and play out the disagreements.

Restart the long game from moves 25 and 46 at 20,000 nodes per move. At move 46 add 10,000 and 50,000 nodes. Check the separate earlier move 48 win with its original history. Run a pair of 150 ms games from move one and keep the results separate. This is a research branch.
