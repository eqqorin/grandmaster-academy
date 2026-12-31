# Crownforge compact move trial

December 31, 2026 · [Test plan and builds](PLAN.md) · [Measurements](results.json) · [Engine commit](https://github.com/eqqorin/grandmaster-academy/commit/74793d6ecf6c9ddd9dcfcccafd1a6016ac0cff08)

**Keep this build experimental.** It won the short comparison against the earlier bitboard build and reduced the memory used by search frames. It lost every game against full native Stockfish 19 and missed more puzzle answers at both fixed node budgets. Six opening pairs per opponent cannot establish an Elo change.

## Games

| Opponent | Requested time for each side | Wins | Draws | Losses | Median elapsed per move, Crownforge / opponent |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Prior bitboards](prior.pgn) | 50 ms | 9 | 2 | 1 | 50.70 / 51.00 ms |
| [Stockfish 19](reference.pgn) | 150 ms | 0 | 0 | 12 | 145.62 / 153.43 ms |

Both colors were played from move one and from each of the five existing six-move lines. Stockfish ran at skill 20 with strength limiting and pondering disabled, one thread, and its default NNUE. Every Stockfish game ended in checkmate. The two draws against prior were threefold repetitions. Time overruns did not decide any game.

The [prior log](prior.jsonl) and [Stockfish log](reference.jsonl) include every move, time and search trace. Python replay verified results, opening assignments and per-move totals. The site's chess.js independently replayed 2,993 plies, including opening moves. Its legal counts agreed with the rebuilt WebAssembly module at 3,017 checkpoints including each final board. Repeated positions are counted each time.

## Engineering checks

* The 64-bit default native build uses 8 bytes per ordered candidate, previously 40. Its 97 search frames occupy 703,832 bytes per worker, down from 1,991,992 bytes (64.7% less). This excludes the transposition table, network and other worker state. Allocation tests cover FEN, move generation, warmed search iterations including depth one, Multi-PV, personality sampling and opening choice. Worker setup and result serialization are outside those loops.
* The legality shortcut skips a king-safety test only for moves starting off all king rays, outside check. It always checks king moves and includes every pawn source when an en passant target exists. The slower make-and-check path remains a unit-test oracle.
* Stockfish 19 matched [every root count](divide.json) in 10 positions covering 176 root moves and 316,641,530 leaf nodes. The start position at depth six reached 119,060,324 and Kiwipete at depth five reached 193,690,690. A third implementation checked the root move sets.
* On this shared host, the median perft throughput in millions of leaf nodes per CPU second increased from 13.42 to 26.95 at start depth five and from 16.46 to 22.44 at Kiwipete depth four. Each measurement includes a fresh process. Seven alternating runs after warmup varied substantially. These figures measure move generation and counting, separate from search strength.
* The 78 native tests include the divide example. A separate library run with all features enabled passed 65 tests, many of which overlap. Formatting and Clippy passed with warnings denied. The SIMD WebAssembly build under Node matched the native search on best move, score, depth, nodes and full principal variation across 1,279 positions at 10,000 nodes.

## Equal-node tactics

The repository contains 1,279 distinct eligible positions after excluding mate-in-one puzzles. A hit means matching the recorded first move. The two budgets reuse the same data.

| Nodes | Prior hits | Compact hits | Prior only | Compact only | Changed search signatures | Median prior time / compact time |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 10,000 | 1,149 | 1,147 | 3 | 1 | 421 | 1.2808 |
| 20,000 | 1,163 | 1,159 | 7 | 3 | 522 | 1.2084 |

A signature includes depth, score, nodes and the full line. A change need not change the first move. UCI elapsed times include process communication and scheduling.

Padding the compact record with four zeroed u64 words to restore its prior size and alignment reproduced all 1,279 prior signatures at 10,000 nodes. The sort is unstable, so equal priorities can be visited in different orders when the record size changes. Replacing that sort with stable descending insertion sort solved 1,144. Both diagnostic builds are excluded from the matches.

All four [changed hits at 10,000 nodes](recheck.json) are rook endings. [Stockfish's separate analysis](review.json) favored the listed solution over each alternative at 300,000 requested nodes per forced first move. These are estimates from the side to move. The largest swing was 01H6V, where the compact build chose Kh6 instead of Rc7. Both builds found Rc7 at 100,000 nodes. The queen sacrifice 06O8q passed its existing 10,000 and 20,000 node checks, but the preferred move varied at intermediate budgets.

## Reproduce

Use Rust 1.101.0, Python 3.12 with chess 1.11.2 and Node 24. The commands below run from engine-core. PRIOR and SF point to the prior UCI executable and the exact reference executable from the plan. WASM points to a freshly built web target using wasm-bindgen 0.2.100 with simd128 and the sibling sharedTable.js. Do not substitute the deployed module. Use a fresh output path for each match.

```sh
T=experiments/bitboards
NEW=target/release/uci
cargo fmt --check
cargo clippy --locked --all-targets --all-features -- -D warnings
cargo test --locked --all-targets
cargo test --locked --lib --all-features
cargo build --locked --release --bin uci --example divide
python3 "$T/divide.py" target/release/examples/divide "$SF"
python3 "$T/match.py" "$T/prior.jsonl"
python3 "$T/match.py" "$T/reference.jsonl"
node "$T/replay.mjs" "$WASM"
node scripts/browser_parity.mjs "$NEW" "$WASM" 10000
python3 scripts/tactics.py "$PRIOR" "$NEW" --count 1279 --nodes 10000 --profile
python3 scripts/tactics.py "$PRIOR" "$NEW" --count 1279 --nodes 20000 --profile
python3 "$T/recheck.py" "$PRIOR" "$NEW"
python3 "$T/review.py" "$T/recheck.json" "$SF"
python3 "$T/match.py" new-prior.jsonl --play "$NEW" "$PRIOR"
python3 "$T/match.py" new-reference.jsonl --reference --play "$NEW" "$SF"
```

For the throughput comparison, build the same examples/divide.rs against both release libraries. Run `python3 experiments/bitboards/bench.py PATH_TO_PRIOR_DIVIDE PATH_TO_NEW_DIVIDE` on one CPU. The timing script uses Linux child process CPU usage. Game outcomes and timings can vary.
