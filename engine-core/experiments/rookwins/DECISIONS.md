# Opening decisions

Use the [earlier screen](../dispatch/early.py) on the new capture
games only. Preserve full game history for the first ten Crownforge
turns, or all available turns if fewer. No new puzzle credit.

For each game, compare the played move to an unrestricted 24,000-node
reference search. Select the earliest maximum signed gap within that
game. Retain agreements and failed confirmations. For the selected
position, use independent full-strength reference searches at 240,000
nodes on each distinct choice, including the free reference, screening
winner, actual move and cold trial searches at 150,000, 600,000 and
2.4 million nodes. Compare changes at these three budgets and report
all remaining deficits of 100 cp or more.

The confirmation is an engine estimate. Selection focuses on suspected
mistakes. These differences cannot estimate general accuracy or prove a
move loses the game. These runs start only after clock play finishes.
