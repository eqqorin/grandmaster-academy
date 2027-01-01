## Interrupted searches

The default root fallback scored material exchanges ahead of all checks.
Measure how often it chooses mate from the existing mate-in-one puzzles
and how often it permits instant mate in archived games with a legal
alternative. Preserve ordinary completed searches. Do no additional
recursive search or table writes in the fallback. Check the actual
positions after the selected move, including promotions, en passant,
stalemate, checkmate at the draw boundary and repeated history.
Run native and website checks, existing engine regressions and past
puzzle tests. No general rating claim can follow from this diagnostic.

Also play the actual release candidate from the starting position on
both sides at 1,000 ms per turn. Use the existing full-strength settings
and log these games separately from the two broader trials. Check
whether an emergency move was needed.
