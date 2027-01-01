# Look for real opportunities in the new games

Follow-up only. Plan once during the registered match, before looking
at reference scores for these new positions. Wait for the complete
external schedule. This study cannot affect the moves or score.

For every Crownforge turn after the shared opening in each of the
16 external games, analyze the actual position with full history,
a fresh search and the full native reference at 20,000 nodes.
Scores are from the mover's perspective. Use 5,000 to encode mate
scores with distance. Retain all turns and legal lines.

Select the single highest-scoring turn from each game, breaking ties
by the earlier ply. Repeat each at 250,000 nodes. Rank those results
by decreasing score and original game order. Take the first four
for a final unrestricted 2.4-million-node search. At each of the
four, search all distinct played moves and suggestions from the
three reference budgets individually at 1.2 million nodes.
Include the integrated control and capture history decisions at
600,000 nodes, with no hints, in those forced comparisons.

Selection favors optimistic noise. Report how many peak scores
survive the deeper searches. Do not interpret the single highest
estimate as a forced win. The diagnostic moves are separate from the
game actually played and cannot count as results.
