# Why does the pawn push lose?

The largest observed two-move drop in the five diagnostics was
round 27 with Black. This follow-up picks that one case after
review. Inspect the actual 12...e5 13.Bc4 and the control's
expected 13.Bxa6, then the same bishop move after 12...Nd5.
For each reply position save an unrestricted two-million-node
Stockfish line. Use the original full history and an empty table.
Also inspect 12...e5 and 12...Nd5 before White's decision.
Replay every saved line.

Find the first doubled search budget at which each Crownforge
build chooses Nd5, starting at the original 18,688 nodes. Reuse
the original observation and the 600,000-node search. Include
every intermediate doubling below 600,000. This small set of
probes cannot establish a general minimum budget.
