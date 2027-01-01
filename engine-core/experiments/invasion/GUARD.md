# Separate test of a pruning exception

Leave the registered games, the quiescence trial, and both original
samples intact. Do not use the 123-position reserve to tune. Starting
from the quiescence trial, skip reverse futility at depth one on the
first reply to the root if our king is on the edge and the opponent
has a major piece with at most twelve pieces remaining. This checks
whether a static cutoff hides the mating threat before it can reach
the new test. Use the first 110 compositions for diagnosis.

For a separate distribution, give the defender a queen in place of
the rook. Use the entire first block of 1,048,576 permutation indices
and retain every unique quiet key with independent verification.
Test the control, quiescence alone and the additional exception at
256, 1,024 and 10,000 nodes. Record first moves and legal mate
announcements separately, including all losses. These are synthetic
tests. Use no additional game data and make no production changes.
