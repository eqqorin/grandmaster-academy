# King approach and late move reductions

Discovery. In the loss in round 79 White missed 37…Kg7. In the paired trial the search tried Kg7 late and cut two plies. Removing that reduction for quiet king moves within two king steps of the opponent, with a friendly queen present, gave 37.Kxg6 and reported mate in four at 162,280 nodes. This delays a forced loss. The position motivated the change. It cannot test generalization.

Compare the unmodified control and the existing threefold build with an isolated guard on each. Keep the same default evaluation, networks and other search settings. The guard only changes the depth of a quiet legal king move. It cannot affect move legality, extensions or the game draw rule.

1. Check the discovery position using the original node limit, plus the earlier missed mate in round 78. Keep the separate round 75 no-work case out of the comparison.
2. For all 1,279 ordinary benchmark diagrams at 10,000 and 20,000 nodes record every first-move difference that changes agreement with the recorded answer. Compare each new build against its own parent. Never count these diagrams again. Run Rust tests and browser parity on the standalone change.
3. Use the external positions in the latest 16 games where both kings are within three steps, the side to move has a queen and at least one legal king move approaches within two steps. These are descriptive postgame cases. Report the number found, including the discovery case if present. Do not claim a rating gain. Do not reserve any new opening until screening is complete. Avoid any overlapping work.
