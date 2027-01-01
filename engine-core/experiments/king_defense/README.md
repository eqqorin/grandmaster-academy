# Crownforge under time pressure

The branch changes the native UCI worker and the emergency move used by both native and browser search. A separate Cargo feature, `king-defense`, remains disabled by default. The [evaluation trial](pairs.pgn) scored 14/32 against the revised default across 16 openings played in both colors. It also lost four net hits on the puzzle suite. These results do not support enabling the evaluation for normal games.

## What happens on a short clock

The [native driver](../../src/bin/uci.rs) now starts one search thread, loads the network and prepares the transposition table before acknowledging readiness. It sends one request at a time. Stopping a search waits for completion before resetting the cancellation flag. The worker recycles its table with exclusive access and clears the entries. The experimental `uci-hints` path keeps its separate previous table for ordering only.

Time waiting for the worker counts against the requested budget. If the clock runs out after a completed iteration, the engine returns the last complete line. If no iteration completed, the [emergency rule](../../src/search.rs) chooses a legal move and still reports depth zero. It does not restart the search, invent a completed depth or override a terminal result. It uses a bounded scan of root candidates with static exchanges. The search node count only covers search work, excluding this scan. On an already expired clock this scan still costs time.

### How the fallback changed

1. The [old build](baseline.json) took the first legal move. It played a3 in a test where gxf3 wins a queen.
2. Standard move ordering favored captures, promotions and quiet moves suggested by the starter network. In the [six initial probes](emergency.json) the queen captured a pawn on h2 while a rook was under attack. In a different game Kf2 left a knight hanging.
3. The [material comparison](fallback.json) deducted the largest immediate exchange loss on the destination or on another friendly knight, bishop, rook or queen. This found Na4 to save the knight. It also chose 25...Rd7 in the rook position, allowing 26.Qa8+ Rd8 27.Qxd8+ Be8 28.Qxe8#.
4. The [final rule](confirm.json) also penalizes uncovering a new empty square for a queen or rook check on the home rank. It keeps checking counterplay available. In the rook position the engine now chooses 25...Rc8, preserving the back rank. Black remains materially worse. The heuristic does not prove that any move is safe.

The [regressions](../../tests/time_pressure.rs) cover expired clocks, node exhaustion, cancellation, promotion, pins, en passant, mate and the two hanging pieces. The [allocation tests](../../src/search/alloc_tests.rs) cover the emergency scan, table clearing, normal search and MultiPV. The [UCI tests](../../tests/uci.rs) exercise 16 consecutive stop and restart cycles.

### Interrupted searches

With a one-node limit the first iteration cannot finish. Against the expected first moves of [1,279 distinct puzzles](interruptions.json), excluding mate in one, the previous default scored 94 and the final default scored 305. The new fallback gained 251 hits and lost 40. This checks only the emergency decision. A normal completed search is much stronger.

In [16 more positions](confirm.json) from the paired games, compared with the previous default at one node, Stockfish preferred 10 emergency choices, disliked four and gave two equal scores. Each distinct move received 300,000 nodes. These positions were also used for internal games. They are separate from the six examples used to develop the fallback. The final adjustment for back-rank danger changed one of the six examples and none of the 16 additional positions.

| Recorded zero-depth turn | Previous | Final | Previous evaluation | Final evaluation |
| --- | --- | --- | ---: | ---: |
| Black after 1.e4 | a5 | Nc6 | −0.90 | −0.50 |
| Black on move 9 | bxc6 | bxc6 | −1.35 | −1.35 |
| Black on move 25 | a4 | Rc8 | −9.02 | −5.14 |

The moves are replays at a one-node limit of the three positions from the [earlier timing report](../pawn_center/timing.json). Evaluations are Stockfish estimates in pawns from Black's perspective. The [recorded lines](fallback.json) use a score of 5,000 minus distance in moves to encode a forced mate, signed for the player to move.

## Defensive evaluation

The [optional code](../../src/search/defense.rs) activates on positions with at least 20 pieces, a rook and a queen on each side, and a pinned minor piece or a flank king facing an advanced enemy pawn. A pin requires a matching slider revealed by removing just the blocker. A storm requires a king on its home rank on files a–c or f–h and an enemy pawn within four ranks on those three files.

The classical evaluation charges the defending side 24 centipawns per pinned minor and another 24 if an enemy knight attacks it. A storm costs 16 per attacking pawn, another 24 for each one on relative rank two or three, 48 per missing pawn on the wing's second rank and 24 per file separating the queen from the king beyond two files. An advanced queen with the king still on d1, e1, d8 or e8 on its own back rank costs 72. Removing either queen disables the adjustment.

### The two original decisions

We used the [previous losses](../pawn_center/losses.json) to tune the weights. A small grid of 48 settings explored the pin, shelter, queen distance and queen development terms. Four settings found both target moves at the original node counts. The tests below use the complete game histories. They are development results. Scores come from separate Stockfish 19 searches at one million nodes per forced move and are given in pawns for the moving side.

| Turn | Original nodes | Earlier choice | New choice | Estimated change | Reference move found |
| --- | ---: | --- | --- | ---: | ---: |
| White 14 | 56,704 | a3 | Qe3 | −2.95 to −0.87 | 5 of 7 budgets |
| Black 7 | 6,400 | Qd6 | Bd7 | −1.98 to −0.44 | 7 of 7 budgets |

In the [full search records](decisions.json), White sees ...b4 and moves its knight to a4 after Qe3. At 200,000 and 500,000 nodes it returns to a3. Black unpins the knight with Bd7 at every tested budget. This gives White the option to trade on d7, removing the pinned knight's attacker.

### Performance on separate positions

The [selection script](selection.py) excluded both game histories from the previous trial. The first 62 positions came from the balanced opening book and two from an earlier match. The first 48 [positions](positions.json) had 26 turns for White and 22 for Black. The last 16 furnished the paired games.

- In the [48 decisions](independent.json) at 20,000 nodes, 23 moves were unchanged. Stockfish preferred 11 new moves and 14 old moves at 300,000 nodes per alternative. All five changes of at least half a pawn favored the trial again at one million nodes. The smaller changes are sensitive to search depth.
- In the [paired match](pairs.json) with 10,000 nodes per side per move, the evaluation won 11, drew 6 and lost 15. It won four opening pairs, tied six and lost six.
- In the [1,279 puzzles](puzzles.json) at 10,000 nodes, the feature activated on 169. In that subset the default solved 153 and the trial solved 149. The other 1,110 had identical moves, scores, depths, node counts and full lines. The [worker change alone](baseline.json) preserved all 1,279 completed searches against the previous default.

## Match and clock verification

Each clock comparison ran two long-lived UCI processes, alternated which engine went first, and measured 72 searches per engine per budget, spread equally across the six histories. The measurements include process communication and OS scheduling. Depth zero means no iteration completed. A positive node count can still accompany depth zero.

| Requested time | Earlier zero nodes | Final zero nodes | Earlier zero depth | Final zero depth |
| --- | ---: | ---: | ---: | ---: |
| 1 ms | 16 | 10 | 19 | 11 |
| 2 ms | 19 | 3 | 21 | 5 |
| 5 ms | 2 | 0 | 2 | 0 |
| 10 ms | 6 | 1 | 6 | 1 |
| 25 ms | 2 | 1 | 2 | 1 |
| **360 per engine** | **45** | **15** | **50** | **18** |

The [final comparison](repeat_clock.json) recorded two-thirds fewer zero-node turns. It also recorded some long delays, including one response of 429 ms on a requested 25 ms budget. The 95th percentile of wall time increased for four of five budgets. This measures reliability of completing an iteration on the shared runner. It does not establish a wall-time speedup or a hard deadline guarantee.

In the separate [earlier comparison](short_clock.json), the original default had 13 zero-node turns against five for the first worker implementation. The original engine's different results across runs demonstrate why the relevant comparison is within each run.

### Games from the standard position

Both builds played White and Black against Stockfish 19 with one thread, skill level 20, pondering off and strength limiting off. No opening moves were supplied. The [250 ms games](duel.pgn) used the first worker and the first defensive build. Stockfish won all four. The [search logs](duel.json) show positive nodes and depth throughout. The four results stand apart from the internal match, which used predetermined opening histories.

In the [150 ms repeat](repeat.pgn) the final builds also lost all four games. The [logs](repeat.json) show one emergency decision, by the trial as White on move 12 in the third game. It reported zero nodes and depth zero after 421 ms. In a separate [review of that turn](observed.json), Stockfish preferred 12.h3, matching the fallback. The earlier default's first legal move was 12.b3. The two forced evaluations at 300,000 nodes were −0.75 for h3 and −2.23 for b3. That single move did not save the game.

## Build checks

The [test summary](tests.json) shows 130 passing tests for the default and 136 for the isolated evaluation. With all offline experiments on, 159 tests passed and 16 failed. Those failures include all [14 previous failures](../pawn_center/tests.json) along with the two new king safety positions. In that configuration the hybrid evaluator can return before the classical adjustment, and several experimental search changes also run. No test was disabled for the combination.

Formatting and Clippy with warnings denied passed for native default, king-defense and all features. Both separate WebAssembly configurations passed Clippy. Both release builds matched their SIMD WebAssembly versions on all 1,279 puzzles at 10,000 nodes. The modules measured 270,744 bytes for the default and 273,116 bytes for the experiment using `gzip -n -9`.

All [ten perft divides](../bitboards/divide.json) matched Stockfish move by move, including the initial position at depth six with 119,060,324 nodes and Kiwipete at depth five with 193,690,690. The [independent verifier](verify.mjs) uses chess.js to replay the games and checks scores, principal variations, actual node counts, engine identities and the archived position histories.

## Reproducing the comparisons

Use disposable checkouts with Rust, wasm32-unknown-unknown, wasm-bindgen 0.2.100, Node, Python 3.11 or later and python-chess. Start each build in `engine-core`. Keep the same embedded network throughout. The match scripts check the Stockfish 19 binary digest in the archive. The reference engine only runs in the offline comparison scripts.

| Binary variable | Checkout | Features |
| --- | --- | --- |
| P | [Earlier default](https://github.com/eqqorin/grandmaster-academy/commit/1b6f9f81d63db45d52eb8470de87ef9bfdf38921) | Default |
| D | [Worker and ordering](https://github.com/eqqorin/grandmaster-academy/commit/061343aaa327990f47870eb0207006a18898a70f) | Default |
| K | [First defensive build](https://github.com/eqqorin/grandmaster-academy/commit/07e1be62c63e4b8d7004481e242b3b7c4d2ad92d) | king-defense |
| M | [Material fallback](https://github.com/eqqorin/grandmaster-academy/commit/79ca466d65a3c965e6c2d54a4337679564d7a70d) | Default |
| F | [Final worker](https://github.com/eqqorin/grandmaster-academy/commit/6da9415e2fbe960801d8dd92ac05d3af1d69b1d4) | Default |
| G | Same final checkout | king-defense |

Use the following for each build. Assign BINARY to a distinct absolute destination and export its path under the variable name in the table. For browser checks put builds D and K in FIRST_WEB and F and G in FINAL_WEB, each with sibling directories named default and trial.

~~~sh
flags=""
label=default
# For K and G only, set flags="--features king-defense" and label=trial.
cargo build --locked --release --bin uci --example divide $flags
cp target/release/uci "$BINARY"
RUSTFLAGS="-C target-feature=+simd128" cargo build --locked --target wasm32-unknown-unknown --release --lib $flags
mkdir -p "$WEB"
cp ../src/engine/sharedTable.js "$WEB/"
echo '{"type":"module"}' > "$WEB/package.json"
wasm-bindgen --target web --out-dir "$WEB/$label" target/wasm32-unknown-unknown/release/gma_engine.wasm
~~~

Run these checks in the final checkout. Set SF to the reference executable. The archive contains results for every configuration. The combined configuration has known failures and can be reproduced separately using `cargo test --locked --all-targets --all-features --no-fail-fast`.

~~~sh
T=experiments/king_defense
cargo fmt --check
for flags in "" "--features king-defense" "--all-features"
do
  cargo clippy --locked --all-targets $flags -- -D warnings
done
for flags in "" "--features king-defense"
do
  cargo test --locked --all-targets $flags
  RUSTFLAGS="-C target-feature=+simd128" cargo clippy --locked --lib --target wasm32-unknown-unknown $flags -- -D warnings
done
python3 -B experiments/bitboards/divide.py target/release/examples/divide "$SF" | diff - experiments/bitboards/divide.json
node scripts/browser_parity.mjs "$F" "$FINAL_WEB/default" 10000
node scripts/browser_parity.mjs "$G" "$FINAL_WEB/trial" 10000
node "$T/verify.mjs" "$FIRST_WEB"
node "$T/verify.mjs" "$FINAL_WEB" final
~~~

To generate fresh evidence in a separate disposable copy, run the commands below from the tip of the branch. Time controls and wall times depend on the machine. Keep the historical files in the other experiment directories at the same commit. Repeat the verification commands afterward.

~~~sh
python3 -B "$T/short_clock.py" "$P" "$D"
python3 -B "$T/baseline.py" "$P" "$D"
python3 -B "$T/duel.py" "$D" "$K" "$SF"
python3 -B "$T/selection.py"
for mode in decisions independent puzzles
do
  python3 -B "$T/assess.py" "$mode" "$D" "$K" "$SF"
done
python3 -B "$T/pairs.py" "$D" "$K"
python3 -B "$T/emergency.py" "$SF"
python3 -B "$T/fallback.py" "$P" "$D" "$M" "$SF"
python3 -B "$T/confirm.py" "$F" "$G" "$SF"
python3 -B "$T/interruptions.py" "$P" "$F"
python3 -B "$T/short_clock.py" --repeat "$P" "$F"
python3 -B "$T/duel.py" --repeat "$F" "$G" "$SF"
python3 -B "$T/observed.py" "$P" "$F" "$G" "$SF"
~~~
