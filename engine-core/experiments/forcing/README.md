# Crownforge under check

## What happened on move 37?

In [the fourth recorded replay](../discoveries/confirmation.pgn), the previous optional search spent an extra ply on quiet bishop discoveries. At 20,000 nodes it finished depth three and played 37...Bg3+. The default reached depth four and chose 37...Nf4+. The [new search](../../src/search/discovery.rs) restores that depth and knight sacrifice while retaining 22.Qg5 in a separate game.

The [Stockfish 19 review](trace.json) followed Black's actual decisions for eleven turns. Each alternative received 500,000 nodes from the same history. The numbers below are estimates in pawns from Black's point of view. Both first moves still favored Black.

| Turn | Move played | Evaluation | Reference choice | Evaluation |
| --- | --- | ---: | --- | ---: |
| 37 | Bg3+ | +2.66 | Nf4+ | +6.12 |
| 39 | Rxb5 | +0.22 | Nf2+ | +3.59 |
| 40 | Qd5 | −2.71 | Qg4 | +0.18 |

The extra ply now applies only if all legal checks start on the same square. This limits how much of the search budget goes to one group of discoveries while other pieces can also check. We compute the source and a 64-bit destination mask once per root. Single-line and MultiPV search use the same mask. Promotions, castling, en passant, pinned pieces and checking captures count when deciding whether a competing check exists. Only quiet bishop and knight discoveries can receive the extension.

## Playing results

Each continuation started from the full recorded history. The players received 20,000 nodes per move from that point. Stockfish 19 used one thread, maximum skill, no strength limiting and no pondering. A node represents different work in each engine. The [PGNs](repeat.pgn) mark the last replayed move, and [the report](repeat.json) records counters and timings. Index numbers start at zero.

| Build | Wins | Draws | Losses | Points from 21 starts |
| --- | ---: | ---: | ---: | ---: |
| Default | 7 | 7 | 7 | 10½ |
| Earlier quiet discoveries | 5 | 8 | 8 | 9 |
| Revised quiet discoveries | 6 | 7 | 8 | 9½ |

The original 42 control games reproduced move for move. The revised search changed two results against the earlier experiment. It won index 103 after 37...Nf4+ and lost index 81 after 41...Rg5, where the earlier search drew with Be5+. It kept the win at index 101 after 22.Qg5. **Quiet discoveries remain disabled by default.** These 21 positions were selected because the earlier experiment changed the move. They informed development and cannot establish a rating gain.

We separately selected [44 more positions](positions.json) from archived games with a quiet minor-piece discovery and at least two checking pieces. These positions exclude all 128 previously tested position keys. They specifically exercise the new restriction. The first move changed on nine. Both builds won eight and lost one in the [18 follow-up games](fresh.pgn). Many of the starts already had forced mates. The [search report](checks.json) includes complete variations and 500,000-node evaluations of each changed choice. Mate scores in the reports use a reference value of 5,000.

## Games from the starting position

Stockfish 19 checkmated both Crownforge builds with both colors in the [four new games](normal.pgn). Each side was asked for 150 ms per move. The [measured times](normal.json) include process communication and scheduling delays on a shared machine. The games used no forced prefix. None of the continuation wins counts as a win from move one.

The [opening analysis](losses.json) uses the [existing review procedure](../opening_decisions/diagnose.py). It screens the first 60 half-moves at 20,000 nodes, rechecks flagged choices at 300,000 nodes and stops on an early substantial loss or a large pre-existing deficit. This identifies examples for follow-up, with no claim to identify every error.

The two games with Black flagged opening decisions before move five. Stockfish estimated that 4...Nb4 cost 0.86 pawns compared with 4...e6 in the default game. In the other game, it estimated a 0.93-pawn cost for 3...Nf6 compared with 3...dxe4. These came from different openings. The evidence is too limited to attribute either loss to the discovery rule.

## Checking the search

The [puzzle comparisons](10000.json) gave both searches 1,155 hits from 1,279 positions at 10,000 nodes and [1,168 hits](20000.json) at 20,000. All 1,263 positions without a quiet minor-piece discovery matched on move, score, depth, nodes and principal variation at both budgets.

In the [allocation tests](../../src/search/alloc_tests.rs), the original double-check example had 19 non-king candidates. The [evasion filter](../../src/search.rs) eliminates all 19 before applying any move. It compacts the sorted list in place so that equal-priority moves keep their previous order. King moves, captures of the checker, interpositions and en passant candidates still undergo the full king-safety test. The same filter runs in full search and quiescence.

[Search equivalence](equivalence.json) covers both default and guarded builds before and after filtering. Each build reproduced 172 full histories at 20,000 nodes and all 1,279 puzzle signatures at 10,000. The [ten perft divides](../bitboards/divide.json) matched Stockfish on every root move, including 119,060,324 nodes from the start at depth six and 193,690,690 for Kiwipete at depth five. Perft checks legal move generation. The search comparisons and targeted unit tests check the search-only filter.

## Timing

The [benchmark](bench.py) visits the starting position, Kiwipete, five test openings and six replay positions, with 30,000 nodes each. It compares every search signature, alternates binary order, drops a warm-up pair and waits for process exit before reading CPU usage. Each measured pass includes UCI startup. The original asynchronous harness had sometimes recorded zero CPU time, so we discarded those runs.

In the [first ten pairs](timing.json) the filtered build had a 22.6% median paired increase in nodes per CPU second. In the [next ten](recheck.json) that was 2.54%. It was faster in 11 of 20 pairs. Individual changes ranged from about −61% to +116%. The shared host was too variable to establish a reliable speed gain. The confirmed improvement is the reduced number of impossible replies sent to make/unmake.

## Validation and limits

- Formatting and Clippy passed with warnings denied for the default, quiet-discoveries and all-feature native configurations. The default and quiet-discoveries SIMD WebAssembly libraries also passed Clippy.
- The [test results](tests.json) include 124 passing tests for the default configuration, 129 for quiet-discoveries and 10 for the development and discovery suites run together with both options enabled.
- With every offline experiment enabled together, 139 tests passed and 12 failed. Eleven also failed on the previous commit before this work. The additional test expects 22.Qg5 and this configuration chooses 22.Nd5+. The assertions remain in force. Reproduce with `cargo test --locked --all-targets --all-features --no-fail-fast`.
- Native and SIMD WebAssembly agreed on all 1,279 puzzles at 10,000 nodes for both final builds. The [independent verifier](verify.mjs) also confirmed 344 searches with full histories and replayed 85 games with 5,871 half-moves played by the engines after removing the prefixes.

## Reproducing the comparisons

Use disposable checkouts of the commits below. Each command runs in the corresponding `engine-core` directory. Build the native binary with `cargo build --locked --release --bin uci`, appending `--features quiet-discoveries` for guarded and earlier experimental builds. Copy the resulting `target/release/uci` to a separate path for each environment variable. Leave all other options off.

| Variable | Source | Feature |
| --- | --- | --- |
| `P` | [Previous default](https://github.com/eqqorin/grandmaster-academy/commit/f0ea0a4574ef00278e5498594785a7674affb0e1) | Off |
| `Q` | [Earlier experiment](https://github.com/eqqorin/grandmaster-academy/commit/f0ea0a4574ef00278e5498594785a7674affb0e1) | On |
| `C` | [Single-source restriction](https://github.com/eqqorin/grandmaster-academy/commit/d9b7c5bc29a29236b06d00bc59bcade1f1b3345d) | On |
| `D` | [Filtered default](https://github.com/eqqorin/grandmaster-academy/commit/ba4b8501fa89bca71b2ed63cac7c181332d1da63) | Off |
| `E` | [Filtered experiment](https://github.com/eqqorin/grandmaster-academy/commit/ba4b8501fa89bca71b2ed63cac7c181332d1da63) | On |
| `F` | [En passant correction](https://github.com/eqqorin/grandmaster-academy/commit/35e2314905a5e1372811f57340a7423e297e952e) | On |

The [en passant test](../../src/search/alloc_tests.rs) starts with a pinned bishop on e6. White can remove the pawn on d5 by playing exd6 en passant. The bishop then checks the king on b3 even though the pawn on e5 started off that diagonal. The earlier filter incorrectly extended six knight moves. The correction checks the en passant destination explicitly. [Final verification](final.json) covers the historical roots and the puzzle with legal en passant.

For the committed results, run the following with Node, Rust, the WebAssembly target and wasm-bindgen 0.2.100. The verification script uses the included chess library to replay histories, compare complete search results, verify game endings and check both previous controls.

~~~sh
T=experiments/forcing
work=$(mktemp -d)
cargo fmt --check
for flags in "" "--features quiet-discoveries" "--all-features"
do
  cargo clippy --locked --all-targets $flags -- -D warnings
done
cargo test --locked --all-targets
cargo test --locked --all-targets --features quiet-discoveries
cargo test --locked --features opening-development,quiet-discoveries --test development --test discoveries
cp ../src/engine/sharedTable.js "$work/"
echo '{"type":"module"}' > "$work/package.json"
for build in default guarded
do
  flags=""
  if [ "$build" = guarded ]; then flags="--features quiet-discoveries"; fi
  RUSTFLAGS="-C target-feature=+simd128" cargo build --locked --lib --release --target wasm32-unknown-unknown $flags
  wasm-bindgen --target web --out-dir "$work/$build" target/wasm32-unknown-unknown/release/gma_engine.wasm
done
node "$T/verify.mjs" "$work/default" "$work/guarded"
node scripts/browser_parity.mjs "$D" "$work/default" 10000
node scripts/browser_parity.mjs "$F" "$work/guarded" 10000
~~~

To regenerate the measurements, set `SF` to the Stockfish 19 binary with the SHA-256 recorded in [the trace](trace.json) and install python-chess. These commands replace the recorded outputs in the disposable copy. Keep the original PGN corpus when regenerating the sample. Timed games can vary across machines and runs.

~~~sh
python3 -B "$T/positions.py"
python3 -B "$T/trace.py" "$SF" > "$T/trace.json"
python3 -B "$T/check.py" "$P" "$Q" "$C" "$SF"
python3 -B "$T/play.py" repeat "$P" "$Q" "$C" "$SF"
python3 -B "$T/play.py" fresh "$P" "$Q" "$C" "$SF"
python3 -B "$T/play.py" normal "$D" "$F" "$SF"
python3 -B "$T/losses.py" "$SF" > "$T/losses.json"
for budget in 10000 20000
do
  python3 -B experiments/discoveries/sample.py "$budget" "$P" "$C" > "$T/$budget.json"
done
python3 -B "$T/equivalence.py" "$P" "$C" "$D" "$E" 10000 > "$T/equivalence.json"
python3 -B "$T/final.py" "$E" "$F" > "$T/final.json"
# Both timing runs used the same available logical CPU on Linux.
taskset -c 3 python3 -B "$T/bench.py" "$P" "$D" 10 30000 > "$T/timing.json"
taskset -c 3 python3 -B "$T/bench.py" "$P" "$D" 10 30000 > "$T/recheck.json"
cargo build --locked --release --example divide
python3 -B experiments/bitboards/divide.py target/release/examples/divide "$SF" | diff - experiments/bitboards/divide.json
~~~
