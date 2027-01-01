# Follow-up to the 16.Rd1 loss

Apply a single move-ordering experiment to the deployed 370 search.
Rank quiet knight attacks on a queen alongside killer moves. Protect
them from late quiet trimming and depth reductions. Do not inject any
moves into the root or candidate answers. Test the entire puzzle bank
and both 370 losses at 1x and 4x the recorded node budgets with fresh
hash tables. Run one game per color from the initial position against
the same reference at 1,000 ms per turn. These diagnostics cannot
qualify the idea for production.
