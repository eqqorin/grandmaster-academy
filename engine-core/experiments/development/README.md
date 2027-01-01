# Crownforge opening development trial

**Keep the current default evaluation.** The trial played better moves in four positions from previous losses. Its larger match against the preceding build went poorly. The experimental term is available with `--features opening-development`. The default UCI and WebAssembly builds compile it out.

## Games

Each internal opening was played twice with colors swapped. The [first match](internal.pgn) used openings 80–95 of the [development suite](../forks/development.pgn). The [follow-up](extended.pgn) used openings 96–127 with the same binaries. The openings and node budgets both changed, so the difference between the blocks cannot be attributed to depth alone.

| Opponent | Start | Requested budget per move | Wins | Draws | Losses | Score |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [Previous Crownforge](internal.json) | After 8 moves | 10,000 nodes | 12 | 11 | 9 | 54.69% |
| [Previous Crownforge](extended.json) | After 8 moves | 20,000 nodes | 15 | 22 | 27 | 40.63% |
| [Stockfish 19](normal.pgn) | Move one, once per color | 150 ms | 0 | 0 | 2 | 0% |
| [Stockfish 19](endings.pgn) | Two previously won positions | 20,000 nodes | 2 | 0 | 0 | 100% |

The trial won five opening pairs, tied seven and lost four in the first match. In the follow-up it won five, tied 14 and lost 13. These small screens do not establish an Elo difference. Stockfish ran with one thread, skill level 20, strength limiting disabled and pondering off. Actual elapsed times varied and are in the [timed records](normal.json). Different engines count nodes differently. The endgame checks began after 90 and 94 replayed plies. Both reproduced the earlier continuations from 46.Na6 and 48.Bd4 exactly.

## What changed

The [experimental evaluation](../../src/search/development.rs) counts bishops and knights still on their home rank. It charges 32 centipawns each and another 16 when the king occupies the d- or e-file on that rank. A side stops paying these costs once the opposing queen is gone. Each score is the opponent's cost minus the mover's cost.

The classical evaluator checks the starting position once per search. It requires some castling rights, at least 24 pieces including pawns, a queen and two rooks per side, and at least one home-rank bishop or knight. No move or opening sequence is hard-coded. A piece that returns home also incurs the penalty. This coarse measure can overvalue development during a tactical sequence.

## Four decisions used for development

The [plan](PLAN.md) starts with [two previous losses](../queen_forks/normal.pgn). A [300,000-node review](diagnosis.json) screened 32 decisions. Four met the selection rule. The previous binary reproduced the played moves at the original recorded node budgets. Each row below starts from that game's actual position, including earlier mistakes. They are separate comparisons, so the gains cannot be summed within a game.

| Turn | Nodes | Previous choice | Trial choice | Change in reference estimate |
| --- | ---: | --- | --- | ---: |
| White 9 | 120,000 | Be3 (−90) | Bf4 (−37) | +53 cp |
| White 12 | 61,312 | Bxh6+ (−334) | Bxc5+ (−78) | +256 cp |
| Black 4 | 137,472 | Qe4+ (−201) | Bg4 (−25) | +176 cp |
| Black 5 | 104,128 | Qg6 (−433) | Bf5 (−193) | +240 cp |

Scores are [one-million-node Stockfish estimates](original.json) from the mover's perspective, forcing each candidate separately. Three of four matched the initial reference choices. In the [deeper unrestricted search](deeper.json), Stockfish preferred 4...e5 at −23 to the trial's 4...Bg4 at −25. At move nine the forced estimate for Nd5 was −1. The new [regression test](../../tests/development.rs) initially required Nd5. After checking Bf4 separately, the test accepts either move. The [checker](verify.mjs) still reports Bf4 as a miss against the original target. No pre-existing tactical assertion changed.

## Sensitivity to the search budget

- In [40 separate opening positions](openings.json), 19 choices changed at 20,000 Crownforge nodes. At 300,000 reference nodes nine improved and ten worsened, with a net +7 cp across all 40. The [million-node recheck](recheck.json) found eight better, ten worse and one equal among the changes, for a net +49 cp. This is a mean of just +1.23 cp across the set.
- On opening 29, 8...Nc6 improved the estimate by 108 cp over 8...Qe4+. On opening 30, 9.c3 lost 71 cp against 9.Bf7+. The trial chose c3 at depth five, then Bf7+ at depth six, which finished at 24,598 nodes.
- At 20,000 nodes both builds chose 12.Bxh6+. At 100,000 the parent found 12.Bxc5+ and the trial chose 12.Bxd5 (−313 cp). The [depth trace](trace.json) shows the trial choosing Bxc5+ at depth six, Bxd5 at depth seven and Bxc5+ again at depth eight. Depth eight took 104,394 nodes. Increasing a budget does not guarantee a better move.

## Verification

- First-move puzzle hits stayed at [1,155 of 1,279](10000.json) and [1,168 of 1,279](20000.json). No puzzle was gained or lost. At both budgets all 1,232 positions outside the root condition matched on move, score, number of nodes, depth and principal variation.
- All [ten perft divides](../bitboards/divide.json) matched Stockfish at every root move, including 119,060,324 nodes from the starting position at depth six and 193,690,690 from Kiwipete at depth five.
- The [allocation test](../../src/search/alloc_tests.rs) exercises both an interrupted iteration and a completed one, checking board restoration, the search path and extension count.
- The JavaScript checker replayed 100 games and verified 23 deeper comparisons. WebAssembly reproduced 44 original-budget searches, 16 retries and 20 individual depth results.
- The default [native search](default-parity.json) was compared with [the previous engine](https://github.com/eqqorin/grandmaster-academy/commit/aa634537e7e038af749774e07719a8c00f3af7aa). The [opt-in search](trial-parity.json) was compared with [the build used for the games](https://github.com/eqqorin/grandmaster-academy/commit/885e34593338c29fda0831d8a55af117da416371). Both WebAssembly configurations also matched their corresponding original binaries on 1,279 puzzles at 10,000 nodes. Binary hashes change across builds.
- Formatting and Clippy passed with warnings denied, including the default build, the trial and all offline switches together. The SIMD WebAssembly library passed Clippy with and without the new term. All 119 default tests and all 126 tests with only opening-development enabled passed.
- The combined offline configuration passed 132 tests and failed nine. These comprise the five existing failures in the back-rank, blockade, outside-passer and rook-endgame tests, plus the four new opening cases. With all features, the starter network's hybrid evaluator returns before the classical adjustment and other experimental search settings also change. The nine failures remain visible in this configuration.

## Reproduction

Run in a disposable checkout from the `engine-core` directory. Use Rust with the wasm32-unknown-unknown target, wasm-bindgen 0.2.100, Python with python-chess and a current Node installation. The first block checks the committed reports with the opt-in WebAssembly build.

~~~sh
T=experiments/development
work=$(mktemp -d)
WASM="$work/wasm"
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo clippy --locked --all-targets --features opening-development -- -D warnings
cargo clippy --locked --all-targets --all-features -- -D warnings
cargo test --locked --all-targets
cargo test --locked --all-targets --features opening-development
cargo build --locked --release --bin uci
cp target/release/uci "$work/default"
cargo build --locked --release --bin uci --example divide --features opening-development
cp target/release/uci "$work/trial"
RUSTFLAGS="-C target-feature=+simd128" cargo build --locked --release --lib --features opening-development --target wasm32-unknown-unknown
wasm-bindgen --target web --out-dir "$WASM" target/wasm32-unknown-unknown/release/gma_engine.wasm
echo '{"type":"module"}' > "$work/package.json"
cp ../src/engine/sharedTable.js "$work/sharedTable.js"
node "$T/verify.mjs" "$WASM"
node scripts/browser_parity.mjs "$work/trial" "$WASM" 10000
~~~

The following block regenerates tracked reports. Use the two original UCI binaries for PRIOR and NEW, and the pinned Stockfish 19 binary for SF. The [original comparison](original.json) stores the three SHA-256 values in that order. A newly compiled binary may have a different digest. To protect the original provenance, the verifier requires the same prior engine as the archived games. Time-based game results and measured latencies can change between runs.

~~~sh
python3 -B experiments/bitboards/divide.py target/release/examples/divide "$SF"
python3 -B "$T/review.py" "$SF" 300000 > "$T/diagnosis.json"
python3 -B "$T/deeper.py" "$SF" > "$T/deeper.json"
for group in original openings 10000 20000; do
  python3 -B "$T/screen.py" "$group" "$PRIOR" "$NEW" "$SF" > "$T/$group.json"
done
python3 -B "$T/trace.py" "$PRIOR" "$NEW" > "$T/trace.json"
python3 -B "$T/recheck.py" "$SF" > "$T/recheck.json"
python3 -B "$T/screen.py" 10000 "$PRIOR" "$work/default" > "$T/default-parity.json"
python3 -B "$T/screen.py" 10000 "$NEW" "$work/trial" > "$T/trial-parity.json"
book=experiments/forks/development.pgn
for block in internal extended; do
  if [ "$block" = internal ]; then
    pairs=16 offset=80 nodes=10000 jobs=2
  else
    pairs=32 offset=96 nodes=20000 jobs=4
  fi
  log="$work/$block.jsonl"
  python3 -B scripts/gauntlet.py "$NEW" "$PRIOR" --pairs "$pairs" --offset "$offset" --nodes "$nodes" --jobs "$jobs" --book "$book" --out "$log"
  python3 -B scripts/match_report.py "$log" --book "$book" > "$T/$block.json"
  python3 -B scripts/archive_match.py "$log" "$work/$block.pgn" --book "$book"
  cp "$work/$block.pgn" "$T/$block.pgn"
done
for group in normal endings; do
  python3 -B "$T/games.py" "$NEW" "$SF" "$group"
done
node "$T/verify.mjs" "$WASM"
~~~

Run the combined offline experiments separately with `cargo test --locked --all-targets --all-features --no-fail-fast`.
