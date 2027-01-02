# Paired test of the learned king and pawn evaluation

The [learning protocol](PLAN.md) selected epoch 7 at half scale. The
[held-out error](fit.json) decreased slightly, but the paired interval
for the change includes zero. The [ordinary puzzle comparison](changes.json)
lost two solutions on net at each budget. Keep the planned sample regardless.

## Pinned SHA-256 values

| Item | SHA-256 |
| --- | --- |
| Standard Crownforge | `4ed259452b55288432799ee854fbba0f6cc66af44b875fb1e52fccb955cab4a8` |
| Neural candidate | `adbbfc84e3a0e1a2359d91c35c884fa59152fb1164bcfafd580213a4e4c7dbea` |
| Native Stockfish 19 | `2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd` |
| Defensive parent | `22be726c03b2812f66fd335c676f096ad7a3cad8bd0ba632cb0f14ebd0f583d0` |
| Escapes development book | `dd131edfac9d79a7c4aec7d96d3d69151eeee32515cdd825a81b5c9e87668c76` |
| Pre-match screen | `cd40fbb425bde15dd4fe4b34ea07be4ce39ca737748079c9608a9283c6f58994` |
| Secondary move comparison | `366edfac51837e12050d208c016fe3f42bc0b108a9dba1d0c5bc54e98f49afab` |

## Games

Start each opening after 16 plies and play both colors, in book order.
Do not replace failures or stop at a win. Separate PGN legality from the
search reliability check, which fails on any zero nodes or zero depth.

1. Use zero-based offsets 140–151 against native Stockfish 19, full NNUE
   nn-1a298aa575a0.nnue, Skill Level 20, UCI_LimitStrength false, pondering
   off, one search thread each. Both share logical CPU 6 and a request
   for 150 ms per move. Log actual elapsed times. One game at a time.
   No concurrent experiments during the timed games.
2. Use offsets 152–171 against standard Crownforge with a budget of
   12,000 nodes per move for each side and two games at a time on CPUs 0–1.
3. Use offsets 172–191 against the defensive parent under the same
   internal conditions.

## Additional move comparison

After the matches, compare real move selection on one position per held-out
opening. Pick the lowest SHA-256 of FEN in each of the 82 test groups.
This is an exploratory follow-up to the fit, using the same holdout once
more. Use fresh FENs without game histories. At 12,000 nodes per build,
score disagreements by forcing each move in a separate 120,000-node
reference search. Report the signed centipawn differences from the mover's
view, including ties. Map mate to 5,000 cp less distance as in the prior
probes. Report a two-sided sign test over nonzero differences.
No model refit or release decision depends on these measurements.
