# Exploratory test of pawn shelter on a closed rook file

Crownforge underestimates 9...h5 in Firstpass round 14. The static score
charges a 16 cp hole penalty despite the blocked h-pawns. A move bonus
is a poor hypothesis. In the 34 other opening families with a legal
rook-backed blockade, 27 blocks scored at least 50 cp below the current
Crownforge choice. Never boost a root move directly.

Test removing the penalty only while the file is locked by opposing
pawns with a clear rook behind the attacking pawn and an enemy queen.
Keep other features unchanged. Require color symmetry, a-file parity
and negative controls. Retest the 34 cases at 120k nodes. Score any
changed move using the same fresh 120k Stockfish probes. Keep losses
and signed differences. Test the original case at 12k, 150k, 600k and
2.4M nodes separately. The 34 cases are exploratory and the original
is a diagnostic only. No promotion or strength claim from these results.
