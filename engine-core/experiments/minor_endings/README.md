# Crownforge game history and minor-piece endings

**Research branch.** In the [move 48 replay](repeat.pgn), Crownforge chose **48.Bd4** and delivered **82.Qa7#**. The parent chose 48.Be3 and lost. Both games repeated move for move on a fresh run. This was a conversion of a known advantage after 94 scripted plies. The two [games from the starting position](normal.pgn) at 150 ms per move were losses, one with each color.

## How history affected the decision

Testing the diagram alone missed the error. After 46.Kf3 Kg5 47.Ba7 Kf5, the line 48.Bd4 Kg5 returns to the position after 46...Kg5 for a **second** time. The parent treated this as a draw in search. The updated engine counts played positions separately, keeps its cycle cutoff for hypothetical lines and excludes positions before a search null move. A second visit can use a cached move for ordering but must search for a fresh score. The single-line and MultiPV roots now agree on a third visit. The [tests](../../tests/tactics.rs) include a second visit where mate still follows.

With no queens or rooks and a bishop present at the root, the classical evaluator rewards a bishop covering the promotion square of a clear enemy passer on its sixth or seventh rank. It also values retaining a second pawn when ahead in minor pieces. In the replay, Bd4 covers a1 and keeps the black king out of e5. A previous [two-million-node analysis](../defensive_continuations/endgame.json) evaluated Bd4 at +3.30 and Be3 at +0.27. Those are search estimates.

## Results

Native Stockfish 19 used one thread, skill 20, no strength limit and no pondering. Both engines received the listed requested budget for every move. Engines account for nodes differently. Each [restart](line.pgn) preserves the played moves but starts fresh processes. The PGN comments mark where the engines took over.

| White to play | Nodes per move | Parent | Trial |
| --- | ---: | --- | --- |
| 25 | 20,000 | Draw | Loss |
| 46 | 20,000 | Draw | Draw |
| 48 | 10,000 | Loss | Loss |
| 48 | 20,000 | Loss | Win |
| 48 | 50,000 | Draw | Draw |

**Regression when starting at move 25.** In the [one-million-node review](review.json), Stockfish still liked both first differing moves, 30.Bc5+ (+4.75) and 30.Ne6+ (+4.78). The largest gap in the 20 White decisions reviewed came later. In the new line 46.Bb6 allowed ...c5 (+0.09), while 46.Na6 retained +4.17. This position has a queen and a rook and differs from the separate move 46 restart. Losing the advantage here does not explain the entire loss.

**Archived games.** At 20,000 nodes per move, [75 positions](archive.json) yielded 17 different first moves, 15 of 48 with a possible second visit and two of 27 minor-piece endings. Stockfish at 300,000 nodes per candidate rated nine changes higher, seven lower and one equal. Playing out [all 17 pairs](changes.pgn) yielded 9 points out of 17 for each build. The parent scored eight wins, two draws and seven losses. The trial scored seven wins, four draws and six losses. One loss became a draw, one draw became a win and two wins became draws.

The [plan](PLAN.md), replay, puzzle set and archived games informed development. Repeats show reproducibility. No Elo gain can be inferred from this sample.

## Verification

- Puzzle first-move matches stayed at [1,155 of 1,279](10000.json) and [1,168 of 1,279](20000.json). All 1,261 positions outside the minor-piece condition had identical search results without prior history. Native and SIMD WebAssembly agreed on all 1,279 at 10,000 nodes.
- [All ten perft divides](../bitboards/divide.json) agreed with Stockfish at every root move. The start position reached 119,060,324 at depth six and Kiwipete reached 193,690,690 at depth five.
- Formatting, native Clippy with default and all features, and SIMD WebAssembly Clippy passed. All 112 default tests passed. [Allocation tests](../../src/search/alloc_tests.rs) cover interrupted and completed search, board and history restoration, and a deliberately misleading cached score.
- Enabling every offline experiment together produced 122 passes and **five failures**. All 87 library tests passed. The failing integration checks cover a trapped knight, a pawn blockade, two outside-passer decisions and a rook tactic. The same five checks failed on the prior experimental build. Their assertions remain in place.
- The [replay checker](verify.mjs) verified 48 games and 4,038 engine plies after their prefixes. It checked legal move counts against the SIMD build, final results and first moves and depths for the fixed-node trial positions.

## Reproduce

Run in a disposable checkout from engine-core. The scripts overwrite experiment output. Use Python with python-chess and Node. Set PRIOR to the default release UCI built at [the parent](https://github.com/eqqorin/grandmaster-academy/commit/a28c9913c2f7208d530aa8150f3cb243caa43068), NEW to this release UCI, SF to the Stockfish binary identified by SHA-256 in the results, and WASM to the directory containing the SIMD web bindings built with wasm-bindgen 0.2.100. For a replay check of committed records only, run the final Node command with T and WASM set. Timed games vary.

~~~sh
T=experiments/minor_endings
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo clippy --locked --all-targets --all-features -- -D warnings
cargo test --locked --all-targets
cargo build --locked --release --bin uci --example divide
python3 -B experiments/bitboards/divide.py target/release/examples/divide "$SF"
node scripts/browser_parity.mjs "$NEW" "$WASM" 10000
for n in 10000 20000; do
  python3 -B "$T/audit.py" "$n" "$PRIOR" "$NEW" > "$T/$n.json"
done
samples=$(mktemp)
python3 -B "$T/audit.py" samples > "$samples"
python3 -B "$T/audit.py" archive "$PRIOR" "$NEW" "$SF" "$samples" > "$T/archive.json"
python3 -B "$T/archive_games.py" "$PRIOR" "$NEW" "$SF"
for group in line normal repeat; do
  python3 -B "$T/matches.py" "$PRIOR" "$NEW" "$SF" "$group"
done
python3 -B "$T/review.py" "$SF" > "$T/review.json"
node "$T/verify.mjs" "$WASM"
~~~

To reproduce the offline experimental failures separately, run `cargo test --locked --all-targets --all-features --no-fail-fast`.
