# Search memory and two neural perspectives

These are offline development trials based on `98e4d6a`. All options default to off. They use synthetic openings and Crownforge self-play. They do not use player data. The reference program, its weights, all raw training rows and the new Crownforge models stay outside the website.

## Search experiments

* `correction-history` estimates the error of a static score using two small tables local to the current search. One groups positions by pawn and king locations, the other removes the pawn key from the full key. Separate tables apply to each side to move. The update uses completed non-check scout nodes of depth two or more with a quiet best move. A bound must point in the direction of the update. Null searches and repetition-dependent results cannot teach the tables. The correction is at most 56 centipawns and stays out of sparse positions, large scores and positions near the fifty-move threshold.
* `uci-hints` keeps the previous native search table for the duration of one more search in the same UCI game. This costs up to 2 MiB of extra memory. A current-table miss can use a matching previous move to order generated moves. Scores, depths and bounds from an earlier root cannot cause a cutoff. A fresh UCI game discards the table.
* The [reset test](reset.json) alternated the side tested across 32 archived engine games. It found identical cold searches on all 64 game resets. At depth six, the hint changed 21 first moves in 96 later positions. Searching with hints cost 813,520 nodes versus 804,553 from a fresh start.

The [fixed-node search matches](matches.json) used offsets 40–55 in the [development openings](../expansion/development.pgn), playing both colors at 8,000 nodes per move. The correction trial scored [9 wins, 15 draws and 8 losses](correct-quick.pgn) against the updated default. It solved 1,147 of 1,279 puzzles at 10,000 nodes, versus 1,149 for the control. The hint trial scored [7 wins, 12 draws and 13 losses](carry-quick.pgn). The [correction trial against Stockfish 19](correct-external.pgn) used offsets 72–77 and finished with 12 losses.

## Network comparison plan

Both neural trials use the same enlarged corpus, training budget and scoring scale. The comparison isolates adding a second view to a small correction model. The single-view baseline uses its side-to-move features. The dual-view version uses the same 768 → 32 feature transform for both colors and a separate output coefficient for each of the 64 activations. It adds 64 bytes to the file. The engine already maintains both incremental accumulators. Only the output calculation changes. Both use integer arithmetic, apply half the predicted correction, and exclude positions with fewer than seven pieces or a classical evaluation outside ±700 cp.

The next 144 self-play games add 48 distinct opening groups. Keep the 152 earlier groups and rows untouched. Sample up to seven quiet alternatives per new position. Use the original teacher at 3,200 nodes per label and keep each opening in one partition. Use the first 24 epochs at learning rate 0.0005 with the same random seed and choose the best validation checkpoint separately for each architecture. Evaluate both on the same held-out groups, reporting the four new test groups separately. Test scores do not choose either model.

| Trial | Development book offset | Pairs | Per move |
| --- | ---: | ---: | --- |
| Single view versus default | 40 | 16 | 8,000 nodes |
| Dual view versus default | 40 | 16 | 8,000 nodes |
| Dual versus single view | 56 | 16 | 45 ms |
| Dual view versus full native Stockfish 19 | 78 | 6 | 150 ms |

Play all games without early stopping. In addition to matches, compare all first decisions on offsets 40–71 at 120,000 candidate nodes. Score each distinct move including the reference choice with a separate 200,000-node forced reference search. Compare to the best forced estimate at that position. This includes shared moves and avoids judging only mistakes selected after a loss. These 32 handoffs all have White to move. They are development positions reused in the matches and cannot count as independent evidence.

Timed matches run sequentially with one thread per engine on the same logical CPU of a shared host. The reference has maximum skill, no strength limit, no node limit during timed games, and pondering off. The clock is a requested per-move budget. Actual elapsed times include UCI communication and scheduling. All pairs reverse colors. These tests are too small for an Elo claim or a release decision. An independent strength claim requires a separate preregistered match and fresh replication.

## Background

[Correction history](https://chessprogramming.org/Static_Evaluation_Correction_History) and [perspective transformations](https://official-stockfish.github.io/docs/nnue-pytorch-wiki/docs/nnue.html) motivated the experiments. All implementation choices, training and new weights are specific to Crownforge. [Stockfish 19](https://stockfishchess.org/blog/2026/stockfish-19/) is confined to offline reference use.
