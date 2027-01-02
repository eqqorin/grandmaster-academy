# Locate early losses

The 24 Stockfish games have finished. Examine the first 15 decisions
per game by Crownforge after the opening. Preserve every prefix. Stop
in each game at the first played move trailing an unrestricted choice
by at least 100 cp, provided the unrestricted score is at least
−60 cp. Use independent cold searches at 40,000 nodes. When the
choice and move played agree, reuse the same result.

At each flagged position give both moves independent 600,000-node
searches. Keep the original comparison even when the gap shrinks or
reverses. At the same budget re-search the position with each of the
integrated control, quiet trial and pruning guard without hints.
Use full game histories. Count a confirmed opportunity only if the
alternative remains at least −60 cp and still leads by at least 100 cp.
Give no credit for an unscored third choice. Check every stored line.
These diagnostics cannot establish that any game could be won or drawn.
