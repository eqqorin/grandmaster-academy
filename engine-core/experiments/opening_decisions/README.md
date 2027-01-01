# Crownforge back rank search

**Crownforge converted a winning endgame that it previously drew.** The 12 timed games against Stockfish 19 from normal openings were all losses. The change is experimental and has no demonstrated rating gain.

The [prior version](https://github.com/eqqorin/grandmaster-academy/commit/13a4069416b0e4f8e8a2bc9467c74d9bfa141bf1) and [trial](https://github.com/eqqorin/grandmaster-academy/commit/cbe65b1118011a11aa0b0189e7f7986767fe9e34) used the default release features. The trial changes search only. There are no new weights, opening book entries, external engine dependencies or live site changes.

## An independent example

In [archive position 14](archives.json), White has a pawn on c7 ready to promote, a knight on d6 and a rook on a3. The previous build took the bishop with 36.Nxc8. The trial found **36.Rb3**, preparing Rb8. At 20,000 nodes, play continued 36...Kf8 37.Rb8 Ke7 38.Nxc8+ Kd7 39.Rxa8 Kxc7 40.Nxa7. The trial won in 65 plies. The control drew under the fifty-move rule.

| Requested nodes per move for each player | Prior | Trial |
| ---: | --- | --- |
| [10,000](confirm.pgn) | Win in 161 plies | Win in 33 plies |
| [20,000](outcomes.pgn) | Draw in 186 plies | Win in 65 plies |
| [50,000](confirm.pgn) | Loss in 144 plies | Win in 43 plies |

The 20,000-node comparison used the [planned sample](PLAN.md). We chose this example for further examination after observing the changed result. The other two budgets and [a second run with all 70 earlier plies](confirm.json) are follow-ups on the same position. Replaying the earlier moves reproduced the same continuation at 20,000 nodes. The example was then added to the regression suite.

The reference already assessed both first moves as winning for White. An independent search requesting one million nodes per forced move scored Nxc8 at +5.89 and Rb3 at +9.28. Equal requested node counts let us compare the two Crownforge builds against the same opponent. Engines can count nodes differently.

## Why the search changed

In the [previous 12 losses](../conversion/guarded/reference.pgn), the largest drop among the [screened moves](losses.jsonl) came in game nine. At 300,000 requested nodes Stockfish scored 20.Ra3 at −0.32 and 20.Bxb6 at −4.93. The latter allows 20...axb6 21.Rxa8 Rxa8 22.Rxe5 Ra1. After 23.Re1, the quiet 23...Ba2 adds an attack on the b1 knight. Moving the knight can expose the e1 rook and the king behind it.

The [search code](../../src/search/back_rank.rs) uses horizontal bitboard rays. At a queenless root, one side must have its king and a minor piece on the home rank, and the opponent needs a rook and a minor piece. For each qualifying node the search locates rook entry squares and additional knight or bishop attacks on a target already under rook pressure. Quiet threats get up to two extra plies and are protected from late move pruning and reduction. They share the existing allowance of eight extra plies per line. A rook sliding along the same rank earns no extra depth. The search still checks legality and calculates the score.

We explored ordering changes, more quiet moves in quiescence, and several extension sizes on the development example. The chosen extension required no quiescence or ordering changes. [Both native builds](retry.json) repeated their respective choices at 10,000, 20,000, 50,000, 100,000, 150,000 and 250,000 nodes, with history and from the FEN alone. The new build picked Ra3 every time. At one million nodes per forced move the reference scored Bxb6 at −5.21 and Ra3 at −0.34.

**Both versions still lost the [game nine replay](retry.pgn).** The [follow-up review](recheck.json) identified 24.Bd4 (−2.02) instead of 24.Ra1 (−0.48), which puts the rook behind Black's passed a-pawn. On move 28, Bd4 again scored worse than c4. These scores are reference estimates.

## How often did it help?

The [archive screen](archives.json) took the first qualifying position from distinct earlier games and excluded duplicate diagrams, the puzzle corpus and this trial's development cases. Each search started from a FEN. Of 78 positions, 12 changed at least one search field and three changed the first move. We played out all three with both builds against Stockfish, even where the new evaluation was worse.

| Position | Prior move and reference score | Trial move and reference score | Result from the same FEN |
| --- | --- | --- | --- |
| 2, Black | Rd8, −5.14 | a5, −5.98 | Both lost |
| 7, White | Rf2, 0.00 | e4, +0.11 | Both lost |
| 14, White | Nxc8, +5.89 | Rb3, +9.28 | Draw became win |

Scores in this table use the [deeper recheck](recheck.json) from the moving side's perspective. The initial review requested 300,000 nodes per move. The [six playouts](outcomes.pgn) requested 20,000 each turn.

| Timed opening series | ms per move per side | Wins | Draws | Losses |
| --- | ---: | ---: | ---: | ---: |
| [Trial vs prior](prior.pgn) | 50 | 2 | 6 | 4 |
| [Trial vs Stockfish 19](reference.pgn) | 150 | 0 | 0 | 12 |

Each series played both colors from the initial position and five six-move lines. The reference used one thread, maximum skill 20, no strength limit, no pondering and its default network. Requested times were equal. The shared machine had variable load. [Replays](replay.json) check moves and results independently of timing.

[Eligible positions](exposure.json) occurred on only 18 of 702 trial turns against Stockfish, across three games. Against the prior build, 35 of 716 turns qualified. Fixed 20,000-node retries of the eligible turns produced only one changed choice per series. These retries help measure how narrow the change is. They cannot attribute the timed results to the new rule.

## Rejected opening experiment

A separate local trial targeted 4...Qe4+ in game two. In positions starting with both queens, at least 26 pieces and at least three minor pieces on one side's home rank, the experimental leaf evaluation charged 12 centipawns for each undeveloped minor. The charge doubled when that side's queen reached its relative fourth rank or beyond. It was disabled after a queen disappeared. The trial found 4...Bg4 at 50,000 nodes but chose 4...Bf5 at 20,000. The deeper check scored Qe4+ at −2.01, Bf5 at −1.82 and Bg4 at −0.25.

The [64-position screen](development.json) used the first six plies of distinct eligible lines from the local balanced opening set. At 20,000 nodes it changed 28 choices. Stockfish reviewed differing moves at 150,000 nodes per choice. In example 36 the trial missed 4.Nxe5 and played 4.Nbd2. At one million nodes the respective scores were +0.32 and −1.59. The penalty was discarded.

## Verification

* All 95 default native tests passed, including the forced mate in three, move generation, tactical cases and allocation checks. The 76 all-features library tests also passed. Those suites overlap.
* **Three of the six targeted integration tests fail with all research switches enabled together.** The combined version misses Ra3 in game nine, Rxg4 in the previous rook suite and Rd7 in the earlier pawn-race replay. The default build passed all six. Reproduce the combined failures with `cargo test --locked --all-features --test back_rank --test rook_endings --no-fail-fast`.
* Native Clippy with default and all features, SIMD WebAssembly Clippy and formatting passed with warnings denied. Tests cover mirrored positions, blockers, both kinds of minor piece, interruption, board restoration and zero allocations inside the search loop.
* The [10,000-node](nodes-10000.json) and [20,000-node](nodes-20000.json) screens retained all prior first-move hits, 1,155 and 1,168 respectively out of 1,279. Both builds scored 19/21 on eligible positions. Outside that subset all 1,258 moves, scores, principal variations, depths and node counts matched at both budgets.
* Perft divide matched Stockfish on [176 root moves and 316,641,530 leaf nodes](../bitboards/divide.json). The starting position at depth six gave 119,060,324 nodes. Kiwipete at depth five gave 193,690,690.
* A freshly compiled SIMD WebAssembly build in Node matched the native trial on all 1,279 positions at 10,000 nodes. The site's chess.js library and WebAssembly checked [24 opening games](replay.json) and [14 exercise runs](verified.json) against their logs. This includes repeated play from the same starts.

## Reproduce

Use the [existing test environment](../bitboards/README.md#reproduce) from engine-core. PRIOR and NEW point to the two release executables above. SF is the pinned offline Stockfish 19 binary. WASM is the fresh SIMD-enabled web build. Run the following to check the saved logs and generate new measurements in a temporary directory.

~~~sh
T=experiments/opening_decisions
OUT=$(mktemp -d)
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo clippy --locked --all-targets --all-features -- -D warnings
RUSTFLAGS="-C target-feature=+simd128" cargo clippy --locked --lib --target wasm32-unknown-unknown -- -D warnings
cargo test --locked --all-targets
cargo test --locked --all-features --lib
cargo build --locked --release --bin uci --example divide
python3 -B experiments/bitboards/divide.py target/release/examples/divide "$SF"
node scripts/browser_parity.mjs "$NEW" "$WASM" 10000
python3 -B "$T/diagnose.py" "$SF" --jobs 4 > "$OUT/losses.jsonl"
python3 -B "$T/cases.py" "$PRIOR" "$NEW" --nodes 10000
python3 -B "$T/cases.py" "$PRIOR" "$NEW" --nodes 20000
python3 -B "$T/cases.py" "$PRIOR" "$NEW" --archives "$SF" > "$OUT/archives.json"
python3 -B "$T/retry.py" "$PRIOR" "$NEW" "$SF" "$OUT/retry"
python3 -B "$T/recheck.py" "$SF" > "$OUT/recheck.json"
python3 -B "$T/outcomes.py" "$PRIOR" "$NEW" "$SF" "$OUT/outcomes"
python3 -B "$T/confirm.py" "$PRIOR" "$NEW" "$SF" "$OUT/confirm"
python3 -B "$T/exposure.py" "$PRIOR" "$NEW" > "$OUT/exposure.json"
python3 -B experiments/bitboards/match.py "$T/prior.jsonl"
python3 -B experiments/bitboards/match.py "$T/reference.jsonl"
node experiments/bitboards/replay.mjs "$WASM" "$T"
node "$T/replay.mjs" "$WASM"
~~~

To repeat the timed matches, run each separately with fresh log paths.

~~~sh
python3 -B experiments/bitboards/match.py "$OUT/prior.jsonl" --play "$NEW" "$PRIOR"
python3 -B experiments/bitboards/match.py "$OUT/reference.jsonl" --reference --play "$NEW" "$SF"
~~~
