# Check how often the mate test can help in recorded engine games

Use every checkmate from the 800 previously archived games on this
branch. Freeze the inputs at pressure/all-external.json. Use the board
three plies before checkmate and check whether the move played actually
forces mate on the next turn against *every* legal reply. Exclude mate
in one and positions that permit an immediate claim under the 50-move
or repetition rules. Do not require a unique key. Save the counts of
every exclusion.

Give both the integrated control and the independent quiescence
prototype the attacker's side with the original game history. Use
1,024 and 10,000 nodes. Accept any first move that forces the mate,
a mate-in-two score and a legal three-ply line ending in checkmate.
Recheck claimed solutions with python-chess. Record changes and split
by number of pieces. These are selected endings after a loss. They
measure tactical conversion only. Do not count them as new puzzles,
new games, saves or wins over an opponent.
