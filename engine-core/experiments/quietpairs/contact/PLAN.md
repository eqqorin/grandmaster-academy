# Knight threats after castling

The full reply trial failed the 89,024-node test. Here the trigger is
a quiet knight move after a root castle. The knight on its new square
must attack a nonking enemy piece and a square adjacent to the enemy
king. Raise its ordering priority to match the existing protected quiet
rescue band. Leave the other reply reductions unchanged.

Compare both firstpass and quietpairs on the same ten fixed cases. Reuse
the plain timing-free searches and confirm full history, binary and
source provenance. Check the usual 2.4M focus search and every original
logged budget. Keep a change only for broader testing if it corrects
the round 30 miss in at least one build, does not increase cumulative
gaps on either build at the logged budgets and survives the separate
control below.

Scan all 584 earlier archived games through ply 50. Take the earliest
Crownforge turn for each distinct sixteen-ply opening with a legal
castle and at least one legal quiet reply of this type. Use up to 48
openings by SHA-256 of the first sixteen UCI moves. Exclude the entire
current 24-game study. Compare firstpass with and without ordering at
90,000 nodes each. For changed choices compare forced scores with
identical full native reference searches at 300,000 nodes. Confirm
any differences at 1,200,000 nodes. Require at least one change and
a strictly positive summed gain on both passes. Do not claim playing
strength. Do not run timed games with either pilot.
