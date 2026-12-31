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

## Follow-up chosen after the single-view screen

The single-view model scored 17.5/32 against the default at equal nodes. Before any single-view games against the reference, designate six unused development openings at offsets 84–89. Use the same model and settings for all 12 games, with 150 ms per move on CPU 6. Run after the other timed trials. Record all outcomes. This is exploratory follow-up and the previous match influenced which model was tested. Compare variants against one another only on common positions or by direct play.

## What the extra training changed

[Training results](training.json) record 123,871 deduplicated inputs across 200 opening groups, including all 69,546 previous rows and 54,325 new rows. There were 100,133 training, 11,850 validation and 11,888 test positions. The two selected checkpoints were epochs 21 and 24 respectively. Both quantized networks exactly reproduced every Python base score and correction in the Rust probe. The dual output increased the file from 49,292 to 49,356 bytes.

The [held-out errors](test-groups.json) are mean squared differences in expected score after converting centipawns with the trainer's logistic function. Smaller numbers indicate closer agreement with the labeling searches. Giving all groups equal weight limits the influence of groups with many variations.

| Test set and weighting | Classical | Single view | Dual view |
| --- | ---: | ---: | ---: |
| All 11,888 positions | 0.026365 | 0.024439 | 0.023962 |
| All 20 groups equally | 0.024617 | 0.023074 | 0.022724 |
| 4,544 new positions | 0.031102 | 0.027475 | 0.027082 |
| Four new groups equally | 0.030616 | 0.026210 | 0.026526 |

The dual view improved on the single view in 11 of 20 test groups, including two of the four new groups. Group 170 accounts for 2,879 of the 4,544 new positions. The single view did slightly better when each new group had one vote. The dual view beat the previous 69,546-position model on three of the four new groups. Multiple training settings and data changed since that earlier run.

## Games and decisions

All game scores below are from the first engine's perspective. The [match summary](matches.json) records the PGN and executable hashes, book, timings, depth, stopping reasons and complete distributions of pair results. The main comparison plan was saved at revision `72877b9` before the neural games started.

| Match | Wins | Draws | Losses | Score |
| --- | ---: | ---: | ---: | ---: |
| [Single view vs default](mono-quick.pgn) | 13 | 9 | 10 | 17.5/32 |
| [Dual view vs default](dual-quick.pgn) | 11 | 10 | 11 | 16/32 |
| [Dual view vs single view](dual-mono.pgn) | 11 | 9 | 12 | 15.5/32 |
| [Dual view vs Stockfish 19](dual-external.pgn) | 0 | 0 | 12 | 0/12 |
| [Single view vs Stockfish 19](mono-external.pgn) | 0 | 0 | 12 | 0/12 |

For [the 32 opening decisions](handoffs.json), the order is default, single view, dual view. The best forced move among the proposals and the reference was chosen or matched 16, 18 and 21 times. Total shortfalls were 523, 509 and 370 cp. All three engines chose the same move in 16 positions. On offset 60 the single view's bxa5 scored 133 cp below a3. These are short search estimates from related positions.

## Tactical investigation

[First-move tests](puzzles.json) use 1,279 distinct positions excluding mate in one at 10,000 nodes. All 5,116 reported principal variations from the default, correction history and two neural builds replayed legally. The two networks both matched 1,141 keys against the default's 1,149. They each uniquely solved 25 compared to each other.

[Detailed checks](swings.json) cover all 15 losses and 12 gains shared by both networks relative to the default. The order is default, single view, dual view. Each distinct original choice received a separate 200,000-node reference search. Retrying the 15 regressions at 120,000 nodes recovered 10 keys for the single view and 9 for the dual view. The default itself retained only 10 keys. For puzzle 05PuR the classical build found Kd5 while both networks missed it at both budgets.

Six shared regressions arose in pure pawn endings. This motivated a separate `classical-pawn-roots` experiment on the dual model. When a search starts with kings and pawns only, the additional network stays off throughout that search, even after a promotion. On a new root both sides' pieces determine eligibility again. The experiment exactly reproduced all 156 classical pawn searches and all 1,123 other dual-view searches, including score, move, depth, node count and continuation. It improved pawn hits from 118 to 124, recovering eight keys and losing two. Overall it scored 1,147. This adjustment was designed using these same puzzles. Treat the recovery as a regression check only. A separate follow-up on the last six development openings uses 250 ms per move. No strength estimate follows from the puzzle recovery.

## Replaying losses

Independent replay verified 27,587 plies in 196 games, including both colors of every one of the 98 pairs. All 36 reference games in this study ended in checkmate against Crownforge. The other 160 games were between Crownforge builds. Keep the experimental settings disabled.

The first qualifying defensive slips were selected from [correction history](mistakes.json), [single view](mono-mistakes.json) and [dual view](dual-mistakes.json) losses. Re-evaluate at 16,000, 120,000 and 480,000 nodes. The order within each file is default, single view, dual view. Each distinct move then gets a fresh 400,000-node forced review. The table counts moves falling at least 100 cp below the best estimate at the largest retry budget.

| Source of positions | Cases | Default | Single view | Dual view |
| --- | ---: | ---: | ---: | ---: |
| [Correction history](review-correct.json) | 6 | 2 | 2 | 1 |
| [Single view](review-mono.json) | 10 | 2 | 3 | 1 |
| [Dual view](review-dual.json) | 9 | 3 | 5 | 6 |

These positions were selected because a particular build had trouble with them. They can reveal repeated errors but are biased for measuring general strength.

[Round 82](round82.json) had the largest shared shortfall on the nine dual-view cases. All three builds chose 17.Qg4 at 480,000 nodes. At two million nodes the dual model found 17.c4. The default played 17.a4 and the single view still chose 17.Qg4. All three found 17.c4 at eight million nodes. After 17.Qg4 Bxd4 18.cxd4 Qf6 the reference sees a large advantage for Black. Its separate forced searches scored 17.Qg4 at −586 cp and 17.c4 at −144 cp for White. The first deep diagnostic aborted when the reference passed the requested node limit. The rerun records actual counts and allows up to one percent overshoot for reference reviews only. The unrestricted search used 1,000,133 nodes. All Crownforge searches obeyed their exact caps. A more useful next test is whether search can preserve a central pawn break earlier without introducing new tactical misses elsewhere.

## Verification

[Reproduction steps](REPRODUCE.md) and the [offline runner](reproduce.sh) describe the data, engines and settings. The release check passed, along with 61 ordinary release tests, 74 tests with all switches and the default weights, 64 each with the actual dual weights with and without the pawn switch, 18 trainer tests, seven match tests and two release-gate tests. The default, dual-view and pawn-root native builds each matched their respective WASM builds on all 1,279 full search outputs and starting-position perft at depth four. Only the standard, nonexperimental module is tracked as a web asset.
