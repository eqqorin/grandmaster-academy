# Pawn shelter contact development games

[Contact](../contact.rs) found 19.f5 in the motivating line. The same defensive baseline solved 1,154 and 1,167 ordinary exercises at 10k and 20k. Contact scored 1,154 and 1,168. Neither the selected case nor the one-solution gain establishes stronger play. This study isolates the evaluation change without either ordering trial. Use the same Stockfish build and move requests as the previous paired experiment.

## Pinned SHA-256 values

* [Screen](screen.json) 1b71a84c51f4862ddfc8b1262472c562d89e419fb1f706e3ac917b0263e1069e
* [Book](../../escapes/development.pgn) dd131edfac9d79a7c4aec7d96d3d69151eeee32515cdd825a81b5c9e87668c76
* Default Crownforge 4ed259452b55288432799ee854fbba0f6cc66af44b875fb1e52fccb955cab4a8
* Contact trial 4de52adacbd800e8e6b2e77e7a7fb47b6e974b5754b3042c796ca27b911bc97f
* Native Stockfish 19 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd
* Defensive parent 22be726c03b2812f66fd335c676f096ad7a3cad8bd0ba632cb0f14ebd0f583d0
* Browser parity build b34bc4915b927848a352aa415da6f99e9c04e9f8b5ab1e7819acb4e875b43f72

## Fixed schedule

Play all 104 games, swapping colors at each opening. No time forfeits, early stopping, resignations or evaluation adjudication. Retain every PGN, move log and failed search. Classify legal board results separately from search reliability. Any zero-node or zero-depth choice fails the reliability check. Both opponents are offline.

1. Use unused offsets 88–99 for 12 pairs against the native reference. Both engines use one search thread, one game at a time on logical CPU 6, 150 ms requested per move. Use Skill Level 20, UCI_LimitStrength false, full network nn-1a298aa575a0.nnue, no pondering. Record actual elapsed times. Do not run a concurrent study during these games.
2. Use offsets 100–119 for 20 pairs against default. Both engines get 12,000 nodes per move, two games at a time on CPUs 0 and 1.
3. Use offsets 120–139 for 20 pairs against the prior defensive build under the same internal conditions.

Independently replay all board results and retain the entire series even after a win. This is a development trial with no release decision or rating claim. Confirmation of superiority still requires its own preregistered paired match and independent replication on new openings.
