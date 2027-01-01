# Crownforge pawn races after a rook exchange

**The engine now avoids a losing trade at lower node limits. It still lost the game.** The revised rule restored the previous build's result in a second ending that the first trial spoiled. Keep this branch experimental. These tests establish no improvement in playing strength.

The [prior build](https://github.com/eqqorin/grandmaster-academy/commit/68c40899e1c9e7e2dde5f061695e2a5e98b7706c), [first trial](https://github.com/eqqorin/grandmaster-academy/commit/ec9ca0841f1887eac3185911deafbeef1d828edb) and [revised build](https://github.com/eqqorin/grandmaster-academy/commit/23a16b595d7f6665c1c16984932e657dfc5b5472) were built with the default release features. Files in this folder cover the first trial. The [guarded folder](guarded/) contains the revised results. The website bundle is unchanged.

## What changed

In rook endings, a capture that leaves only kings and pawns already earns up to two extra plies. On the last rook capture the search may now spend up to four plies in total. The eight-ply cap still includes all other extensions on the line. The rule adds no evaluation points.

* A pawn must already be on its relative sixth rank when search starts. This restriction was added after the first trial.
* After the exchange, the capturing side needs a sixth-rank pawn with two clear squares ahead. An enemy pawn on an adjacent file ahead of it or a defending king within three moves of the queening square disqualifies that runner.
* A seventh-rank pawn for either side suppresses the extra depth. Quiescence already examines immediate promotions.
* Color normalization, file masks and distances use integer operations. The tests cover both colors, edge files, blockers, the shared depth cap, restoration of the board and zero heap allocations during the search.

## Two decisions worth replaying

### Diagram 12

[Original analysis](swings.jsonl) flagged 34.Rxc6? bxc6, which releases a dangerous black c-pawn. At one million requested nodes Stockfish 19 scored the trade at −8.75 pawns and 34.Rd7+ at 0.00 from White's perspective.

| Requested nodes | Prior | First trial | Revised |
| ---: | --- | --- | --- |
| 10,000 | Rxc6 | Rd7+ | Rd7+ |
| 20,000 | Rxc6 | Rd7+ | Rd7+ |
| 50,000 | Rd7+ | Rd7+ | Rd7+ |

The [decision games](guarded/decisions.pgn) include the original moves up to the marked position. With each engine requesting 20,000 nodes per turn, the game continued 34.Rd7+ Kc4 35.Rd4+? Kb3. A [deeper check](follow.json) favored 35.Rd1 (+0.03) over 35.Rd4+ (−3.57). The first and revised decision games were identical. A separate move-ordering trial found Rd1 but still lost after the pawn advanced. It was left out.

From the other two decisions, both control and revised builds drew diagram 4 by repetition and lost diagram 10. In diagram 10 both selected Kf3 at 10,000 nodes and Ra7 at 20,000 and 50,000. The [search choices and histories](guarded/decisions.json) show the remaining instability.

### Diagram 19

The first trial turned a draw into a loss from the same archived start. Its first different move was 53.e5? Rxf5. A [one-million-node recheck](divergence.jsonl) scored 53.Rd7 at +5.41 and 53.e5 at +0.08 when forcing each move separately. Those are estimates. The later play also matters.

The new regression test includes 52.Kc2 Kg7, the two reversible plies since the last capture. The [history comparison](guarded/history.json) ran each engine from the FEN alone, those two plies, and all 19 preceding plies. The two history inputs reproduced identical output in each build.

| 20,000 nodes | Prior | First trial | Revised |
| --- | --- | --- | --- |
| With game history | Rd7 | e5 | Rd7 |
| FEN alone | e5 | e5 | e5 |

A FEN does not encode positions previously visited. The revised WebAssembly worker reproduced both native choices. Standalone analysis of this position still misses Rd7.

## Measurements

A hit is an exact match to the saved first move. The four earlier rook regressions passed at both budgets. No solved position was lost or gained in either trial. The [10,000-node](guarded/nodes-10000.json) and [20,000-node](guarded/nodes-20000.json) reports also compare first moves, scores, node counts, depths and principal variations. All five fields agreed with the prior build on every one of the 1,080 positions outside the rook subset.

| Requested nodes | Rook hits | Other hits | Overall hits | Revised searches differing from prior |
| ---: | ---: | ---: | ---: | ---: |
| 10,000 | 172/199 | 983/1,080 | 1,155/1,279 | 5 |
| 20,000 | 176/199 | 992/1,080 | 1,168/1,279 | 6 |

The [plan](PLAN.md) describes how these development positions were selected. After the timed trials, we added fixed-node games from all 20 archived diagrams to check the effect of the clock. Both sides requested 20,000 nodes per move. Different engines count nodes differently. These games measure consistency between Crownforge versions against the same opponent. The 40 control games were repeated for each comparison.

| Build | Wins | Draws | Losses |
| --- | ---: | ---: | ---: |
| Prior | 11 | 5 | 24 |
| [First trial](matched.pgn) | 11 | 4 | 25 |
| [Revised](guarded/matched.pgn) | 11 | 5 | 24 |

The first trial changed four games and lost half a point. After restricting the rule to roots with a sixth-rank pawn, only two games had [different moves](guarded/divergence.jsonl). The results matched the control in all 40 games, including the restored draw in diagram 19. This is a development set. The revised rule was chosen after seeing the loss in diagram 19.

### Timed games

Each opening series reversed colors on the initial position and five short opening lines. Both players requested the same time per move. Stockfish 19 used one thread, skill 20, strength limiting disabled, no pondering and its default network. The reference was used for offline tests only.

| Series | ms per move | Wins | Draws | Losses |
| --- | ---: | ---: | ---: | ---: |
| [First trial vs prior](prior.pgn) | 50 | 4 | 5 | 3 |
| [Revised vs prior](guarded/prior.pgn) | 50 | 3 | 3 | 6 |
| [First trial vs Stockfish 19](reference.pgn) | 150 | 0 | 0 | 12 |
| [Revised vs Stockfish 19](guarded/reference.pgn) | 150 | 0 | 0 | 12 |
| [First trial in archived endings vs Stockfish 19](endgames.pgn) | 50 | 14 | 3 | 23 |
| [Revised in archived endings vs Stockfish 19](guarded/endgames.pgn) | 50 | 13 | 2 | 25 |

All 13 timed wins for the revised build came from diagrams where the reference saw a forced mate or an advantage of at least 6.28 pawns for Crownforge at the start. None came from an opening. The [initial evaluations](../rook_endings/restricted/starts.json) used 500,000 requested nodes per diagram.

The timed results varied on the shared host. The [six alternating throughput runs](guarded/bench.json) had medians of 345,948 and 348,334 nodes per second for prior and revised respectively, including UCI overhead. Run-to-run variation dwarfed the difference. The [first summary](summary.json) and [revised summary](guarded/summary.json) include engine identities and replay counts.

## Verification

* The default build passed all 89 tests across all native targets, including Philidor's Legacy, the forced queen sacrifice and mate in three. The all-features library suite passed 73 tests. The suites overlap.
* **Two of the three rook integration tests fail with all optional research switches enabled.** That configuration chooses Rh6 instead of Rxg4 at 10,000 nodes and e5 instead of Rd7 after 52.Kc2 Kg7 at 20,000. Reproduce with `cargo test --locked --all-features --test rook_endings`. The default build passes all three tests.
* Formatting, native Clippy for default and all features, and WebAssembly Clippy passed with warnings denied.
* Perft divide matched Stockfish 19 on all [176 root moves across ten positions](../bitboards/divide.json), totaling 316,641,530 leaf nodes. Start at depth six produced 119,060,324 and Kiwipete at depth five produced 193,690,690.
* The newly compiled SIMD WebAssembly module in Node matched native Rust on all 1,279 searches at 10,000 nodes. The site's chess.js replay checked every PGN against the UCI logs and compared the WebAssembly legal move count at each position.

## Reproduce

Use the [bitboard test environment](../bitboards/README.md#reproduce) from engine-core. PRIOR, FIRST, NEW and SF point to the three native builds above and the pinned Stockfish 19 executable. WASM points to the revised SIMD web module produced with wasm-bindgen 0.2.100. Use a fresh folder for new games.

~~~sh
T=experiments/conversion
G="$T/guarded"
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo clippy --locked --all-targets --all-features -- -D warnings
RUSTFLAGS="-C target-feature=+simd128" cargo clippy --locked --lib --target wasm32-unknown-unknown -- -D warnings
cargo test --locked --all-targets
cargo test --locked --all-features --lib
cargo build --locked --release --bin uci --example divide
python3 -B experiments/bitboards/divide.py target/release/examples/divide "$SF"
node scripts/browser_parity.mjs "$NEW" "$WASM" 10000
python3 -B "$T/compare.py" "$PRIOR" "$NEW" 10000
python3 -B "$T/compare.py" "$PRIOR" "$NEW" 20000
python3 -B "$T/history.py" "$PRIOR" "$FIRST" "$NEW"
node "$T/history.mjs" "$WASM"
python3 -B "$T/bench.py" "$PRIOR" "$NEW"
python3 -B "$T/swing.py" "$SF"
python3 -B "$T/swing.py" "$SF" --follow
python3 -B "$T/divergence.py" "$SF"
python3 -B "$T/divergence.py" "$SF" --directory "$G"
~~~

Audit saved games and regenerate the revised summary with the following commands.

~~~sh
OUT=$(mktemp -d)
python3 -B experiments/bitboards/match.py "$G/prior.jsonl"
python3 -B experiments/bitboards/match.py "$G/reference.jsonl"
python3 -B experiments/rook_endings/playouts.py "$G/endgames.jsonl"
python3 -B "$T/matched.py" "$G/matched.jsonl" > "$OUT/paired.json"
node experiments/bitboards/replay.mjs "$WASM" "$G" > "$OUT/openings.json"
node experiments/rook_endings/replay.mjs "$WASM" "$G" > "$OUT/endings.json"
node "$T/replay.mjs" "$WASM" "$G" > "$OUT/fixed.json"
python3 -B "$T/summary.py" "$G" "$OUT/openings.json" "$OUT/endings.json" "$OUT/fixed.json" "$OUT/paired.json" > "$OUT/report.json"
cmp "$G/summary.json" "$OUT/report.json"
~~~

Play new games in the fresh output folder with these commands.

~~~sh
python3 -B "$T/decisions.py" "$PRIOR" "$NEW" "$SF" "$OUT/decisions"
python3 -B "$T/matched.py" "$OUT/matched.jsonl" --play "$PRIOR" "$NEW" "$SF" --jobs 3
python3 -B experiments/bitboards/match.py "$OUT/prior.jsonl" --play "$NEW" "$PRIOR"
python3 -B experiments/bitboards/match.py "$OUT/reference.jsonl" --reference --play "$NEW" "$SF"
python3 -B experiments/rook_endings/playouts.py "$OUT/endgames.jsonl" --play "$NEW" "$SF"
~~~
