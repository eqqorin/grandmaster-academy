# Separate research trial on absolute pins

The two early mistakes against Stockfish in the previous standard-start
games both involved a pinned knight. Test whether pin penalties can
help Crownforge recognize a restriction on its own mobility or exploit
one in the opponent's camp. Use firstpass with no other search changes.
Count an absolute pin only where one friendly unit is between a hostile
slider and the king. Give larger costs to pinned pieces and to targets
attacked by a pawn. Cap the net term at 90 centipawns.

Use the 1,279-position bank with 10,000 nodes, the earlier two games
and the eight previous website errors as diagnostic tests. Compare
firstpass and trial on development offsets 177–208, both colors at
12,000 nodes each. Test the pilot separately against maximum-skill
native Stockfish 19 on offsets 209–212 at 150 ms per move per side.
Play every game to a board result. No automatic promotion from these
small samples. Use no player data.
