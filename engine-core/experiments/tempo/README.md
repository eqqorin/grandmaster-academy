# Sliding attacks and opening decisions

The [attack calculation](../../src/attacks.rs) is active in this branch. It uses the same 4 KiB of line masks as the previous ray table and preserves the search results tested here. The separate [pawn adjustment](../../src/search/balance.rs) needs the Cargo feature `opening-balance`. It stays off by default.

## Throughput and correctness

The new table stores the rank, file and both diagonals for one square together. Each line has a lower and an upper half. Subtracting the nearest lower blocker from the upper blockers flips exactly the bits between the nearest blockers, including both endpoints. Intersecting those bits with the line removes the origin and all off-line squares. Empty rays use a low sentinel and unsigned wrapping subtraction. All masks are built at compile time.

The exhaustive test checks every occupancy subset on rook and bishop lines from every square, with both empty and occupied off-line squares and origins. It also checks the rank-only operation used for back-rank threats. In the [Perft Divide](divide.json) all 176 legal root moves agreed with Stockfish across ten positions and 316,641,530 leaves. That includes 119,060,324 at start depth six and 193,690,690 at Kiwipete depth five.

### Timing results

| Measurement | Previous | New |
| --- | ---: | ---: |
| [Native median nodes per CPU second](isolated.json) | 714,891 | 856,464 |
| [SIMD WebAssembly aggregate nodes per CPU second](web.json) | 774,522 | 850,232 |
| [Start depth five, million leaves per CPU second](isolated_perft.json) | 26.48 | 27.76 |
| [Kiwipete depth four, million leaves per CPU second](isolated_perft.json) | 24.08 | 33.53 |
| WebAssembly binary, bytes | 864,643 | 856,231 |

The [native benchmark](../forcing/bench.py) alternates build order across 13 positions at 75,000 nodes each. It checks each move, score, depth, node count and full line. After warmup, the median of 11 paired CPU speed ratios was 1.190. Shared-host scheduling was noisy. Two earlier runs with concurrent work gave [+1.16% at 30,000 nodes](short_speed.json) and [−2.72% at 75,000](speed.json). The [earlier Perft results](perft_speed.json) also varied. The table reports a rerun with no other engine or build jobs started by this experiment. The magnitude of the speed change needs replication on dedicated hardware.

The [lookup benchmark](lookup.csv) alternated 101 pairs of 65,536 synthetic boards for each piece. Median paired ratios were 4.79 for bishops, 2.91 for rooks and 2.90 for queens. Random occupancy is a stress test for branch prediction. Full searches spend time on many other operations.

The [native comparison](equivalence.json) and the [two WebAssembly builds](web.json) each preserved all 1,279 search signatures at 10,000 nodes per position. Both scored 1,155 expected first moves. The web benchmark alternates order for each position after warmup, using Node's process CPU time. The median paired ratio was 1.069 and the aggregate throughput rose 9.8%. This tests the browser module in Node. Mobile timings remain unknown.

## Opening trial

The [previous eight games](losses.json) included 4...a6 in the Berlin and two offers of the Scandinavian pawn with 2...c6. We investigated both decisions. The rook pin below is a hypothetical continuation after 6...Nxe4. The original game continued with 6...Bc5.

The [development runs](development.json) used a scratch build to compare extra pawn value, danger on an open central king file, extra plies for a rook pin and additional penalties for stacked pawns. The file-danger score counted one unit for a missing friendly pawn on a d- or e-file king's file and another when both sides lacked a pawn there. The pin trial protected a quiet rook entry onto the king's file from reductions and pruning, adding up to three plies when a lone enemy minor screened the king. The separate weight sweep also tried large pawn bonuses. Some found 4...Nxe4 at one budget but missed 7.Re1. These runs are tuning data with repeated settings, excluded from the independent assessment.

The retained trial requires at least 26 pieces, both queens, two rooks per side and some castling rights at the root. With queens still present, the classical evaluation adds 12 centipawns per extra pawn up to two and deducts 12 per pawn beyond the first on each file. A doubled extra pawn alone earns no net bonus. This supplements the existing tapered pawn terms. All operations use fixed-width bitboards.

### Development decisions

The [replays](decisions.json) use complete move histories. The reference scores below are from independent Stockfish 19 searches of one million nodes per forced alternative, in pawns relative to the player to move. They are estimates. Each move was searched again at several Crownforge budgets.

| Decision | Nodes | Default | Trial | Default score | Trial score | Reference first choice |
| --- | ---: | --- | --- | ---: | ---: | --- |
| Berlin after 4.O-O | 70,272 | a6 | Bc5 | −1.61 | −0.48 | Nxe4 |
| After 4...a6 5.Bxc6 dxc6 6.Nxe5 Nxe4 | 50,000 | d3 | Re1 | −0.08 | +5.43 | Re1 |
| After 1.e4 d5 2.exd5 c6 | 50,000 | d4 | dxc6 | +0.15 | +0.86 | dxc6 |
| After 1.e4 d5 2.exd5 | 100,000 | Nf6 | c6 | −0.63 | −0.79 | Nf6 |

**The exact Berlin target remains unsolved.** The trial missed 4...Nxe4 at all seven budgets. Its 4...Bc5 was 35 centipawns behind the reference move at the recorded budget. The regression test accepts either of those moves, while the replay reports an exact miss. For the separate pin, the trial found 7.Re1 at 50,000, 100,000, 200,000 and 500,000 nodes. The default first found it at 500,000 among the six budgets tried.

### Independent results

The [sample](sample.py) took one position after a pawn capture from each of [64 distinct book games](positions.json), balanced by side to move. It removed earlier game positions, the previous defense sample and the puzzle positions. Book moves only reproduce the starting positions for these tests.

- At 20,000 nodes the two engines made the same choice in 35 of [48 positions](independent.json). At 300,000 nodes per alternative Stockfish favored four changes and disliked nine. All three changes of at least half a pawn were gains. Rechecking them at one million nodes gave gains of 54, 79 and 62 centipawns.
- In [32 games](pairs.pgn) from the separate 16 openings, swapping colors at 10,000 nodes per move, the trial won 13, drew 10 and lost nine. That is [18/32 points](pairs.json), with seven pairs won, four tied and five lost. This small sample cannot establish an Elo gain.
- On the [puzzle suite](puzzles.json) the feature applied to 44 positions, changing 23 search signatures. Expected first moves fell from 42 to 41, or 1,155 to 1,154 across all puzzles. All 1,235 other searches stayed identical.

The [puzzle recheck](recheck.json) is a release concern. In position 02nDq both 14.Ng3+ and 14.Nf4+ reveal a rook check, but only the first also attacks the knight on f5. Stockfish evaluated the moves at +6.96 and +0.05 respectively. The trial picked Nf4+ at 10,000 nodes and Ng3+ at all five larger budgets. The default found Ng3+ at every budget. The [tactics test](../../tests/tactics.rs) checks the shared 20,000-node result. The lower-budget miss is preserved in the comparison.

## Games against Stockfish 19

Both builds played each color once at each time limit from the standard initial position, with no opening prefix. Stockfish used its native network, one thread, maximum skill 20, strength limiting off and pondering off. Both sides received the same requested time per move. All eight games ended in checkmate against Crownforge.

| Requested time | Default | Opening trial | Median Crownforge / Stockfish elapsed | Crownforge turns with no completed depth |
| --- | ---: | ---: | ---: | ---: |
| [250 ms](duel.pgn) | 0/2 | 0/2 | 243.56 / 256.77 ms | 0 |
| [150 ms](repeat.pgn) | 0/2 | 0/2 | 148.78 / 156.65 ms | 1 |

The [250 ms](duel.json) and [150 ms](repeat.json) traces include process communication and scheduling. A separate verification run overlapped the beginning of the first game. Maximum observed Crownforge response times were 533 ms and 523 ms respectively. The runner played games through to a chess result, without time forfeits.

On move 31 in the second 150 ms game, the trial returned 31...a5 after 293 ms with zero search nodes. A [one-node replay](clock.json) reproduced the move. At 100,000 nodes it played 31...Rc7. With 300,000 nodes per alternative, Stockfish estimated −7.78 and −7.76 for Black. The position was already losing.

Both new default games as Black again included 2...c6. Replaying the [four observed offers](recheck.json) at their recorded node counts changed only the 69,632-node choice to 2...Nf6. The pawn adjustment is more reliable at accepting the offer as White than at avoiding it as Black.

The [verifier](verify.mjs) matched 166 native searches with SIMD WebAssembly, including 20 rechecks. It replayed all 40 PGNs with chess.js and compared the played moves, terminal results, colors and node totals. The 5,309 plies counted here exclude the initial book moves in the paired games.

## Build checks

The final native suites passed 131 tests on default and 137 with the opening feature, including the allocation checks. The results overlap. Rustfmt and Clippy passed with warnings denied, including an all-features Clippy run. The two test profiles use the default evaluator independently of the other offline research switches. The all-features test combination, which mixes incompatible evaluators, is outside these counts.

## Reproduce

Run from `engine-core` with Rust 1.101.0, Python 3.12 and chess 1.11.2, Node 24 and wasm-bindgen 0.2.100. The harness checks the SHA-256 of the external Stockfish 19 binary. Set `SF` to its absolute path. Keep the initial build, the attack change and the optional feature separate. Use the same release flags, starter weights and Rust toolchain for all three builds. The cited commits are [previous](https://github.com/eqqorin/grandmaster-academy/commit/d1bd1f7c35fdd26f716086d75ca065300928f12f), [attack change](https://github.com/eqqorin/grandmaster-academy/commit/a0381236e93e63a36586ee20235db673dd27810a) and [opening adjustment](https://github.com/eqqorin/grandmaster-academy/commit/1ade99b2cdc267a31aaf65e7c60afbf834cd3e5b).

```sh
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo clippy --locked --all-targets --features opening-balance -- -D warnings
cargo clippy --locked --all-targets --all-features -- -D warnings
cargo test --locked --all-targets
cargo test --locked --all-targets --features opening-balance

T=experiments/tempo
work=$(mktemp -d)
prior=d1bd1f7c35fdd26f716086d75ca065300928f12f
slider=a0381236e93e63a36586ee20235db673dd27810a
pawn=1ade99b2cdc267a31aaf65e7c60afbf834cd3e5b
cp ../src/engine/sharedTable.js "$work/"
echo '{"type":"module"}' > "$work/package.json"
build_engine() (
    label=$1
    rev=$2
    shift 2
    mkdir -p "$work/$label-src"
    git archive "$rev" -- src Cargo.toml Cargo.lock kpk_gen.rs build.rs weights net book examples |
        tar -x -C "$work/$label-src"
    cd "$work/$label-src" || exit 1
    cargo build --locked --release --bin uci --example divide "$@"
    cp target/release/uci "$work/$label-uci"
    cp target/release/examples/divide "$work/$label-divide"
    RUSTFLAGS="-C target-feature=+simd128" cargo build --locked --release --lib \
        --target wasm32-unknown-unknown "$@"
    wasm-bindgen --target web --out-dir "$work/$label" \
        target/wasm32-unknown-unknown/release/gma_engine.wasm
)
build_engine prior "$prior"
build_engine default "$slider"
build_engine trial "$pawn" --features opening-balance
A=$work/prior-uci
B=$work/default-uci
C=$work/trial-uci

cp "$T/lookup.rs" "$work/"
cp "$work/prior-src/src/attacks.rs" "$work/before.rs"
cp "$work/default-src/src/attacks.rs" "$work/after.rs"
rustc --edition 2021 -D warnings -C opt-level=3 "$work/lookup.rs" -o "$work/lookup"
"$work/lookup"
python3 -B experiments/bitboards/divide.py "$work/default-divide" "$SF"
python3 -B experiments/bitboards/bench.py "$work/prior-divide" "$work/default-divide"
python3 -B experiments/forcing/bench.py "$A" "$B" 11 75000
node "$T/web.mjs" "$work/prior" "$work/default"
node scripts/browser_parity.mjs "$B" "$work/default" 10000
```

The following commands regenerate the reports in this folder. Run them in a disposable checkout to preserve the original timings and PGNs. Fixed-time games vary between runs. Match traces include both elapsed times and node counts. The final verifier replays the saved UCI lines and PGNs independently.

```sh
python3 -B "$T/diagnose_games.py" "$SF" > "$T/losses.json"
python3 -B "$T/sample.py"
python3 -B "$T/run.py" equivalence "$A" "$B" "$SF"
for mode in decisions independent puzzles pairs duel repeat
do
    python3 -B "$T/run.py" "$mode" "$B" "$C" "$SF"
done
python3 -B "$T/recheck.py" "$B" "$C" "$SF"
python3 -B "$T/clock.py" "$B" "$C" "$SF"
node "$T/verify.mjs" "$work" pairs duel repeat --recheck
```
