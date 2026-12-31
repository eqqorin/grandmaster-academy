# Search cost, positional pressure and larger training sets

This is an offline development study on top of `9c1eb95`. The default engine keeps the existing evaluation and pruning settings. No new weights or reference engine are packaged with the website.

## Changes under test

* Capture ordering now tracks the pieces still standing during a swap. It checks pins, king captures, promotions and en passant without copying a board at each step. A separate quiet-move filter checks how a move could give check before making a move that pruning would discard. Possible discoveries, castling moves and direct checks still pass through the full check test.
* `trend-pruning` compares the static score for the same side two plies apart outside a null search, at equal piece counts with at least 12 pieces. It modulates late reductions using that difference and the move's history. A null search varies its reduction from two to four plies, with fewer cutoffs in sparse endings. The corrected version preserves the original KQK conversion search.
* `pressure-eval` reuses the mobility bitboards to estimate check opportunities, flight squares, attacked pieces and control of space. Eight middlegame and eight endgame adjustments were fitted against the original 17,919 quiet labels. The trainer uses robust, regularized regression with validation-selected regularization. The raw adjustment is capped at 90 cp and only applies within ±700 cp with at least seven pieces. This switch is tested separately from the neural model.
* `residual-eval` uses the existing Crownforge 768 → 32 → 1 network architecture. The trainer stores up to 32 feature indices in 64 bytes per row and materializes dense inputs by batch. File metadata, scores and FENs use additional memory. Retraining on the original inputs produced byte-identical weights. Training does not read member games or telemetry.

The expansion adds 224 archived Crownforge games with 100 previously unused opening groups to the original 208 games with 52 groups. Two archives already live in [residual](../residual). The five additional inputs are [screen](screen.pgn), [root retreat](root-retreat.pgn), [timed retreat](retreat-time.pgn), [complete control](complete-control.pgn) and [timed correction](delta-clock.pgn). The screen file only includes the first 24 paired openings to avoid reusing the next archive's openings. The new sampler tries up to four quiet alternatives per position. Each original group retains its partition. Color-reversed duplicates are excluded across all sets.

## Development match plan

The new network will use the same half adjustment as the original model, even if a new calibration scan suggests a different factor. The old and new network executables are built with the same code and native CPU flags. Score the additional test opening groups separately. Each matchup plays both colors with no early stopping.

| Trial | Book | Zero-based offset | Pairs | Per move |
| --- | --- | ---: | ---: | --- |
| Expanded versus previous default | balanced8 | 228 | 8 | 8,000 nodes |
| Expanded versus full native Stockfish 19 | balanced8 | 244 | 6 | 150 ms |
| Expanded versus the prior network | development | 8 | 16 | 35 ms |

Both timed games and reference trials use one thread per engine, one game at a time on the same logical CPU. The host is shared. The paired openings are a unit of observation. These trials are too small to establish a rating or superior strength. A future confirmatory test will need new samples, a statistical plan and a separate replication. The [96 new development openings](development.pgn) are synthetic. Their handoff scores are estimates from 24,000 offline reference nodes. They exclude positions at plies 8 and 16 already in the original book or another new opening.

## Research background

[Adaptive null-move pruning](https://journals.sagepub.com/doi/10.3233/ICG-1999-22302) and [static evaluation trends](https://chessprogramming.org/Improving) motivated the selective search experiment. [King-zone coverage](https://chessprogramming.org/CPW_King) motivated testing coordinated pressure. The methods, parameters and weights here are Crownforge experiments. The [Stockfish 19 release](https://stockfishchess.org/blog/2026/stockfish-19/) is used only as an offline reference.
