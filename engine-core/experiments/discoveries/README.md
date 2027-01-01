# Crownforge and quiet discovered checks

With `--features quiet-discoveries`, the new search found **12.Bxc5+ at 37,908 nodes**, compared with 82,254 on the previous build. Both engines still lost the continuation to Stockfish 19. The new build also saved a draw with 57.Bf6+ in a separate bishop ending. These are position-specific results. This branch has not been deployed.

## The change

A bishop or knight can move without capturing and uncover a check from a rook, bishop or queen. These moves can create a second threat while the opponent deals with check. The [detector](../../src/search/discovery.rs) tests the vacated square against the enemy king's rays, then looks for a stationary attacker on the resulting board. It excludes the moved piece from the attack mask, so a direct check alone does not qualify. Double checks qualify when a stationary slider also checks.

Both single-line and MultiPV searches use one additional ply at the root for a qualifying move. The existing cap on extensions still applies. A two-ply rescue from a fork takes priority. The search never awards a score bonus or inserts a book move. The opening evaluation experiment stays disabled by default.

## Development example

The test starts after 11...Nxd5 from a [previous loss](../queen_forks/normal.pgn). The first failing assertion was 12.Bxh6+ at 61,312 nodes. Both checking captures from e3 uncover the rook on e1. Neither gets the new extension directly. Searching the competing quiet checks more deeply changes the ranking. In the [recorded search](depths.json) the previous engine changed to Bxc5+ at depth seven. The trial chose it at depth six and kept it through depth nine.

| Requested nodes | Previous | Trial |
| ---: | --- | --- |
| 10,000 | Bd4+ | Bd4+ |
| 20,000 | Bxh6+ | Bd4+ |
| 50,000 | Bxh6+ | Bxc5+ |
| 61,312 | Bxh6+ | Bxc5+ |
| 100,000 | Bxc5+ | Bxc5+ |
| 200,000 | Bxc5+ | Bxc5+ |
| 500,000 | Bxc5+ | Bxc5+ |

The one-million-node [reference searches](review.json) force each move separately. Scores are from the mover's perspective. The [two continuations](training.pgn) at 61,312 nodes start from the actual 22-ply history. The earlier, opt-in opening evaluation had missed Bxc5+ at 100,000. Its dedicated test configuration now passes the same three node-budget assertions as the default evaluator.

## Why limit the extension to minor pieces?

The [broader experiment](https://github.com/eqqorin/grandmaster-academy/tree/5642629ae6f2ea5d2a028f02257033cf771a7a62/engine-core/experiments/discoveries) extended quiet discovered checks by any piece. Twelve first moves changed across 64 archived positions at 20,000 nodes. We replayed all twelve with both binaries. The outcomes included one recovered draw and one lost win. We used these positions for development and tested the narrower rule on separate games.

| Position | Previous | Broad extension | Minor pieces only |
| --- | --- | --- | --- |
| 33rd move, archive 0 | d5+ won | Nd1 drew | d5+ won |
| 57th move, archive 18 | Bg7+ lost | Bf6+ drew | Bf6+ drew |
| 97th move, archive 43 | Rb7 drew | Rb6 drew | Rb7 drew |

Stockfish found a mating route after 97.Rb7 at one million nodes. Crownforge did not convert it in the game. The [regression tests](../../tests/discoveries.rs) preserve the reversible history, including the preceding 28 half-moves in this ending. A FEN alone loses that repetition information.

## Follow-up comparison

The [first 64 positions](archive.json) came from archived Stockfish games. The revised rule changed five first moves. The [fresh 64](fresh.json) came from other games, excluded the original examples and required an available quiet bishop or knight discovery. Twenty-one first moves changed. These are selected tactical positions with many existing advantages and disadvantages. No Elo inference follows from them.

We restarted both engines with the complete move history and played to a terminal result against Stockfish 19. Each side received 20,000 nodes per move. The [PGN](continuations.pgn) marks the end of the replayed prefix. The [per-move data](continuations.json) includes both engine identities, results, search counters and timing. The first block repeats all 12 changed decisions from the broad study. The second covers all 21 changed first moves from the fresh sample. The two builds played the same side against Stockfish in each pair.

| Starts | Previous wins, draws, losses | Trial wins, draws, losses | Previous points | Trial points |
| --- | --- | --- | ---: | ---: |
| 12 earlier cases | 6, 3, 3 | 6, 4, 2 | 7½ | 8 |
| 21 fresh cases | 7, 7, 7 | 5, 8, 8 | 10½ | 9 |

**Keep this extension opt-in.** On the fresh replays the trial improved two results, matched 15 and worsened four. In [two repeated comparisons](confirmation.pgn) new processes reproduced the complete lines at the same budget.

- Fresh index 101 starts from an already winning position for White after 21 moves. The previous engine drew by repetition with 22.c3. The trial selected 22.Qg5 and won. Stockfish's million-node assessments were +7.07 and +10.92 in pawn units.
- Fresh index 103 starts with Black to move on move 37. The previous engine played 37...Nf4+ and won. The trial played 37...Bg3+ and lost. Stockfish still evaluated both first moves favorably for Black, at +7.11 and +2.77. Subsequent play mattered.

The identifiers above index the concatenated samples, starting from zero. Fresh positions have indices 64–127. The [one-million-node recheck](review.json) rated 11 of the fresh changes higher and ten lower. The reference helper encodes mate scores relative to 5,000, so these comparisons count direction and do not sum centipawns across mates. The [additional budget checks](stability.json) found that 12 of 21 trial choices persisted at 100,000 nodes. The two builds agreed on 15 of those 21 decisions at that budget. All retries used the original histories.

## Games from move one and technical checks

Stockfish 19 ran with one thread, maximum skill, no strength limiting and pondering off. In [both games from the starting position](normal.pgn) at 150 ms requested per move, it checkmated the trial. The [two earlier endgames](endings.pgn) began after 90 and 94 replayed half-moves. At 20,000 nodes both Crownforge builds converted both to wins. These were advantages carried into the test. Stockfish's and Crownforge's node counts measure different work.

- Puzzle hits were unchanged at [1,155 of 1,279](10000.json) and [1,168 of 1,279](20000.json). The extension applied to 16 positions. All 1,263 others matched on move, score, depth, nodes and principal variation at both budgets. Native and SIMD WebAssembly results agreed on all 1,279 at 10,000 nodes.
- All [ten perft divides](../bitboards/divide.json) matched Stockfish move for move. Starting position depth six reached 119,060,324 nodes. Kiwipete depth five reached 193,690,690.
- The [allocation test](../../src/search/alloc_tests.rs) checks single-line and MultiPV search on interruption and completion. The [geometry tests](../../src/search/discovery.rs) cover both colors, stationary sliders, double check, direct check and castling.
- After adding the switch, [the rebuilt native engines](builds.json) matched 270 checks. The [verification script](verify.mjs) reproduced 245 searches with WebAssembly and replayed all 78 records, totaling 5,478 engine-played half-moves. The game count includes four repeat checks. It excludes the earlier broad experiment.
- Formatting and Clippy with warnings denied passed for the default build, the new feature, all offline features and the default and trial SIMD WebAssembly libraries. All 122 default tests and all 125 tests with quiet-discoveries passed. With both opening-development and quiet-discoveries enabled, the eight tests in those two integration suites passed.
- With every offline experiment enabled together, 136 tests passed and 11 failed. Nine previously failed in the earlier build. The two new failures concern 12.Bxc5+ and the mating route in the rook ending. These tests continue to enforce their original target moves. This configuration combines multiple independent search changes and the hybrid evaluator.

## Reproduction

From `engine-core` use a disposable checkout with Rust, the wasm32-unknown-unknown target, wasm-bindgen 0.2.100, Node and python-chess. The first block checks the committed results. Prior refers to the [previous default](https://github.com/eqqorin/grandmaster-academy/commit/520c5a0712e2466e72bc022474df71c680fdaf04). The [trial used in the matches](https://github.com/eqqorin/grandmaster-academy/commit/64bd1fe59cb151a5523cb2f0657d1ce3ea4ec61f) predates the feature switch. Use the switch below on this branch to enable it.

~~~sh
T=experiments/discoveries
work=$(mktemp -d)
WASM="$work/wasm"
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo clippy --locked --all-targets --features quiet-discoveries -- -D warnings
cargo clippy --locked --all-targets --all-features -- -D warnings
cargo test --locked --all-targets
cargo test --locked --all-targets --features quiet-discoveries
cargo build --locked --release --bin uci
cp target/release/uci "$work/prior"
cargo build --locked --release --features quiet-discoveries --bin uci --example divide
cp target/release/uci "$work/trial"
RUSTFLAGS="-C target-feature=+simd128" cargo build --locked --release --features quiet-discoveries --lib --target wasm32-unknown-unknown
wasm-bindgen --target web --out-dir "$WASM" target/wasm32-unknown-unknown/release/gma_engine.wasm
cp ../src/engine/sharedTable.js "$work/sharedTable.js"
echo '{"type":"module"}' > "$work/package.json"
node "$T/verify.mjs" "$WASM"
node scripts/browser_parity.mjs "$work/trial" "$WASM" 10000
python3 -B "$T/check_builds.py" "$work/prior" "$work/trial"
~~~

The next commands regenerate tracked data with the newly compiled binaries. Set SF to the pinned native Stockfish 19 executable identified in [the reference report](archive.json). Binary hashes and game timing can vary. The original samples are reproducible from the PGN collection at this commit. Additional files may change the sample on future branches.

~~~sh
P="$work/prior"
C="$work/trial"
python3 -B experiments/bitboards/divide.py target/release/examples/divide "$SF"
python3 -B "$T/sample.py" sample > "$work/first.json"
python3 -B "$T/sample.py" archive "$P" "$C" "$SF" "$work/first.json" > "$T/archive.json"
python3 -B "$T/sample.py" fresh > "$work/fresh.json"
python3 -B "$T/sample.py" archive "$P" "$C" "$SF" "$work/fresh.json" > "$T/fresh.json"
for n in 10000 20000; do
  python3 -B "$T/sample.py" "$n" "$P" "$C" > "$T/$n.json"
done
python3 -B "$T/review.py" "$P" "$C" "$SF" > "$T/review.json"
python3 -B "$T/depths.py" "$P" "$C" > "$T/depths.json"
python3 -B "$T/stability.py" "$P" "$C" > "$T/stability.json"
for group in training endings archive normal confirmation; do
  python3 -B "$T/games.py" "$P" "$C" "$SF" "$group"
done
node "$T/verify.mjs" "$WASM" "$P"
~~~

To test all offline options together, run `cargo test --locked --all-targets --all-features --no-fail-fast`.
