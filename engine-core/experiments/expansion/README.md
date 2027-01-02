# Search cost, positional pressure and larger training sets

This is an offline development study on top of `9c1eb95`. The default engine keeps the existing evaluation and pruning settings. No new weights or reference engine are packaged with the website.

## Results

The larger network beat its predecessor 16 wins, 10 draws and 6 losses in a short match. It tied the updated default 11 wins, 10 draws and 11 losses at equal time on 16 more opening pairs. It lost to the previous default 4 wins, 5 draws and 7 losses in a separate fixed-node screen. None of the three challengers scored against full-strength Stockfish 19. Keep all experimental switches off by default. The evidence does not support deploying a new model or assigning an Elo rating.

The [reproduction guide](REPRODUCE.md) gives the build flags, training commands, openings and game settings. The [match records](matches.json) identify both binaries and the opening file for every trial. A replay verified the moves, final results, opposite colors and identical positions after 16 plies for all 86 pairs. The 172 games contained 23,525 plies including the openings.

| Crownforge trial | Solved out of 1,279 | New hits / misses | Versus previous default, W / D / L | Versus Stockfish 19, W / D / L |
| --- | ---: | ---: | ---: | ---: |
| Previous default | 1,149 | 0 / 0 | — | — |
| Updated default | 1,149 | 0 / 0 | — | — |
| King pressure and mobility | 1,145 | 16 / 20 | [5 / 7 / 4](pressure-controlnative.pgn) | [0 / 0 / 8](pressure-external.pgn) |
| Trend pruning | 1,149 | 3 / 3 | [6 / 2 / 8](trend-controlnative.pgn) | [0 / 0 / 8](trend-external.pgn) |
| Trend with KQK exception | 1,149 | 3 / 3 | [6 / 2 / 8](trendguard-controlnative.pgn) | — |
| Expanded network | 1,153 | 24 / 20 | [4 / 5 / 7](expanded-controlnative.pgn) | [0 / 0 / 12](expanded-external.pgn) |
| Lower learning rate | 1,141 | 17 / 25 | [7 / 2 / 7](calibrated-controlnative.pgn) | — |

The default comparisons used 8,000 nodes per move and the same eight openings except for the KQK repair, which used eight new development openings. The reference matches used different openings, one thread, Skill Level 20, no strength limit, no pondering and a requested 150 ms per move. The host was shared and actual elapsed times varied. All 28 losses ended in checkmate. The [network comparison](expanded-oldnet.pgn) used a requested 35 ms per move. The expanded network finished ahead on 10 opening pairs, tied on 4 and behind on 2. The [follow-up against the updated default](expanded-quick.pgn) used the same time setting, starting at offset 24 in the development book. The expanded version led on five pairs, tied on five and trailed on six. These small, partly overlapping trials are development evidence only.

### What changed in training

The [training record](training.json) covers 69,546 distinct inputs from 432 archived games, with 54,160 training rows, 8,042 validation rows and 7,344 test rows. Each opening group belongs to a single partition. The teacher spent 3,200 nodes per label. These labels approximate a search score and can be wrong.

* On all test groups the expanded model reduced mean squared error in predicted expected score from 0.0234341 for the classical evaluation to 0.0224393. Mean absolute error fell from 155.797 to 153.451 centipawns.
* On [4,449 test positions from ten additional opening groups](fresh-groups.json), error was 0.0221083 for the previous model, 0.0219182 for classical evaluation and 0.0209237 with the expanded network. That is a 5.4% reduction against the previous model. Seven of the ten groups improved.
* The original training recipe selected epoch 1 of 24. Two slower follow-ups used a learning rate of 0.0005 and validation scoring only. With half the correction at inference, epoch 22 of ordinary training gave 0.0254589 validation error and epoch 24 of training directly at half scale gave 0.0258473. The former was selected for the lower-rate trial. Its puzzle regressions are a reason to investigate the training target before scaling further.
* The independent positional correction lowered test error from 0.0257637 to 0.0251872 on the smaller corpus. Its puzzle results and games give little evidence of playing strength.

### Search and defensive review

The [puzzle comparison](puzzles.json) used 10,000 nodes per position. The updated default reproduced every recorded search signature of the previous default on this suite. The timing ratio was too close to parity to infer a speed gain. A preliminary change to move sorting altered 69 of 160 search signatures at 16,000 nodes and lost one net solution. It was discarded. The initial trend rule also prevented an existing null probe in king and queen versus king. Restoring that exception fixed the endgame test.

Rust and Python matched on raw expanded-model corrections for all 69,546 inputs. Native and WASM searches matched on first move, score, depth, nodes and principal variation across all 1,279 positions for both the updated default and the expanded trial. The WASM checks ran the worker search entry point under Node. Starting-position perft at depth four returned 197,281.

The [defensive review](defense.json) found nine early mistakes in the first 16 reference games using a 110,000-node recheck with and without a forced move. The cases were selected after losses. On these nine cases the sum of estimated shortfalls at 120,000 Crownforge nodes fell from 954 cp for the updated default to 691 cp for the expanded trial. At 480,000 nodes the order reversed, 702 cp versus 749 cp. Treat individual lines as debugging leads.

In [round 243](deeper.json), the trend build with the endgame correction still chose 13...d5 at two million nodes. It expected 14.exd5 Bxd5 15.b3. The reference found 15.Rc1 instead, attacking the knight on c4. Its unrestricted evaluation for Black was −97 cp with 13...Na5 and its forced evaluation for 13...d5 was −563 cp. The expanded network picked 13...Qa5, valued at −194 cp by the reference. No tested Crownforge build found 13...Na5 at that budget. The diagram and its color reversal were absent from the training corpus.

### Which search rule is responsible?

Four [ablation trials](pruning.json) use an isolated copy of the default search at `dc69473`. Each removes one rule or all three. All other rules remain active. The numbers are sums of nonnegative shortfalls in centipawns from the same nine selected decisions. Each suggested alternative is rescored by the same 110,000-node reference. The reference estimates can change at higher budgets.

| Rules disabled | 16,000 nodes | 120,000 nodes | 480,000 nodes |
| --- | ---: | ---: | ---: |
| None | 1,121 | 954 | 702 |
| Late move reductions | 1,171 | 1,119 | 1,004 |
| Null move pruning | 1,112 | 1,035 | 943 |
| Shallow quiet pruning | 1,226 | 1,268 | 992 |
| All three | 1,309 | 1,276 | 1,031 |

All four variants still chose 13...d5 at 480,000 nodes. Turning off reductions also reduces completed depth on a fixed node budget. This decision alone cannot establish which heuristics are good or bad in general.

[Fresh searches after the pawn exchange](rook.json) show a second complication. Given two million nodes from the new root after 14...Bxd5, the reference preferred 15.Bxc4. When starting after 15.Rc1 it scored White at +578 cp. The updated default gave +16 cp and the expanded model gave +93 cp. The continuation through 15.Rc1 remains useful as a diagnostic even though a fresh search can pick another winning move.

In [searches restarted along this line](continuation.json), the updated default gave −36 cp for White after 15...Rc8 16.Qe2, the expanded model gave −2 cp, and the reference gave +509 cp at 480,000 nodes each. Both Crownforge versions expected 16...Bxf3. [Restarting after that capture](recapture.json) exposed the difference between 17.Qxf3 and 17.gxf3. At two million nodes per reply position the reference scored them +621 and 0 cp for White. The updated default could find 17.Qxf3 from the new root while severely underestimating its advantage. This makes both search depth and evaluation quality worth testing.

## Changes under test

* Capture ordering now tracks the pieces still standing during a swap. It checks pins, king captures, promotions and en passant without copying a board at each step. A separate quiet-move filter checks how a move could give check before making a move that pruning would discard. Possible discoveries, castling moves and direct checks still pass through the full check test.
* `trend-pruning` compares the static score for the same side two plies apart outside a null search, at equal piece counts with at least 12 pieces. It modulates late reductions using that difference and the move's history. A null search varies its reduction from two to four plies, with fewer cutoffs in sparse endings. The corrected version preserves the original KQK conversion search.
* `pressure-eval` reuses the mobility bitboards to estimate check opportunities, flight squares, attacked pieces and control of space. Eight middlegame and eight endgame adjustments were fitted against the original 17,919 quiet labels. The trainer uses robust, regularized regression with validation-selected regularization. The raw adjustment is capped at 90 cp and only applies within ±700 cp with at least seven pieces. This switch is tested separately from the neural model.
* `residual-eval` uses the existing Crownforge 768 → 32 → 1 network architecture. The trainer stores up to 32 feature indices in 64 bytes per row and materializes dense inputs by batch. File metadata, scores and FENs use additional memory. Retraining on the original inputs produced byte-identical weights. Training does not read member games or telemetry.

The expansion adds 224 archived Crownforge games with 100 previously unused opening groups to the original 208 games with 52 groups. Two archives already live in [residual](../residual). The five additional inputs are [screen](screen.pgn), [root retreat](root-retreat.pgn), [timed retreat](retreat-time.pgn), [complete control](complete-control.pgn) and [timed correction](delta-clock.pgn). The screen file only includes the first 24 paired openings to avoid reusing the next archive's openings. The new sampler tries up to four quiet alternatives per position. Each original group retains its partition. Color-reversed duplicates are excluded across all sets.

## Development match plan

The [original comparison plan](https://github.com/eqqorin/grandmaster-academy/blob/dc694733291573d25a69704d0bcb19a809af2ef8/engine-core/experiments/expansion/README.md#development-match-plan) fixed the new network at the same half adjustment as the original model before the match results were archived. The old and new network executables are built with the same code and native CPU flags. Score the additional test opening groups separately. Each matchup plays both colors with no early stopping.

| Trial | Book | Zero-based offset | Pairs | Per move |
| --- | --- | ---: | ---: | --- |
| Expanded versus previous default | balanced8 | 228 | 8 | 8,000 nodes |
| Expanded versus full native Stockfish 19 | balanced8 | 244 | 6 | 150 ms |
| Expanded versus the prior network | development | 8 | 16 | 35 ms |

Both timed games and reference trials use one thread per engine, one game at a time on the same logical CPU. The host is shared. The paired openings are a unit of observation. These trials are too small to establish a rating or superior strength. A future confirmatory test will need new samples, a statistical plan and a separate replication. The [96 new development openings](development.pgn) are synthetic. Their handoff scores are estimates from 24,000 offline reference nodes. They exclude positions at plies 8 and 16 already in the original book or another new opening.

## Research background

[Adaptive null-move pruning](https://journals.sagepub.com/doi/10.3233/ICG-1999-22302) and [static evaluation trends](https://chessprogramming.org/Improving) motivated the selective search experiment. [King-zone coverage](https://chessprogramming.org/CPW_King) motivated testing coordinated pressure. The methods, parameters and weights here are Crownforge experiments. The [Stockfish 19 release](https://stockfishchess.org/blog/2026/stockfish-19/) is used only as an offline reference.
