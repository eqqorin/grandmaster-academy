# Capture ordering on the original control

Run this independently from the [registered games](MATCH.md).
Use the integrated control from the invasion study. Add a history
table indexed by color, moving piece, destination and victim.
Keep the transposition, promotion and material ordering bands intact.
Add a bounded history bonus after the exchange calculation. Reward
a capture causing a real full-search cutoff and penalize earlier
failed captures. Exclude promotions, null branches, mate windows and
evasions from training. Only order moves in quiescence. Never use
these values as static evaluations. Reset the table every search.

The general idea is documented in the
[history heuristic overview](https://chessprogramming.org/History_Heuristic#Capture_History).
Use no external engine code, weights or game records in Crownforge.

Run Rust tests, strict Clippy, WASM perft and full search parity.
Check all 1,279 regular puzzles at 10,000 and 60,000 nodes, reporting
both changes of hit set and hits on capture keys. Compare all five
known early mistakes at their exact budgets and at 600,000 nodes.
Keep negative results. Make no change to the website.

For a separate synthetic test, place KQRP vs kqp with the same
placement permutation as the rook-cover trials. Use the first
1,048,576 indices. Keep only positions without check or immediate
mate with a unique first move forcing mate in two that captures a
piece and at least one other legal capture. Require a complete
independent proof of each answer, every defense and the lack of
another solution. Use 256, 1,024 and 10,000 nodes. Track completed
mating lines separately from first-move hits. No game wins or rating
claims follow from this sample.
