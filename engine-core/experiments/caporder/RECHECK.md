# Check the largest seven changes at greater depth

An exploratory follow-up to [the first differing choices](divergence.json).
Select every case where the challenger gained or lost at least 30 cp
at both earlier budgets, in the same direction. This selects one gain
and six losses. Keep reversals and small effects.

Use the original game history. Search cold with each of the three
Crownforge builds at 24,000 and 600,000 nodes. Check whether the
first two reproduce the original pair's choices. Use native Stockfish
19 at 2.4 million nodes unrestricted and then separately per distinct
move, covering both original choices, all three builds at both budgets
and the new reference suggestion. Keep all scores from the perspective
of the side to move. No new game or puzzle credits. These are selected
positions. Their averages cannot estimate a general strength change.
