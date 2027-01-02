# Draw at interior nodes

The static arm recovered 1...Rf8 at 2.4 and 8 million nodes. It lost 17
answers overall on the new sample, including 40 regressions on only-draw
rook problems. Sending a known draw back into heuristic search can
still change its score. Test a second arm with identical data. Score a
known draw directly below the root before pruning, outside null-move
searches. Remove the static change. The root must still pick a move.

Use the same sample and cases to compare. Validate both builds against
the default on the same independent holdout of 128 additional exercises
per rook group using the lowest SHA-256 of the prefix rookhold-reserve
and each raw ten-byte record, excluding all earlier sample keys. Never
count these as additional unique positions.

Use the arm with more correct answers on the original sample for the
paired development match, breaking ties in favor of the simpler static
arm. Lock it before opening the reserve results. Report all losses.
No deployment, even if the winner of this comparison gains on the
sample. Neither isolated tests nor a short match can establish strength.
