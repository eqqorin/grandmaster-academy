# Defending against an outside passed pawn after exchanges

**The new build drew a continuation that the parent lost.** At 20,000 nodes per move from move 25, the first difference was 28.c4. A second run reproduced both games move for move. The draw came after 112...Bb1 under the fifty-move rule. The sample is small, positions overlap and the same build regressed in a separate follow-up. Keep this change on the research branch.

**Both builds checkmated Stockfish 19 from a winning position before 28.c4** at 100,000 nodes per move. They played the same 83 plies through 69.Re8#. This shows they could finish that exercise. The candidate lost both [games from the initial position](normal.pgn) at 150 ms per move.

## What changed

The [reference analysis](diagnosis.json) scored 25.g3 at −0.20 and 25.Bd4 at −0.82 for White. Both builds still played Bd4 at 20,000 nodes. Starting after a scripted 25.g3, [both lost](alternative.pgn). In the earlier game 26...Re2 led to a larger error. On move 30 the parent chose Rxd6, allowing ...cxd4 and a dangerous outside passer. Stockfish scored Rxd6 at −1.64 and Be3 at −0.26 in separate searches requesting one million nodes.

In queenless searches where the existing [blockade condition](../../src/search/blockade.rs) applies, the [new code](../../src/search/blockade_race.rs) counts the bishops and knights left relative to the root. Once at least two have gone, it checks for an open path on the a- or h-file, no defending pawn ahead on the neighboring file, and a king too far from the promotion square to catch the runner on its own. The classical evaluator awards the passer another 96, 192 or 288 centipawns on relative ranks five, six and seven. A qualifying push to the sixth also gets up to two extra plies from the existing extension budget.

The distance test is an estimate. Other pieces may still intervene. The score also depends on the root, so restarting a search after a trade changes the adjustment. The weight and depth were selected on the known example and puzzle screens. A broader version retreated prematurely with 28.Ra1 in the ...Re2 line. The [new regressions](../../tests/outside_passer.rs) require 28.Rb7 there and 30.Be3 at three budgets. At 20,000 nodes the build still misses 32.Ra8 if started after the earlier mistake. The original [24.Ra1 test](../../tests/blockade.rs) now passes at 100,000 nodes too.

## What the replays show

In [round four](line.pgn) Black varied with 26...Bb3 27.Re1 a4. Moving the c-pawn opens the d4 bishop's attack on the b2 rook. Fresh one-million-node searches scored 28.c4 at +4.95 and the old 28.Ng5 at −0.20. White eventually lost the advantage. [Tracing the decisions](conversion.json) led to [a two-million-node check](endgame.json) of 48.Bd4 (+3.30) and the played 48.Be3 (+0.27). Bd4 controls a1 and stops the black king entering e5.

| Starting point | Requested nodes per move | Parent | Candidate |
| --- | ---: | --- | --- |
| [Move 20](line.pgn) | 20,000 | Loss | Loss |
| [Move 25](repeat.pgn) | 10,000 | Loss | Loss |
| Move 25 | 20,000 | Loss | Draw |
| Move 25 | 50,000 | Loss | Loss |
| [Moves 20 and 25](earlier.pgn) | 100,000 | Two losses | Two losses |
| [Move 28 before c4](advantage.pgn) | 10,000 | Loss | Loss |
| Move 28 before c4 | 20,000 | Loss | Draw |
| Move 28 before c4 | 50,000 | Draw | Loss |
| Move 28 before c4 | 100,000 | Win | Win |
| [Move 30 before the trade](line.pgn) | 10,000 / 20,000 / 50,000 | Three losses | Three losses |
| Move 32 after the trade | 20,000 | Loss | Loss |

The earlier plies are marked in the PGNs. Black can play differently after a restart because the engine starts with a fresh search history. The reference was native Stockfish 19 with one thread, highest skill, strength limiting off and no pondering. Equal requested budgets do not imply equal time or identical node accounting.

### Broader checks

- In the [46 archived positions](archive.json), 16 search results changed, including four different first moves. Three of the four had a better reference evaluation and one was worse. The reference rated all four as losing for the side to move under both choices. Both builds [lost all four](changes.pgn).
- Puzzle hits stayed at [1,155 of 1,279](10000.json) and [1,168 of 1,279](20000.json). All 1,261 positions outside the existing root condition retained the same move, score, node count, depth and principal variation. Native and SIMD WebAssembly search matched on all 1,279 puzzles at 10,000 nodes.
- All ten [perft divides](../bitboards/divide.json) matched Stockfish at every root move. Start depth six returned 119,060,324 and Kiwipete depth five returned 193,690,690.
- Formatting and native Clippy passed for the default build and Clippy passed with all features and for the SIMD WebAssembly library. The default suite passed 105 tests. The all-feature library passed 82 tests. Allocation counting covered interruption, full search and board restoration in the new extension.
- **Six of ten strict integration tests failed with all experimental features enabled together.** The four earlier failures remain. The two additional failures chose Rxd6 and Ng5 in the new tests. Expectations remain unchanged.

## Reproduction

Run from engine-core in a disposable checkout. Use Python with python-chess and Node. Set PRIOR to the release UCI from [the parent](https://github.com/eqqorin/grandmaster-academy/commit/e5a07e3b5890c28e7ef128eb204321bfbce13ae0), NEW to this default release UCI, SF to the reference binary identified in the JSON files, and WASM to the web bindings generated with wasm-bindgen 0.2.100 and simd128. The study commands regenerate tracked results. Timed games vary between runs. The replay checker also works on the committed results with only Node and the built WASM directory. It verified 42 games and 3,177 plies after the scripted prefixes.

~~~sh
T=experiments/defensive_continuations
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo clippy --locked --all-targets --all-features -- -D warnings
cargo test --locked --all-targets
cargo test --locked --lib --all-features
cargo build --locked --release --bin uci --example divide
python3 -B experiments/bitboards/divide.py target/release/examples/divide "$SF"
node scripts/browser_parity.mjs "$NEW" "$WASM" 10000
python3 -B "$T/probe.py" "$SF" > "$T/diagnosis.json"
for n in 10000 20000; do
  python3 -B experiments/blockade/check.py "$PRIOR" "$NEW" --nodes "$n" > "$T/$n.json"
done
python3 -B experiments/blockade/check.py "$PRIOR" "$NEW" --archives "$SF" > "$T/archive.json"
python3 -B "$T/replay.py" "$PRIOR" "$NEW" "$SF" line
python3 -B "$T/replay.py" "$PRIOR" "$NEW" "$SF" changes
python3 -B "$T/confirm.py" "$PRIOR" "$NEW" "$SF" repeat
python3 -B "$T/confirm.py" "$PRIOR" "$NEW" "$SF" normal
python3 -B "$T/alternative.py" "$PRIOR" "$NEW" "$SF"
python3 -B "$T/advantage.py" "$PRIOR" "$NEW" "$SF" advantage
python3 -B "$T/advantage.py" "$PRIOR" "$NEW" "$SF" earlier
python3 -B "$T/conversion.py" "$SF" > "$T/conversion.json"
python3 -B "$T/endgame.py" "$SF" > "$T/endgame.json"
node "$T/verify.mjs" "$WASM"
# Experimental failures
cargo test --locked --all-features --test back_rank --test blockade --test rook_endings --test outside_passer --no-fail-fast
~~~
