# Independent search-efficiency test

Use the frozen integrated control without the two mate changes.
Reduce a search by one ply in ordinary narrow windows with no
move in the transposition table, depth five or greater and at least
sixteen pieces. Exclude the first two plies, checks, mate windows,
late draw clocks, pawn endings and hypothetical null branches.
Store results at the searched depth.

Use the exact 10,000 and 60,000 node banks and the five prior
[early cases](../invasion/confirmed.json) at the node count of
the original time-limited move and at 600,000 nodes. Keep all five,
including the rejected case. Check both control and candidate
against fresh searches for any unscored moves at 2.4 million
reference nodes. Use a cold table with the real game history.
Count lost hits and lower scores. These are diagnostics on known
examples. Do not substitute the result into the running matches.
