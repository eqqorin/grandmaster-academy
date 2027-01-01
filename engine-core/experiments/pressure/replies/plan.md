This is a follow-up to experiments/pressure at b28f992c7ae34bfc876181ee487c0d4c398c6b27.
Use all four projected replies per line across the six optimistic root scores.
Compare the unrestricted Stockfish choice against the predicted one at 240k
nodes each, with both forced separately if they differ. Where the gap reaches
100 cp, check again at 1.2 million nodes. Mate scores use the prior encoding
of 5000 minus distance. Separate mates from estimates when reporting.
Count only corroborated 100 cp gaps and retain failures. These are correlated
postgame positions, zero additional puzzles or games. Do not use the corrected
line as a book or to select future match openings.
