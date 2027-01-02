# Test all 24 starting positions

The separate [depth trial](INTERIOR.md) was designed before
reviewing the internal games. After all scheduled games finish,
compare three frozen binaries at the first playable position
of each opening at offsets 40–63. Include every opening once
with White to move, including games where all builds agree.
Never feed any move or evaluation into a match.

Use a cold 150,000-node search with full history in this order.

1. Integrated control
2. Capture history
3. Reduced late move pruning on early replies along the main line

For each distinct proposed move run a restricted search with
full native Stockfish 19 at 240,000 and 1,200,000 nodes. Score
each change relative to the integrated control. Report how often
the move changed, the gain or loss at each budget and the number
of improvements and regressions of at least 30 cp at both
budgets. Include every agreement as a zero change. Keep all raw
searches. This is a development sample, with no game or puzzle
credits. A single favorable mean cannot determine promotion.
