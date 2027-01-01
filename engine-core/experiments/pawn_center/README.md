# Crownforge opening experiments

**Keep the new search optional.** The revised build found stronger replies in the two opening losses that motivated this work. It scored 15½ out of 32 against the unchanged default from separate positions. The earlier candidate scored 16½ on different openings. Neither small match provides reliable evidence of a gain in playing strength.

## The two losses with Black

The [source games](../forcing/normal.pgn) were played from the starting position. The [previous engine](baseline.json) reproduced both decisions at the actual node counts. The [first experiment](candidate.json) got 15 of 16 budget checks right. The [revision](final.json) got all 16. The first example uses 10,000, 20,000, 40,000, 50,000, 100,000, 107,072, 200,000 and 500,000 nodes. The second substitutes its original 39,296-node budget for 107,072.

| Position | Original budget | Original reply | Revised reply | Stockfish change for Black |
| --- | ---: | --- | --- | ---: |
| After 1.e4 Nc6 2.d4 d5 3.e5 Bf5 4.Nf3 | 107,072 | 4...Nb4 | 4...e6 | −1.21 to −0.32 |
| After 1.e4 Nc6 2.d4 d5 3.Nc3 | 39,296 | 3...Nf6 | 3...dxe4 | −1.18 to −0.25 |

The [reference report](all-choices.json) uses one million Stockfish 19 nodes per forced move and a separate unrestricted search. Scores in this table are estimates in pawns. After 4...Nb4 White can play 5.Na3, and the knight soon returns to c6. After 3...Nf6 the default kept predicting 4.exd5 even at 500,000 nodes. White played 4.e5, chasing the newly developed knight.

## What changed

The [experimental rule](../../src/search/center.rs) is enabled by the Cargo feature `opening-center`. A qualifying root needs castling rights on at least one side, at least 28 pieces, a queen, two rooks and a home-rank minor piece for each player. One player must have pawns on both the d- and e-files on ranks four or five. Doubled pawns on a single file do not qualify.

The classical evaluation adds 12 centipawns per pawn in these four squares, another 12 for one on its relative fifth rank and 20 for occupying both files. It scores both colors symmetrically and stops adding the term when either queen leaves the board. It also preserves full search depth for central pushes attacking knights or bishops. With the evaluation change alone Crownforge still missed 3...dxe4 at the original budget. Adding the search change fixed it. No opening move, position hash or reference engine is embedded in the Rust rule.

### A counterexample from the Caro-Kann

At [index 14](positions.json) after 1.e4 c6 2.d4 d5 3.e5 Bf5 4.h4 the first build chose 4...e6. That closes the bishop's retreat. The [reference line](wing.json) continues 5.g4 Be4 6.f3 Bxc2 7.Qxc2. The initial build missed both pawn pushes at 20,000 nodes. Protecting every pawn attack on every minor piece brought back the earlier 3...Nf6 mistake.

The revised rule prioritizes a quiet pawn attack on a bishop when a different friendly flank pawn already occupies rank four or five on that wing. In the first three plies the search also looks two plies deeper to see the retreat and follow-up. The normal extension cap and legality checks remain in force. The single-line search stores a flag in the existing eight-byte move entry. MultiPV applies the same rule at its root. The [allocation tests](../../src/search/alloc_tests.rs) cover both search modes on interruption and completion.

| Decision at 20,000 nodes | [Initial](trap.json) | [Revised](defended.json) |
| --- | --- | --- |
| Black after 4.h4 | e6 | Na6 |
| White after 4...e6 | Nc3 | g4 |
| White after 5.g4 Be4 | Nf3 | f3 |

4...Na6 avoids the trap and matches the previous default. Stockfish preferred 4...h5 in the six-line comparison. At 10,000 nodes the revised build still missed 5.g4. It found the move at 20,000, 50,000 and 100,000 nodes. The [regression tests](../../tests/center.rs) include the separate positions where Black should and should not play e6.

## Match results

The [plan](PLAN.md) separates the training examples from independent positions. Each opening group contains 48 positions for first-move comparison and 16 more for paired games. Every game begins with the full move history. Colors swap within a pair, and both sides get 10,000 nodes per move. The opening positions were distinct across groups. The second group uses older games from several sources, so the two groups have different difficulty and composition.

| Candidate against the default | Wins | Draws | Losses | Points | Pairs won, tied, lost |
| --- | ---: | ---: | ---: | ---: | --- |
| [First build](internal.pgn) | 14 | 5 | 13 | 16½ | 3, 11, 2 |
| [Revised build](followup.pgn) | 10 | 11 | 11 | 15½ | 3, 9, 4 |

The [first match report](internal.json) and [second match report](followup.json) record each engine's node counts, depth and timing. The pairs above come from two separate builds. Pooling them would mix different versions.

## Independent decisions

At 20,000 nodes, each build chose a move from each of its 48 positions. When it disagreed with the default, Stockfish 19 evaluated both choices in separate searches of 300,000 nodes each. The comparison is from the moving player's perspective. We checked every difference of at least 50 centipawns again at one million nodes per choice.

| Sample | Same move | Better | Worse | Better at recheck | Worse at recheck |
| --- | ---: | ---: | ---: | ---: | ---: |
| [First build](heldout.json) | 23 | 17 | 8 | 7 | 1 |
| [Revised build](extra-review.json) | 28 | 12 | 8 | 6 | 1 |

The revised build's largest setback came at [index 7](extra.json) after 1.d4 Nc6 2.d5 Ne5 3.g3 Nf6 4.Nc3 Ng6 5.f4 b5 6.e4 b4. Black is attacking the knight on c3. Crownforge counterattacked with 7.e5 and predicted 7...bxc3 8.exf6. The reference preferred the default's 7.Na4 by 102 centipawns in the deeper comparison. Small differences elsewhere may reflect search noise.

## Games against Stockfish 19

Stockfish used one thread at skill 20 with strength limiting and pondering disabled. Both candidates lost as White and Black from the standard starting position, with 150 ms requested per move. The [first games](normal.pgn) and the [revised games](unseeded.pgn) include no forced opening moves. Timings in [the logs](unseeded.json) include process overhead and scheduling delays on a shared machine.

Three Crownforge turns in the 150 ms games reported zero nodes and zero depth. Their elapsed times were 475, 538 and 907 ms. The source of those delays is uncertain. The [repeat games](timing.pgn) ran sequentially at 250 ms per move after the other local engine jobs finished. Both players reported positive node counts and depths on all 203 half-moves. Stockfish won both games. The [timing report](timing.json) records the zero-depth turns from all three pairs. This follow-up changed both workload and move time, so it cannot isolate why the earlier delays occurred.

We also replayed the first seven or five half-moves of each original loss. The [first trial](training.pgn) and [revision](retry.pgn) used 107,072 or 39,296 nodes per move for both players, matching the original decision budget. Each trial included a default control for both positions. Stockfish checkmated Crownforge in all eight continuations. The improved first decisions were insufficient to save either game.

## Where the revised build still struggles

The [review](losses.json) screens the first 60 half-moves of each revised 150 ms game using the [earlier procedure](../opening_decisions/diagnose.py). It stops on a substantial loss or an already large deficit. Both builds reproduced the flagged moves at the original budgets. Stockfish evaluated each forced option at one million nodes. These estimates are from Crownforge's perspective.

| Side | Nodes in game | Move played | Reference move | Estimated cost in pawns | Opening rule active |
| --- | ---: | --- | --- | ---: | --- |
| White | 56,704 | 14.a3 | 14.Qe3 | 2.08 | No |
| Black | 6,400 | 7...Qd6 | 7...Bd7 | 1.54 | Yes |

White's search predicted 14...Rc8. The reference line after 14.a3 begins 14...b4 15.axb4 Rb8, opening a file near the castled king. Black's search predicted 8.Bg5 at 6,400 nodes. It saw 8.c4 by 50,000 nodes, yet it kept playing 7...Qd6 across all seven budgets through 500,000. This gives a concrete test for improving the assessment of the resulting position. The PGNs record the moves actually played.

## Verification

The [test report](tests.json) records 124 passing tests for the default and 136 with only `opening-center` enabled. Formatting and Clippy with warnings denied passed, including Clippy with all features. Running every offline experiment together gave 149 passes and 14 failures. These include [all 12 earlier failures](../forcing/tests.json) and two new expectations for 3...dxe4 and avoiding the bishop trap. The combined build enables a hybrid evaluator that returns before the classical central bonus as well as other experimental search changes. Keep those configurations separate.

All [ten perft divides](../bitboards/divide.json) matched Stockfish move for move, including 119,060,324 nodes from the starting position at depth six and 193,690,690 for Kiwipete at depth five. Both candidates and the control solved 1,155 of 1,279 puzzles at [10,000 nodes](final-10000.json) and 1,168 at [20,000 nodes](final-20000.json). Only three puzzle positions qualified for the opening rule. The other 1,276 retained the same move, score, depth, node count and full principal variation at both budgets.

For each candidate the native and SIMD WebAssembly versions agreed on all 1,279 puzzles at 10,000 nodes. The [independent replay](verify.mjs) matched another 80 searches with histories for each build and 20 additional searches from the loss analysis. It used chess.js to check the moves and results of all 78 archived games. The revised WebAssembly module measured 270,956 bytes using `gzip -n -9`.

## Reproduction

Use disposable checkouts, Rust with wasm32-unknown-unknown, wasm-bindgen 0.2.100, Node and python-chess. Run from `engine-core`. Build the [control](https://github.com/eqqorin/grandmaster-academy/commit/7a9a2c6a48bd6444082ce898154c28e645903c0f) with default features. Build the [first candidate](https://github.com/eqqorin/grandmaster-academy/commit/77fe17d9e0928f49d764b9556d020aa120456361) and the [revised candidate](https://github.com/eqqorin/grandmaster-academy/commit/ac93d62e04ba9ae3f94bcf905a0226877e1cd400) with only `opening-center` enabled. Use separate absolute paths for each binary and browser directory. Build the initial version from its own commit, then run all scripts on the completed branch.

~~~sh
# Use empty flags for the control. For each candidate set flags as below.
flags="--features opening-center"
cargo build --locked --release --bin uci --example divide $flags
cp target/release/uci "$BINARY"
RUSTFLAGS="-C target-feature=+simd128" cargo build --locked --release --lib --target wasm32-unknown-unknown $flags
mkdir -p "$WEB"
cp ../src/engine/sharedTable.js "$WEB/"
echo '{"type":"module"}' > "$WEB/package.json"
wasm-bindgen --target web --out-dir "$WEB/wasm" target/wasm32-unknown-unknown/release/gma_engine.wasm
~~~

Set P, C and F to the native control, first candidate and revised candidate paths respectively. Set FIRST_WEB and FINAL_WEB to the corresponding browser directories. Set SF to the native Stockfish 19 identified by its SHA-256 in the reference report. The following checks use committed results. To reproduce the optional combined run and see its known failures, use `cargo test --locked --all-targets --all-features --no-fail-fast`.

~~~sh
T=experiments/pawn_center
cargo fmt --check
for flags in "" "--features opening-center" "--all-features"
do
  cargo clippy --locked --all-targets $flags -- -D warnings
done
cargo test --locked --all-targets
cargo test --locked --all-targets --features opening-center
RUSTFLAGS="-C target-feature=+simd128" cargo clippy --locked --lib --target wasm32-unknown-unknown --features opening-center -- -D warnings
node "$T/verify.mjs" initial "$FIRST_WEB/wasm"
node "$T/verify.mjs" final "$FINAL_WEB/wasm"
node scripts/browser_parity.mjs "$F" "$FINAL_WEB/wasm" 10000
python3 -B experiments/bitboards/divide.py target/release/examples/divide "$SF" | diff - experiments/bitboards/divide.json
~~~

To regenerate the evidence in a disposable copy, run the following. Time-based matches will vary. Keep the archived input games at the same commit when drawing new samples.

~~~sh
python3 -B "$T/targets.py" "$P" baseline
python3 -B "$T/targets.py" "$C" candidate
python3 -B "$T/targets.py" "$F" final
python3 -B "$T/reference.py" "$SF" baseline candidate > "$T/reference.json"
python3 -B "$T/reference.py" "$SF" baseline candidate final > "$T/all-choices.json"
python3 -B "$T/positions.py"
python3 -B "$T/trap.py" "$C" trap
python3 -B "$T/trap.py" "$F" defended
python3 -B "$T/wing.py" "$SF" > "$T/wing.json"
python3 -B "$T/extra.py"
python3 -B "$T/openings.py" heldout "$P" "$C" "$SF"
python3 -B "$T/openings.py" extra-review "$P" "$F" "$SF"
for budget in 10000 20000
do
  python3 -B "$T/openings.py" "$budget" "$P" "$C"
  python3 -B "$T/openings.py" "final-$budget" "$P" "$F"
done
for group in internal training normal
do
  python3 -B "$T/matches.py" "$group" "$P" "$C" "$SF"
done
for group in followup retry unseeded
do
  python3 -B "$T/matches.py" "$group" "$P" "$F" "$SF"
done
python3 -B "$T/losses.py" "$P" "$F" "$SF"
python3 -B "$T/timing.py" "$F" "$SF"
~~~
