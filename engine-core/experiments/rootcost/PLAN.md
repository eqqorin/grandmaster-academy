# Revisiting expensive quiet alternatives

Offline development pilot. Source is the unchanged firstpass research control.
Leave the website and its release files alone. The preceding reply ablation
suggests that close decisions can depend on which move is seen first.

After each successful root iteration from depth three, keep one alternative.
Use the highest node cost for a nonwinning quiet root move, breaking ties
by first encountered. Clear partial results on every aspiration retry.
Rank that move after promotions, the transposition hint and favorable or
equal exchanges. Do not modify the history, reductions or interior ordering.
Do not learn from the engines' opponents at run time.

Freeze the first 96 previously used synthetic development openings in
rookrace/development.pgn, offsets 0 to 95. After 16 book plies, compare
both native builds at 150,000 nodes, with new game identities and full
history. Rank all differing choices independently with the native
Stockfish 19 reference at 200,000 and 600,000 nodes per forced move.
Score identical choices as zero difference. Keep even extreme differences.
Report average paired change across all 96 starts and counts by sign.
Advance to fresh matches only if mean gain is positive at both budgets,
with at least as many improvements as losses at the larger budget.
No new puzzle credit or Elo claim. Selected development material only.
