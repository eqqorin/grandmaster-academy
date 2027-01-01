# Can the rook stop the outside passer?

Research branch only. The candidate finds the intended defensive move at three budgets. Neither engine saved the game against Stockfish 19.

## Position and test

After 20.Ra3 Bc7 21.Nd2 a5 22.bxa5 Rxa5 23.Rxa5 bxa5 in the [previous replay](../opening_decisions/retry.pgn), White can put the rook in front of the passed pawn with 24.Ra1. The new test failed on the parent at 20,000 nodes with 24.Bd4.

The classical evaluation changes only if the root has an open path to promotion for an a- or h-pawn on its relative fourth through seventh rank, no opposing pawn ahead on the neighboring file, a defending rook, at least one minor piece and no queens. In those searches, each eligible passer costs its defender 48 centipawns for a clear path or earns 48 for a defending rook as the sole blocker. The adjustment is symmetric. It uses bit masks and does no allocation. The root condition also means a fresh search after a rook has blocked the pawn can value the same position differently.

I selected the weight using the target position and puzzle results. A larger bonus changed a correct puzzle answer. Those checks are development data.

| Nodes per move | Parent | Candidate | Both results as White |
| --- | --- | --- | --- |
| 10,000 | Bc5 | Ra1 | Lost |
| 20,000 | Bd4 | Ra1 | Lost |
| 50,000 | Bd4 | Ra1 | Lost |
| 100,000 | Nf3 | Bd4 | Lost |

A fifth pair started at move 20 with 20,000 nodes per move. Both played Ra3 and reached the position above. Both lost. All ten games ended in checkmate. These are repeated continuations of one game. Stockfish used one thread, skill 20 and no strength limit, with the same node budget per move. The [PGN](retry.pgn) marks the start of engine play. The [trace](retry.json) includes node counts and depths.

## Checks

- Both builds solved 1,155 of 1,279 puzzles at 10,000 nodes and 1,168 at 20,000. Both solved the same 17 of 18 eligible puzzles at each budget. All 1,261 other positions matched in move, score, node count, depth and principal variation.
- Native and WebAssembly search agreed on all 1,279 puzzles at 10,000 nodes. The replay checker verified 1,112 plies including prefixes and compared the candidate's move and depth at move 24 at all four budgets.
- All ten [perft divides](../bitboards/divide.json) matched Stockfish move by move, including 119,060,324 nodes from the start at depth six and 193,690,690 from Kiwipete at depth five.
- Rust passed 99 default tests and 79 all-feature library tests. Formatting and Clippy passed for native default, native all features and SIMD WebAssembly library builds. The allocation test covers depth-two negamax and board restoration.
- With all experimental features enabled, four of seven strict integration tests failed. The three earlier failures remain in back_rank and rook_endings. The new position chose Bc5 at 10,000 nodes under that configuration. The tests retain their original expectations.

## Independent review

The [million-node review](review.json) evaluated each forced move separately with Stockfish 19. At move 24 it scored Ra1 at −39 and Bd4 at −202 centipawns for White. After 24.Ra1 Rb8 the first disagreement was 25.Bd4 (−82). Stockfish preferred 25.g3 (−22 in unrestricted search). It agreed with the next four White moves. The estimates vary between searches.

Of 46 distinct [archived positions](archive.json) selected from earlier games against Stockfish, eight changed first move. In the deeper recheck four ordinary evaluations improved and three deteriorated. The remaining position changed from h2 to Rxg3+, with Stockfish reporting mate in 10 instead of 15. Both moves were winning. No evaluation changed sign. These results give no credible Elo estimate.

## Reproduction

Run from engine-core in a disposable checkout. Set PRIOR to the release UCI binary from ed329a90a2d8fbc03ffeaceb9751d55934415ea2, NEW to this release binary, SF to the Stockfish 19 binary identified in archive.json and WASM to the generated web bindings directory. Python requires python-chess. The replay and review commands regenerate the tracked evidence.

~~~sh
T=experiments/blockade
cargo fmt --check
cargo clippy --all-targets --locked -- -D warnings
cargo clippy --all-targets --all-features --locked -- -D warnings
cargo test --locked --all-targets
cargo test --locked --all-features --lib
cargo build --locked --release --bin uci --example divide
python3 -B experiments/bitboards/divide.py target/release/examples/divide "$SF"
python3 -B "$T/check.py" "$PRIOR" "$NEW" --nodes 10000 > "$T/10000.json"
python3 -B "$T/check.py" "$PRIOR" "$NEW" --nodes 20000 > "$T/20000.json"
python3 -B "$T/check.py" "$PRIOR" "$NEW" --archives "$SF" > "$T/archive.json"
python3 -B "$T/retry.py" "$PRIOR" "$NEW" "$SF"
python3 -B "$T/review.py" "$SF" > "$T/review.json"
node scripts/browser_parity.mjs "$NEW" "$WASM" 10000
node "$T/replay.mjs" "$WASM"
# Known experimental failures
cargo test --locked --all-features --test rook_endings --test back_rank --test blockade --no-fail-fast
~~~
