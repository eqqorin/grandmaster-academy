# Paired game plan for rook against pawn evaluation

The frozen [experiment](PLAN.md) improved the number of winning king
moves in the [new sample](wide.json) at 20,000 nodes from 19 to 33 of
128. It also lost eight winning rook captures on net in the [original
sample](old.json) at 120,000 nodes. Keep the single candidate as planned.

| Item | SHA-256 |
| --- | --- |
| Standard Crownforge | `4ed259452b55288432799ee854fbba0f6cc66af44b875fb1e52fccb955cab4a8` |
| Trial | `79f1d4eca69e792f4c4d0b446979656c3c78be9775552d5a97c5bf5d0d7ca4d8` |
| Native Stockfish 19 | `2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd` |
| Defensive parent | `22be726c03b2812f66fd335c676f096ad7a3cad8bd0ba632cb0f14ebd0f583d0` |
| Escapes development book | `dd131edfac9d79a7c4aec7d96d3d69151eeee32515cdd825a81b5c9e87668c76` |
| Screen | `58666280bd1237c01b22465fe16a92fb4d9fd367c4c9ab35a0b2459aa4dbe79d` |

## Schedule

Play from 16 plies, both colors for every opening in order. Keep every
result, including any failures. Separate replay and reliability. Any
move reporting zero depth or zero nodes fails reliability.

1. Offsets 192–203 against Stockfish 19. Skill Level 20, UCI_LimitStrength
   false, nn-1a298aa575a0.nnue and no pondering. One search thread per
   engine on CPU 6. Request 150 ms per move on both sides, one game at a
   time. Record elapsed times. No concurrent experiments during timed play.
2. Offsets 204–223 against standard Crownforge. Both sides receive 12,000
   nodes per move. Two games at a time on CPUs 0 and 1.
3. Offsets 224–243 against the direct parent at the same internal budget.

Count how many games enter a four-piece rook-versus-pawn position before
a played move. A search can consider that ending even if it never occurs
on the board. An entire pair may have identical move lists.

Only after the external games finish, prepare a separate opening book
for later work with the [new seed](openings.py). It does not affect this
schedule. No release or superiority decision follows from these games.
