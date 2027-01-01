# Crownforge against a queen fork

**Research branch.** The new build converted a winning position from move 46 and recovered a draw in the longer replay from move 25. Both results repeated with fresh processes. The two [games from move one](normal.pgn) used 150 milliseconds per move and ended in losses, one with each color. These games do not establish a change in playing strength.

## The decision

The black queen on e5 attacked the undefended bishop on c5 and knight on c7. The [parent](https://github.com/eqqorin/grandmaster-academy/commit/5447d8155f58715bb4361a885cd3ce39ebdbc3b7) chose 46.Bb6 at 20,000 nodes. This defended the knight but let the c-pawn run. **46.Na6** defends the bishop and keeps the pawn blocked. The [earlier one-million-node review](../minor_endings/review.json) estimated +4.17 for Na6 and +0.09 for Bb6.

The [search](../../src/search/coordination.rs) gives a quiet move two extra plies when it moves one forked piece to an unattacked square and protects another target of the same queen. Both Na6 and Bb6 qualify. Single-line and MultiPV searches check the reply and follow-up. The extension uses the existing per-line limit. Scores still come from search.

The classical evaluator also counts the squares a queen controls next to the opposing king. In a root position with one queen and no supporting non-pawn pieces, it adds 24 centipawns of pressure per controlled square when the other side has more than nine points of non-pawn material. Rooks count five and minor pieces count three. The adjustment ends if the queen disappears or either side gains another queen.

## Games against Stockfish 19

Stockfish ran with one thread, skill 20, strength limiting disabled and no pondering. Both sides were given the same requested nodes per move. Node accounting differs between engines. The [PGNs](line.pgn) mark the end of each scripted prefix. Each restart preserves the actual moves and starts fresh engines, so the reply from a longer game can differ even at an identical position.

| Replay start | Nodes per move | Parent | Candidate |
| --- | ---: | --- | --- |
| 25 | 20,000 | Loss | Draw by repetition |
| 46 | 10,000 | Loss | Loss |
| 46 | 20,000 | Loss | Win with 89.Qe3# |
| 46 | 50,000 | Loss | Draw by repetition |
| 48 in the separate bishop ending | 20,000 | Win | Win with 82.Qa7# |

The [fresh runs](repeat.pgn) replayed both versions from moves 46 and 25 at 20,000 nodes. The 46.Na6 conversion began with an advantage after 90 scripted plies. The same first move also led to a loss at 10,000 nodes and a draw at 50,000 nodes.

## Checks beyond the original game

- A broader trial changed 47.f3 to 47.Rd3+ in a rook and bishop versus queen ending, turning a draw into a loss. Restricting the pressure term to a material advantage restored 47.f3. Both versions drew the [60-ply continuation](changes.pgn). A [regression test](../../tests/coordination.rs) covers this position and both colors of the fork.
- The [38 archived positions](archive.json) include 23 queen forks and 15 queen-versus-pieces endings. Eight search results changed. Only one changed the first move. At 300,000 requested nodes per move Stockfish evaluated the original Qd4 at −7.08 and the trial f4 at −7.33 for the mover. Both continuations lost. This sample informed the material restriction and is development data.
- Puzzle first-move hits held at [1,155 of 1,279](10000.json) and [1,168 of 1,279](20000.json). All 1,273 positions outside both root conditions matched on move, score, depth, nodes and principal variation. The SIMD WebAssembly and UCI builds agreed on all 1,279 at 10,000 nodes.
- All [ten perft divides](../bitboards/divide.json) matched Stockfish at every root move. The starting position reached 119,060,324 at depth six and Kiwipete reached 193,690,690 at depth five.
- Formatting and Clippy passed, including Clippy with all features and for the SIMD WebAssembly library. All 119 default tests passed. [Allocation counting](../../src/search/alloc_tests.rs) covered completed and interrupted searches for single-line and MultiPV modes.
- With all offline experiments enabled together, 129 tests passed and five existing integration tests failed. These are the same trapped-knight, blockade, two outside-passer and rook-tactic checks that failed on the parent. All 91 library tests passed in this configuration.
- The [replay checker](verify.mjs) confirmed 20 game records and 1,559 engine plies. For all nine fixed-node candidate starts, WebAssembly reproduced the first move, depth and node count.

## Reproduction

Use a disposable checkout from engine-core. The scripts regenerate tracked outputs. Use Python with python-chess, Node, Rust with wasm32-unknown-unknown, and wasm-bindgen 0.2.100. Set PRIOR to the parent release UCI, NEW to this release UCI, SF to the Stockfish 19 binary matching the recorded SHA-256 and WASM to a fresh bindings directory. Timed results vary. The final Node command can verify the committed reports without rerunning the matches.

~~~sh
T=experiments/queen_forks
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo clippy --locked --all-targets --all-features -- -D warnings
cargo test --locked --all-targets
cargo build --locked --release --bin uci --example divide
python3 -B experiments/bitboards/divide.py target/release/examples/divide "$SF"
RUSTFLAGS="-C target-feature=+simd128" cargo clippy --locked --lib --target wasm32-unknown-unknown -- -D warnings
RUSTFLAGS="-C target-feature=+simd128" cargo build --locked --release --lib --target wasm32-unknown-unknown
wasm-bindgen --target web --out-dir "$WASM" target/wasm32-unknown-unknown/release/gma_engine.wasm
cp ../src/engine/sharedTable.js "$WASM/../sharedTable.js"
node scripts/browser_parity.mjs "$NEW" "$WASM" 10000
for n in 10000 20000; do
  python3 -B "$T/screening.py" "$n" "$PRIOR" "$NEW" > "$T/$n.json"
done
samples=$(mktemp)
python3 -B "$T/screening.py" samples > "$samples"
python3 -B "$T/screening.py" archive "$PRIOR" "$NEW" "$SF" "$samples" > "$T/archive.json"
for group in line repeat changes normal; do
  python3 -B "$T/replays.py" "$PRIOR" "$NEW" "$SF" "$group"
done
node "$T/verify.mjs" "$WASM"
~~~

Reproduce the experimental configuration separately with `cargo test --locked --all-targets --all-features --no-fail-fast`.
