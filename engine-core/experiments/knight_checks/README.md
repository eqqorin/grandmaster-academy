# Knight discoveries and the first legal reply

The default search now stops generating moves as soon as it has one legal reply when that is all it needs. The optional `opening-balance` build also recovers 14.Ng3+ in puzzle 02nDq. Both builds scored **1,155/1,279** expected first moves at 10,000 nodes. Stockfish 19 won [all four games from the initial position](repeat.pgn). There is no demonstrated Elo gain.

## First legal reply

[Move generation](../../src/movegen.rs) uses one traversal. A predicate can accept a candidate immediately or keep enumerating. The first-reply probe checks legality on a local copy and leaves the caller's board unchanged. Normal and tactical move lists still visit their full sets. The previous probe stopped testing legality after the first success but continued generating candidates. A fixed-buffer [test](../../src/search/alloc_tests.rs) compares first replies against the complete legal stream through depth two from seven positions. It also checks that the traversal does not allocate.

- [Counting the work](count.json) over 13 roots at 60,000 nodes each found 101,803 calls. They emitted 117,594 candidates instead of 2,593,374, a **95.5% reduction inside this probe**. The [counter](count.py) builds a temporary instrumented copy and checks every result against the unmodified binary.
- [Eleven alternating timing pairs](speed.json) gave a median paired CPU throughput change of +22.42%. Timings varied widely and several pairs went the other way. The candidate counts are the more reliable measure here. A stable whole-engine speedup remains unproven.
- [Perft Divide](divide.json) agreed with Stockfish on all 176 root moves across ten positions totaling 316,641,530 leaves. Starting position depth six gave 119,060,324 and Kiwipete depth five gave 193,690,690.

## The missed knight move

In [02nDq](combined.json) both 14.Nf4+ and 14.Ng3+ uncover the rook on e1. Only 14.Ng3+ also attacks the knight on f5. The puzzle continues 14...Ne7 15.Nf5 O-O 16.Nxd6. A [prior one-million-node comparison](../tempo/recheck.json) scored the two first moves +0.05 and +6.96 pawns for White respectively.

The old opening evaluator chose Ng3+ at depth four, switched to Nf4+ at depth five (9,519 nodes) and returned to Ng3+ at depth six (16,458 nodes). The new search keeps Ng3+ at depth five (9,937 nodes). At that budget its line still uses 15.Bb4. The puzzle score measures the first move only.

[Early trials](pilot.json) tried different priorities, depths and extensions. A plus sign denotes a correct first move and the number is the completed depth. Extending from the first iteration lost the answer at several small budgets. The final rule considers only a quiet knight move at the root, from effective depth four, that uncovers a sliding check and attacks a knight, bishop, rook or queen. It adds one ply, counting toward the extension limit. Single-PV and Multi-PV share the rule. The separate `quiet-discoveries` experiment cannot add a second discovery bonus to that move.

### Why this stays optional

The [broad experimental build](https://github.com/eqqorin/grandmaster-academy/commit/6ac10120c1059a216f796f3d82dd99606ffcf784) tried the extension at every root. The [default](puzzles.json) already got all nine qualifying puzzle moves. The [opening build](combined_puzzles.json) went from eight to nine. Both left all 1,270 other search results unchanged. The [target study](target.json) and [opening study](combined.json) cover 13 budgets between 1,000 and 500,000 nodes, plus seven fixed depths.

The [selection script](roots.py) used 44 distinct positions from archived games, 28 with White to move and 16 with Black. It excluded puzzle roots and the prior discovery samples. [Five first moves changed](independent.json) at 10,000 nodes. Scores below are the change for the side to move when Stockfish 19 searched each forced alternative separately.

| History index | Previous | Broad trial | 300k nodes | 1M nodes |
| ---: | --- | --- | ---: | ---: |
| 9 | Nc2+ | Nxd5+ | −36 cp | +8 cp |
| 11 | Nc3+ | Nf4+ | −4 cp | −2 cp |
| 28 | d8=Q | Nd4+ | 0 cp | 0 cp |
| 31 | Qxc5 | Nd7+ | −25 cp | −51 cp |
| 36 | Nd5+ | Nxh7+ | +4 cp | −18 cp |

Each version won three, drew one and lost one from these five [archived positions](continuations.pgn). All five outcomes stayed the same. Starting advantages matter here. These games began after replaying the recorded moves. Both engines were sent 10,000 nodes per move. The [search logs](continuations.json) show Crownforge stayed within that limit and Stockfish reported up to 10,027.

The retained rule requires the existing opening evaluator to be active at the root, with castling rights remaining, at least 26 pieces, both queens and two rooks per side. [Final comparisons](final.json) show the following.

| Build | Expected first moves before | After | Changed search results |
| --- | ---: | ---: | ---: |
| Default | 1,155 | 1,155 | 0 |
| Opening trial | 1,154 | 1,155 | 2 |

Four puzzles matched both conditions. The trial gained 02nDq with no first-move regressions. All 1,275 other positions kept identical moves, scores, nodes, depths and principal variations. Both builds chose Ng3+ at all 13 budgets. In the 44 archived positions, the opening trial applied to three and changed only the first move at index 9. The default matched its earlier search in all 44.

## Four games from move one

Both builds played White and Black once at 150 ms requested per move. The [match record](repeat.json) identifies the external Stockfish 19 binary, one thread, skill 20, strength limiting disabled and pondering off. No opening moves were supplied. All four games ended in checkmate, two losses per build. There were no zero-depth Crownforge replies. This was a movetime request, with no clock forfeits. Measured calls sometimes took longer, up to 263 ms for Crownforge and 246 ms for Stockfish.

The [loss review](review.json) used the existing [screen](../opening_decisions/diagnose.py) on the first 60 plies, then rechecked each flagged pair at one million nodes per move. The table shows the largest confirmed difference found in each game. Each alternative was still worse for Crownforge according to Stockfish. These are estimates, and the screen can miss errors.

| Game | Played | Alternative | Stockfish difference | Game nodes | Crownforge at 1M |
| --- | --- | --- | ---: | ---: | --- |
| 1, default White | 20.a4 | Rh2 | 115 cp | 155,072 | Rf1 |
| 2, trial Black | 11...g5 | Rc8 | 303 cp | 89,792 | Rc8 |
| 3, trial White | 15.Rad1 | b4 | 79 cp | 99,968 | g4 |
| 4, default Black | 13...Nh5 | Bg4 | 140 cp | 104,768 | Bg4 |

[Cold searches](recheck.json) with full histories reproduced all four played moves at the recorded budgets. The clearest miss came after 11.Bf4 in game two. At depth eight Crownforge expected 11...g5 12.Bd2 g4, scoring the position nearly equal. Stockfish's deeper line began 12.Nxg5 Bxg5 13.Bxh7+ and scored −5.46 pawns for Black compared with −2.43 after 11...Rc8. In the actual game White played 12.Be3. Both builds switched from g5 to h6 at 200,000 nodes and reached Rc8 at one million. The [new test](../../tests/tactics.rs) protects this recovery. **The short-budget mistake is still reproducible.**

## Checks and reproduction

Rustfmt and Clippy passed with warnings denied for both builds, including the WASM library. Native all-features Clippy passed. The two native suites passed 134 tests on default and 141 with the opening feature. The suites overlap. Six additional discovery tests passed with `quiet-discoveries` alone. The trial features were tested separately. Each native build matched its SIMD WebAssembly output across 1,279 searches and the starting-position depth-four Perft. The [verifier](verify.mjs) also compared 170 saved native searches with WASM, replayed 14 PGNs with chess.js and checked node totals, colors, terminal results and reference lines.

Run from `engine-core` on this branch with Rust 1.101.0, Python 3.12 with chess 1.11.2, Node 24 and wasm-bindgen 0.2.100. Set `SF` to the absolute path of the external Stockfish 19 binary. Its identity is checked by the scripts. Use the repository weights for all builds. These commands use the GitHub commit IDs.

```sh
set -eu
T=experiments/knight_checks
work=$(mktemp -d)
prior=2ebdcba6d879bb1c456f7a9f8274cd4bb03d53da
broad=6ac10120c1059a216f796f3d82dd99606ffcf784
final=7457229460627480aba36dfaa6298ca8e0f1831b
cp ../src/engine/sharedTable.js "$work/"
echo '{"type":"module"}' > "$work/package.json"
build_engine() (
    label=$1
    rev=$2
    shift 2
    mkdir -p "$work/$label-src"
    git archive "$rev" -- src Cargo.toml Cargo.lock kpk_gen.rs build.rs weights net book examples |
        tar -x -C "$work/$label-src"
    cd "$work/$label-src"
    cargo build --locked --release --bin uci --example divide "$@"
    cp target/release/uci "$work/$label-uci"
    cp target/release/examples/divide "$work/$label-divide"
    if test "$rev" = "$final"
    then
        RUSTFLAGS="-C target-feature=+simd128" cargo build --locked --release --lib \
            --target wasm32-unknown-unknown "$@"
        wasm-bindgen --target web --out-dir "$work/$label" \
            target/wasm32-unknown-unknown/release/gma_engine.wasm
    fi
)
build_engine previous "$prior"
build_engine previous-opening "$prior" --features opening-balance
build_engine broad "$broad"
build_engine broad-opening "$broad" --features opening-balance
build_engine default "$final"
build_engine opening "$final" --features opening-balance
A="$work/previous-uci"
B="$work/previous-opening-uci"
C="$work/broad-uci"
D="$work/broad-opening-uci"
E="$work/default-uci"
F="$work/opening-uci"

cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo clippy --locked --all-targets --features opening-balance -- -D warnings
cargo clippy --locked --all-targets --all-features -- -D warnings
cargo test --locked --all-targets
cargo test --locked --all-targets --features opening-balance
cargo test --locked --features quiet-discoveries --test discoveries
node scripts/browser_parity.mjs "$E" "$work/default" 10000
node scripts/browser_parity.mjs "$F" "$work/opening" 10000
node "$T/verify.mjs" "$work"
```

To regenerate the data, run the following in a disposable checkout after the builds above. The temporary pilot settings are recorded only in [pilot.json](pilot.json). The match results and timings vary by run. The verifier above checks the archived run, including the exact decisions that were replayed.

```sh
python3 -B "$T/roots.py"
python3 -B "$T/evaluate.py" target "$A" "$C" "$SF"
python3 -B "$T/evaluate.py" combined "$B" "$D" "$SF"
python3 -B "$T/evaluate.py" puzzles "$A" "$C" "$SF"
python3 -B "$T/evaluate.py" combined_puzzles "$B" "$D" "$SF"
python3 -B "$T/evaluate.py" independent "$A" "$C" "$SF"
python3 -B "$T/continuations.py" "$A" "$C" "$SF"
python3 -B "$T/final.py" "$A" "$E" "$B" "$F"
python3 -B experiments/bitboards/divide.py "$work/default-divide" "$SF" > "$T/divide.json"
python3 -B experiments/forcing/bench.py "$A" "$E" 11 60000 > "$T/speed.json"
python3 -B "$T/count.py" "$E" > "$T/count.json"
python3 -B "$T/evaluate.py" repeat "$E" "$F" "$SF"
python3 -B "$T/review.py" "$SF" > "$T/review.json"
python3 -B "$T/recheck.py" "$E" "$F"
```
