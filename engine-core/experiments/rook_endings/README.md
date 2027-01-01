# Crownforge rook ending trial

**Keep the narrower change on the research branch.** The default build improved the puzzle score at both node budgets. The short match against the previous engine scored 5½/12. Neither trial won a game from the opening against Stockfish 19. The 17 wins from favorable endgame diagrams are a separate result.

[Original plan](PLAN.md) · [Follow-up](FOLLOWUP.md) · [Measurements and hashes](results.json)

## Search change

The [first trial](https://github.com/eqqorin/grandmaster-academy/commit/e32c3024a22bcc855d564c656e19af7f16ad34af) applied the new rules whenever the search reached an ending with no knights, bishops or queens. That improved the rook puzzles, but at 10,000 nodes eight additional misses elsewhere canceled the gain.

The [restricted version](https://github.com/eqqorin/grandmaster-academy/commit/870fe226648fab77f62cbf88506d437a92e38b3e) activates the rules only when the root contains a rook and neither side has a knight, bishop or queen. It keeps the material check inside the search because pawns can promote. The next real move starts a fresh search.

* Search quiet rook checks and attacks on opposing rooks early. Keep the history score within the priority group. A hint never overrides legality or assigns a position score.
* After a capture leaves only kings and at least one pawn, search up to two extra plies to see the next move and reply. Further pawn captures can use the same remaining allowance. The existing limit of eight extra plies includes check extensions.
* Restore the extension counter and board on interruption. The new ordering and interruption tests count memory allocations on the current thread.

## Fixed-node comparisons

| Node limit | Subset | Prior | First trial | Restricted |
| ---: | --- | ---: | ---: | ---: |
| 10,000 | Rook endings, 199 | 164 | 172 | 172 |
| 10,000 | Other positions, 1,080 | 983 | 975 | 983 |
| 10,000 | All 1,279 | 1,147 | 1,147 | **1,155** |
| 20,000 | Rook endings, 199 | 167 | 176 | 176 |
| 20,000 | Other positions, 1,080 | 992 | 985 | 992 |
| 20,000 | All 1,279 | 1,159 | 1,161 | **1,168** |

A hit matches the stored first move. The 199 positions are development data. The four regression diagrams are included in that set. We tried combinations of move ordering, pawn bonuses, reductions and exchange extensions on the diagrams, then screened several versions on the larger subset. These results do not establish a rating gain.

[Before](baseline.json) and [after](rook-puzzles.json) include the missed puzzle IDs and the four lines. At 10,000 nodes there were 11 gains and three losses. At 20,000 there were 12 gains and three losses. The default candidate found Rxg4, Rh5, Re2+ and Rc7 at both limits. On each of the other 1,080 positions the prior and restricted engines agreed on the first move, score, depth, nodes and full line at both limits. The same comparison against the first trial matched on all 199 rook endings.

## Paired games

| Version | Opponent | ms per move per side | Wins | Draws | Losses |
| --- | --- | ---: | ---: | ---: | ---: |
| First trial | [Prior](prior.pgn) | 50 | 3 | 3 | 6 |
| First trial | [Stockfish 19](reference.pgn) | 150 | 0 | 0 | 12 |
| Restricted | [Prior](restricted/prior.pgn) | 50 | 3 | 5 | 4 |
| Restricted | [Stockfish 19](restricted/reference.pgn) | 150 | 0 | 0 | 12 |

Each series reversed colors on the ordinary initial position and five six-move lines. The prior build is [baaf2c2](https://github.com/eqqorin/grandmaster-academy/commit/baaf2c25200391c3c4a0ba21490f91eaa18a010c). Stockfish used one thread, skill 20, strength limiting disabled, no pondering and its default NNUE. The shared host had variable load. Times are equal requests, with individual measurements in the JSONL logs. No game was awarded on a clock overrun.

## Conversion exercises

In [40 endgame games](restricted/endgames.pgn), each engine played each color once at 50 ms per move from 20 archived positions. All starts were unbalanced. Stockfish's [500,000-node estimates](restricted/starts.json) favored one side by at least 2.41 pawns or reported mate. No earlier game history or suggested moves were supplied.

Crownforge scored **17 wins, two draws and one loss with the favored side**, then lost all 20 games with the inferior side. All [17 wins](restricted/conversions.json) began with at least a 5.27-pawn advantage or a reported forced mate. We replayed the PGNs separately with python-chess and the site's chess.js. All 1,900 WebAssembly legal counts across the exercises matched chess.js.

[First-move analysis](archive.json) matched Stockfish on 12 of 20 for both builds. The three differing choices received [deeper analysis](deepen.json) at 1.5 million requested nodes per alternative. In diagram 10 the candidate played Ra3 instead of d6 and eventually drew by repetition.

[Diagram 12](restricted/lapses.json) exposed a missed drawing resource. After 33...Rc6 the recorded 34.Rxc6 lost the pawn race. Stockfish estimated 34.Rd7+ at 0 cp in a 500,000-node recheck. In fresh searches from the diagram below the candidate chose Rd7+ at 50,000 nodes and the prior build still chose Rxc6. Both chose Rd7+ at 100,000. These are sampled budgets, not minimum thresholds.

```text
8/1pR5/2r5/3k2Pp/7P/P1p1P1K1/5P2/8 w - - 3 34
```

## Checks and limitations

The restricted version passed 83 default native tests and 69 library tests with every feature enabled. These suites overlap. Formatting and native and WebAssembly Clippy passed with warnings denied. Perft divide matched Stockfish on [176 root moves across ten positions](../bitboards/divide.json). The SIMD WebAssembly module running in Node matched native on all 1,279 positions at 10,000 nodes. The website bundle is unchanged.

**The strict four-position integration test fails with all experimental features enabled.** At 10,000 nodes that configuration returned Rh6 instead of Rxg4 and Rc8+ instead of Rh5. The [feature comparison](features.json) also found misses with individual adaptive pruning, reply ordering, hybrid evaluation, pressure evaluation and positional trial builds. The default configuration passed all eight choices. The expected moves remain fixed for every configuration.

## Reproduce

Use the [bitboard environment](../bitboards/README.md#reproduce) with Rust 1.101.0. Run from engine-core. PRIOR, TRIAL, NEW and SF are the respective native executables. WASM points to the freshly built candidate's web module directory. The JSONL audit commands require no engines.

```sh
T=experiments/rook_endings
R=$T/restricted
cargo test --locked --all-targets
cargo test --locked --all-features --lib
cargo clippy --locked --all-targets --all-features -- -D warnings
python3 "$T/screen.py" "$NEW"
python3 "$T/verify.py" "$PRIOR" "$TRIAL" "$NEW" 10000
python3 "$T/verify.py" "$PRIOR" "$TRIAL" "$NEW" 20000
node scripts/browser_parity.mjs "$NEW" "$WASM" 10000
python3 "$T/archive.py" "$SF" "$PRIOR" "$NEW"
python3 "$T/deepen.py" "$T/archive.json" "$SF"
python3 "$T/starts.py" "$SF"
python3 "$T/lapses.py" "$SF"
python3 "$T/features.py"
for folder in "$T" "$R"; do
  python3 experiments/bitboards/match.py "$folder/prior.jsonl"
  python3 experiments/bitboards/match.py "$folder/reference.jsonl"
done
python3 "$T/playouts.py" "$R/endgames.jsonl"
node experiments/bitboards/replay.mjs "$WASM" "$R"
node "$T/replay.mjs" "$WASM"
```

To reproduce the combined experimental failure, run `cargo test --locked --all-features --test rook_endings`. To play a new exercise series, use `python3 "$T/playouts.py" fresh.jsonl --play "$NEW" "$SF"`. The runner refuses to overwrite an existing log.
