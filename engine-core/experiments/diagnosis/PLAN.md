# Build 368 performance investigation

Freeze the binaries behind the previous release and retain every result.
Play a pair from move one at 2,000 ms per move on CPU 8. Use Stockfish
19 at maximum skill, one thread for each player, pondering off, equal
requested time, the same core per game and no score or clock adjudication.
Use 4 fresh color-reversed openings for paired 150 and 1,000 ms comparisons,
one pair per core at a time. Alternate which clock goes first. Generate
the book using seed 118599, rejecting previous books and duplicate positions
at plies 8 and 16. Check opening estimates more deeply as well.

Use the prior 24 losses as diagnostics. Compare played moves with the
engine's own scores, the reference evaluations and a larger search.
Inspect the use of evaluation, move ordering and search pruning. Separate
any modified engine from 368. Use new pairs, not the clock controls, for
further candidate testing. No estimate of Elo from development games.

## Diagnostic comparisons

Check every fourth full move from move eight through 32 in the last
24 release games using a fresh 300,000-node reference each time. Replay
each corresponding Crownforge decision at its recorded nodes. Use
identical positions for the evaluation comparison, including when
Crownforge was Black. Report White-relative scores with their signs
converted to Crownforge's perspective.

For all 24 previously selected largest early drops, test Crownforge at
ten times the original work. For each recorded, fourfold and tenfold
search compare Stockfish's estimate of the root move with its assessment
of the endpoint Crownforge expected. Recheck both at 200,000 nodes.
Distinguish a poor endpoint score from a line in which the opponent has
a stronger reply. These are estimates on selected mistakes.

## Preserve decisions at higher throughput

Test an isolated static evaluation cache in the 368 search. Use the
whole board key and store the classical static score only. Never use
this shortcut for the draw rules, pawn solver or mate bounds. Compare
identical node-limited calls, alternating run order on the same core.
Require the same answers, scores, depths, node counts and lines. Use
the first 48 tactical positions from the previous performance test for
screening and a separate set of middlegames for confirmation. Reject a
slowdown. Check playing strength separately.

## Isolate the search shortcuts

Use a disposable native build of 368 to switch off one shortcut at a
time. Test late move reductions at root, all late move reductions, quiet
trimming, reverse futility, null moves and the losing-capture filter.
Also disable the five filters together. Use precisely the original node
limit on each of the 24 prior mistakes. Verify the unmodified mode first.
Score changed moves separately at 200,000 reference nodes per move.
These are attribution experiments on known errors, never a match or
a basis for promoting switches.

## Second throughput test

The additional static cache cost more CPU time on the first tactical
sample. Independently try compacting the list sorted at each node.
Reuse the existing encoding for from, to and promotion. Require
the same search decisions as the control and run the same benchmark.
These two performance studies have separate binaries.

## Speed trial games

Mixed timings on the static cache merit a game check. Offsets 4–35 were
used for throughput. Use 36–51 for internal controls at 12,000 nodes per
move, 52–59 at 150 ms and 60–63 at 500 ms for Stockfish. No change to
strength settings. Exact node-limited moves should agree with the
control. Keep all offsets through 63 out of new validation.

## Independent test of shortcut removal

Turning off all five filters found better moves in 10 of the 24 selected
mistakes and worse moves in none. Removing only root reductions helped
eight and hurt two. To check selection bias, freeze those switches and
test all fresh endpoints at offsets 64–99. Use 60,000 nodes per decision
for 368 and both diagnostic modes. Start from full histories. Force every
different move for 200,000 reference nodes from the same position, and
record the reference choice separately. Keep all positions including
ties. These opening decisions are a diagnostic outside the prior losses.

## Quiet responses

The release missed 72 of 279 labeled quiet first moves and the reference
missed nine. Test all 279, including correct answers, at 10,000 nodes.
Use the existing switch settings. Separately check build 368 at 60,000
nodes to measure the gain from more work. Check the tactical controls
and do not use these reused positions for independent confirmation.
