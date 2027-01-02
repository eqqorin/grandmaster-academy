# Crownforge defensive search and residual learning

This is an offline experiment. The default web build uses the starter network for ordering and the existing classical leaf score. No training rows, opponent files or learned correction are distributed with the website.

## What changed

* `razoring` checks whether a shallow search can safely stop at a low score. It only acts in narrow windows at depth one or two, with at least 12 pieces. A quiescence search has to confirm the low score. Checks, promotion races near the last rank, en passant positions, mate windows and principal variations are excluded.
* `probcut` examines at most three non-losing captures at depth five or more. Quiescence and a reduced search must both clear a threshold 180 centipawns above beta before the engine returns a bound. The tests cover interrupted probes and a tactical recovery.
* `residual-eval` together with `GMA_RESIDUAL_FILE` enables a separately trained 768 → 32 → 1 model. It predicts an adjustment in centipawns from the side to move. Two incremental accumulators are updated on moves, saved for null moves and restored on undo. The hidden layer uses signed 16-bit weights and activations clipped to 0…127. Output accumulation uses 32-bit integers with signed rounding to nearest. The raw output is capped at ±112 cp. The search applies half the adjustment, truncated toward zero, for positions with at least seven pieces and a classical score within ±700 cp. It leaves the exact three-piece code alone.

This model expects the original starter weights. Do not enable the earlier `hybrid-eval` experiment in the same build. The model path has no effect unless the residual feature is also selected. Building with the feature alone and no weights keeps the ordinary evaluation. Run the score comparison below to verify activation.

## Data and validation

The labeler only reads the archived internal matches in `experiments/baseline.pgn` and the eight internal PGNs in `experiments/search`. These contain 208 engine games across 52 openings. Collection starts after the first 20 plies. It considers actual game positions and samples alternative legal quiet moves. No member games or opt-in telemetry are used.

The offline Stockfish 19 reference analyzed each position at 3,200 nodes, one thread, maximum skill and strength limiting disabled. We retained White-relative scores through an initial series of captures, promotions, checks or forced evasions in the principal variation, stopping at the first quiet decision. These are estimates for training. The fixed node budget does not apply to the timed matches against the full opponent.

All games from one opening share one partition. There are 40 training, six validation and six test openings. The loader rejects a group split across partitions and repeated network inputs, including color-reversed twins. Features omit the move clocks, castling rights and en passant square. These omissions limit what the correction can learn. Training selected epoch 12 of 24 using validation error. A second training run produced exactly the same 49,292 bytes.

| Partition | Distinct inputs | Mean squared error, classical | Mean squared error, half correction |
| --- | ---: | ---: | ---: |
| Training | 11,682 | 0.0254088 | 0.0177933 |
| Validation | 3,342 | 0.0270928 | 0.0261954 |
| Test | 2,895 | 0.0257637 | 0.0244444 |

Scores use the trainer’s expected-score curve, `1 / (1 + 10^(-cp/400))`. The full correction worsened validation error to 0.0275974. We checked gains of 0, 0.25, 0.5, 0.75 and 1 on validation openings. Half gain had the lowest validation error. At that gain the test mean absolute error fell from 160.328 to 154.713 cp. The full-gain test result had already been seen by the time we investigated calibration. Use new games for an independent test of playing strength.

The browser build with half correction solved 1,149 of 1,279 distinct eligible puzzles at 10,000 nodes, the same total as the control. It changed 84 first moves, solving 28 new positions and missing 28 former successes. A lower evaluation error did not improve the puzzle total.

The Rust probe reproduced the trainer's classical and raw correction scores for all 17,919 inputs. For an additional diagnostic, we reran the 27 positions selected after earlier losses. At 16,000 nodes the corrected engine made nine decisions at least 100 cp below the reference choice, versus twelve for the control. At 120,000 nodes the counts were three and four. Mean shortfall at 120,000 nodes fell from 44.22 to 29.89 cp. As in the earlier study, the judge scored each candidate and reference move independently at 100,000 nodes. The selection of positions makes these results unsuitable for a strength claim.

## Search regression and safeguard

The [screen results](screen.json) distinguish the first implementation at `8ada3ee` from the subsequent guarded version. The same 1,279 distinct first moves were tested at 10,000 nodes. Gains and losses compare each trial with the control.

| Build | Correct | Gains | Losses |
| --- | ---: | ---: | ---: |
| Control | 1,149 | 0 | 0 |
| Half correction | 1,149 | 28 | 28 |
| Initial razoring | 1,139 | 3 | 13 |
| ProbCut | 1,148 | 0 | 1 |
| Original combined search | 1,132 | 10 | 27 |
| Guarded razoring alone | 1,149 | 0 | 0 |

The initial razor missed several sacrifices followed by a quiet checking move. For example, in puzzle `0ARtb` it chose 20.Qg5 instead of the forced mate 20.Qxh7+ Kxh7 21.Rh3+ Kg8 22.Rh8#. Quiescence alone can miss the rook lift. The safeguard skips razoring when the halfmove clock is zero, or an earlier check extension is active on this line. It restored all 13 former successes, including two mate-in-three puzzles. The three extra hits also disappeared. The guarded build solved exactly the same positions as the control. This is a regression repair on a known set, with no demonstrated strength gain.

The [correction](delta-internal.pgn) and [original combined search](twin-internal.pgn) played the control at 8,000 nodes per move on twelve other opening pairs. The correction scored 12 wins, 4 draws and 8 losses. It finished ahead on four opening pairs, level on six and behind on two. Its median time was 19.245 ms per move compared with 16.52 ms for the control. The original combined search scored 8 wins, 6 draws and 10 losses. This second match used unguarded razoring. Neither result supports a release.

The [correction against the full reference](delta-external.pgn) lost all twelve games by checkmate at 150 ms requested per move. Median observed times including communication were 150.675 ms for Crownforge and 158.11 ms for the reference on a shared host. The lower evaluation error did not produce an external match point.

## Reproduce

Use revision `8ada3ee271acd2bb8f4aa8ace737c33b586f457c` for the initial razoring and combined search results. A fresh build of this revision's successor includes the guard. The later change leaves the correction-only, control and ProbCut-only logic alone.

Run these commands from the repository root in Bash. The original run used Python 3.12.16, chess 2.1.0, NumPy 2.3.5 and CPU PyTorch 2.16.0. Use Python 3.11 or newer with the trainer requirements and a full native engine in `REFERENCE`. Use fresh output paths. The three experimental search builds and the correction build are kept separate from the control. Save the control binary before building a trial.

```bash
set -eu
D=engine-core/data
S=engine-core/scripts
T=engine-core/trainer
M=engine-core/Cargo.toml
mkdir -p "$D"
unset GMA_NNUE_FILE GMA_RESIDUAL_FILE
python3 -m unittest discover "$T"
cargo test --locked --manifest-path "$M" --all-features --lib
cargo build --locked --manifest-path "$M" --release --bin eval_probe --bin uci
cp engine-core/target/release/eval_probe "$D/base-probe"
cp engine-core/target/release/uci "$D/control"
python3 "$T/label_games.py" --teacher "$REFERENCE" --nodes 3200 --seed 62471 --jobs 4 --out "$D/quiet-groups.jsonl"
python3 "$T/train_residual.py" --input "$D/quiet-groups.jsonl" --probe "$D/base-probe" --out "$D/correction.bin" --parity "$D/check-correction.jsonl"
export GMA_RESIDUAL_FILE="$(realpath "$D/correction.bin")"
cargo test --locked --manifest-path "$M" --features residual-eval
cargo build --locked --manifest-path "$M" --release --features residual-eval --bin eval_probe --bin uci
cp engine-core/target/release/uci "$D/delta"
python3 "$T/check_correction.py" engine-core/target/release/eval_probe "$D/check-correction.jsonl"
cargo build --locked --manifest-path "$M" --release --target wasm32-unknown-unknown --lib --features residual-eval
unset GMA_RESIDUAL_FILE
for config in razoring probcut reply-ordering,adaptive-pruning,razoring,probcut
do
    cargo build --locked --manifest-path "$M" --release --bin uci --features "$config"
    cp engine-core/target/release/uci "$D/$config"
    python3 "$S/tactics.py" "$D/control" "$D/$config" --profile --count 1279 --nodes 10000
done
cp "$D/reply-ordering,adaptive-pruning,razoring,probcut" "$D/twin"
python3 "$S/tactics.py" "$D/control" "$D/delta" --profile --count 1279 --nodes 10000
```

Reference binary SHA-256 `2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd`. Label file SHA-256 `7cff02a731d513acdb48cd8dbf331b7232537afa7dc92c34835cda3c0f1f4d30`. Model SHA-256 `4f290b369affde5661fec4ef4cfdeb89bd53d639b8419e7fb9c8b83f960ceb1a`. The exact labels and weights may differ with another executable, numerical library or machine.

## Development match design

Test the correction by itself and the two pruning methods combined with the prior reply ordering and adaptive pruning. Each build plays the same twelve internal opening pairs at offset 32 with 8,000 nodes per move. Each plays six separate opening pairs against the external reference with the same 150 ms per move for both sides. Keep the external matches sequential with one thread per side, pondering off and colors reversed. These small development matches cannot establish superiority. The two external sets are distinct and cannot directly rank the trials. Reserve independent openings for formal confirmation.

```bash
for trial in delta twin
do
    python3 "$S/gauntlet.py" "$D/$trial" "$D/control" --nodes 8000 --offset 32 --pairs 12 --jobs 2 --out "$D/$trial-internal.jsonl"
done
for trial in delta twin
do
    if [ "$trial" = delta ]; then offset=212; else offset=218; fi
    python3 "$S/gauntlet.py" "$D/$trial" "$REFERENCE" --full-reference --ms 150 --jobs 1 --offset "$offset" --pairs 6 --out "$D/$trial-external.jsonl"
    for type in internal external
    do
        python3 "$S/archive_match.py" "$D/$trial-$type.jsonl" "$D/$trial-$type.pgn"
        python3 "$S/match_report.py" "$D/$trial-$type.jsonl"
    done
done
```

The follow-up clock test compares the same correction with the control at 35 ms per move on sixteen opening pairs starting at offset 44. A separate external screen tests guarded razoring alone on four new pairs at offset 224 with 150 ms per move. Build `razoring` from the guarded revision for that match. Keep these openings out of independent confirmation.

```bash
python3 "$S/gauntlet.py" "$D/delta" "$D/control" --ms 35 --jobs 1 --offset 44 --pairs 16 --out "$D/delta-clock.jsonl"
python3 "$S/gauntlet.py" "$D/razoring" "$REFERENCE" --full-reference --ms 150 --jobs 1 --offset 224 --pairs 4 --out "$D/guard-external.jsonl"
```
