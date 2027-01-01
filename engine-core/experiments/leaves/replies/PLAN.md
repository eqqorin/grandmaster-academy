# Postgame reply-depth diagnostic

Selected sample, no independent evidence. All seven positions with a
consistent 30 cp difference in leaves. Use the exact frozen candidate
that produced the disagreements, including its experimental weights.
Test three changes, each restricted to reply plies 1 to 3 after the
root move. Suppress late move reductions alone, suppress selective
pruning alone (reverse futility, null move and quiet trimming), then
both. Do not touch the root or deeper plies. Compare to a traced
baseline. Check equality of all seven original scores, lines, depths,
node counts and choices at 2.4 million nodes. Retain all trials.

Flag treatment choices matching the stronger and weaker of the
two original alternatives separately. Score previously unseen moves
under the same native reference at 200,000 and 1,200,000 nodes each.
Record full-history root rows for both original moves, including
scout bounds. Never interpret a failed scout as an exact value.
Inspect offsets 139 and 142 for the two mistakes that persisted at
2.4 million nodes. This is a diagnosis only. No games, puzzle credit,
adoption or deployment. Parent remains firstpass regardless.
