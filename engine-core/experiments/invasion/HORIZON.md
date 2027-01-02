# Separate quiescence experiment

This follow-up starts from the integrated control. It leaves the
registered games, both original builds and their scores unchanged.
It was motivated by the lower score of the ordering trial on 110
new compositions. The first sample has been seen.

At the quiescence boundary in the first two plies, look for legal
mate in one with a rook or queen on the attacking side, up to
twelve pieces, and a defender on the edge. Exclude check, null
branches and solved root cases handled earlier. Send a found move
through the usual terminal search so the extra node still counts.
No root pre-solver, keys or opponent suggestions are used.

Retest the initial compositions. Generate one additional set with
the exact same rules and the next 1,048,576 permutation indices.
Use it once, without tuning on its results. Test both the control
and follow-up at 256, 1,024 and 10,000 nodes. Require the correct key,
a mate-in-two score and a legal mating line to count a full solution.
Check the 1,279 ordinary positions at 10,000 nodes. Check all legal
replies for every new composition with python-chess. Measure the CPU
cost as well. This study adds no games and cannot authorize release.
