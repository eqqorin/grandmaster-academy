# Crownforge search and evaluation trials

The control is the native UCI build of `0236f4a`. Six experimental configurations played the same eight openings at offset 116 with reversed colors and 8,000 nodes per move. The control solved 272 of 300 first moves in the seed 317 puzzle set at 10,000 nodes. The experiment excludes mate-in-one puzzles. These short, correlated screens select ideas for further tests. Do not use them for Elo estimates or as release evidence.

| Configuration | Wins | Draws | Losses | Points / 16 | Puzzles solved / 300 |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Reply ordering](response.pgn) | 8 | 3 | 5 | 9.5 | 271 |
| [Adaptive pruning](select.pgn) | 7 | 4 | 5 | 9 | 269 |
| [Positional changes](shelter.pgn) | 1 | 6 | 9 | 4 | 270 |
| [Hybrid evaluation](blend.pgn) | 8 | 5 | 3 | 10.5 | 274 |
| [Ordering and pruning](allsearch.pgn) | 8 | 4 | 4 | 10 | — |
| [Ordering, pruning and positional changes](combined.pgn) | 10 | 4 | 2 | 12 | — |

## What the switches do

These four switches default to off. They can be combined in an offline Cargo build. The later residual evaluator uses a separate model and replaces the hybrid experiment. No opponent executable, network, training positions or experiment files are part of the website.

* `reply-ordering` stores the previous completed principal variation by ply and position. It rewards a quiet countermove indexed by the predecessor's piece type and destination. Promotions use the resulting piece, and a null move clears the context. The existing killer moves and bounded history remain active.
* `adaptive-pruning` uses history to vary late move reductions, preserves high-priority replies near the frontier and adjusts the null-move reduction in positions with substantial material and a large static surplus. The initial screen extended reverse futility to depth four. A regression check found a premature cutoff in a sparse queen ending. The integrated version limits the extension to positions with at least twelve pieces.
* `positional-trial` rewards coordinated attacks with a queen and pawn chains, excludes protected passers from the new chain bonus, and penalizes bishops and knights with at most one safe destination. The isolated change lost its screen.
* `hybrid-eval` uses the existing incremental starter network at leaves with at least ten pieces and a classical score within five pawns of equality. It adds one eighth of the difference, capped at 30 centipawns. It leaves promoted networks, three-piece conversion and exact pawn endings alone. After testing, sparse roots also skip allocation of an unused accumulator.

A separate attempt to speed up sliding attacks and cache static scores reproduced all 120 search signatures at 30,000 nodes, with no useful improvement in median elapsed time. It was removed. Native AVX2 inference used the same quantized weights and matched the portable implementation on 120 searches at 15,000 nodes, including moves, principal variations, scores, depths and node counts. The median ratio of portable to AVX2 elapsed time was 1.21 on the shared test host. Only the native x86-64 binary can select this path. Other machines retain the portable or WASM SIMD implementation.

## Follow-up with the sparse-position safeguards

| Test at 10,000 nodes | Control | Ordering, pruning and positional changes | Hybrid evaluation |
| --- | ---: | ---: | ---: |
| Original 300 puzzles | 272 | 272 | 274 |
| Next 600 distinct puzzles | 536 | 536 | 533 |
| All 900 | 808 | 808 | 807 |

The combined engine gained 11 correct first moves and lost 11 relative to the control. Hybrid evaluation gained 8 and lost 9. The larger sample failed to show a reliable tactical improvement. The [combined engine against the full opponent](pulse-full.pgn) lost ten games starting at offset 197 with 100 ms requested per move. The three external screens totaled 32 losses across three different builds and two time controls. They measure the gap in these short games. They cannot establish a rating.

### Timed games against the control

The [combined build](pulse-time.pgn) scored 11 wins, 5 draws and 8 losses. It won six opening pairs, tied three and lost three. The [hybrid evaluation](bridge-time.pgn) scored 11 wins, 2 draws and 11 losses. Both played the same twelve fresh openings starting at offset 124, once per color, against the control at 30 ms per move. The small samples and variable process timings leave the size and direction of any strength change uncertain.

The follow-up with all four switches uses six new opening pairs at offset 202 against the external reference at 200 ms per move, then twenty pairs at offset 136 against the default native build at 40 ms per move.

### Defensive errors

[Six positions](defense.json) come from the combined engine's full match. The 120,000-node retry found the reference move in three of the six. Each pair of reference scores comes from independent 120,000-node searches, once unrestricted and once forced to play the recorded move. Scores are estimated centipawns from the original player's perspective. The positions were selected after seeing the losses, so they are useful only for diagnosis.

* In round 199 with White, 17.f4 allowed 17…exf3 en passant. At 12,000 nodes Crownforge expected a queen retreat. At 240,000 it preferred 17.Bb4. Starting directly after 17.f4, even the 12,000-node search found the en passant capture.
* In round 201 with Black, 10…bxc3 allowed 11.exf6. Crownforge expected 11.Qxa8 at 12,000 nodes. At 60,000 nodes it chose 10…dxe5 instead.

Test whether deeper searches on unstable root moves improve decisions without sacrificing the rest of the search. Keep these exact moves and positions out of evaluation heuristics.

## Opponent and reproducibility

The [match summary](matches.json) records executable hashes, opening ranges, pair scores and measured times. The [parent notes](../README.md) identify the external opponent, network, opening suite and independent pawn table reference. The external engine is full-strength native Stockfish 19 with one thread and pondering disabled. Each timed game uses the same requested limit for each side. Median process times can exceed the request on shared hardware. Timed results can vary between runs.

The [move-ordering match](response-full.pgn) ran with the verified native defaults at 100 ms per move, starting at opening offset 186. The [hybrid match](fastblend-full.pgn) ran at 150 ms starting at offset 191. These produced ten and twelve losses respectively. Starting with the hybrid match, the runner explicitly requests maximum skill, one thread and no strength limiting and records the settings in each PGN. Every PGN was reconstructed from a legal replay with the terminal result checked. The original screen binaries predate the sparse-position safeguards, so recompiling with the switches now tests the corrected code.

Use a separate release build from `0236f4a` for `BASELINE` and an independently obtained full native opponent for `REFERENCE`. Use a new output path each time. The commands below assume the repository root and Python 3.11+ with python-chess.

```bash
S=engine-core/scripts
D=engine-core/data
mkdir -p "$D"
FEATURES=reply-ordering,adaptive-pruning,positional-trial
cargo test --locked --manifest-path engine-core/Cargo.toml --all-features --lib
cargo build --locked --release --manifest-path engine-core/Cargo.toml --bin uci --features "$FEATURES"
cp engine-core/target/release/uci "$D/trial"
python3 "$S/test_gauntlet.py"
python3 "$S/tactics.py" "$BASELINE" "$D/trial" --count 300 --nodes 10000 --profile
python3 "$S/tactics.py" "$BASELINE" "$D/trial" --offset 300 --count 600 --nodes 10000 --profile
python3 "$S/gauntlet.py" "$D/trial" "$BASELINE" --nodes 8000 --pairs 8 --offset 116 --out "$D/screen-repeat.jsonl"
python3 "$S/gauntlet.py" "$D/trial" "$REFERENCE" --full-reference --ms 100 --pairs 5 --offset 197 --out "$D/opponent-repeat.jsonl"
python3 "$S/archive_match.py" "$D/opponent-repeat.jsonl" "$D/opponent-repeat.pgn"
python3 "$S/match_report.py" "$D/opponent-repeat.jsonl"
```

For an independent confirmation, predeclare the settings, stopping rule and fresh opening sets. Keep all openings used for these trials out of future confirmatory sets. An isolated win would be a milestone. A claim of superior playing strength requires statistical evidence and separate replication.
