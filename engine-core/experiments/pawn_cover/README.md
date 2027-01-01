# When a pawn push exposes the king

The [retained search](../../src/search/cover.rs) finds **11...Rc8** at all 16 tested node budgets in the [previous match's second game](../knight_checks/repeat.pgn). It also avoids a similar mistake in a different game. The [two new games from move one](intact_games.pgn) still ended in defeat against Stockfish 19. There is no evidence here of an overall Elo gain. The patch is on a research branch.

## What failed

After 11.Bf4, Crownforge played 11...g5 at 89,792 nodes. The [root trace](trace.json) shows that the pawn push itself received a full search at depth eight. White's reply 12.Be3 came 24th and was reduced by three plies. That reply took 44 nodes, returned the lower edge of the search window and received no retry at full depth. The knight sacrifice 12.Nxg5 came 40th. It was searched without a reduction. At depth nine 12.Be3 received a full retry. Crownforge then rated ...g5 much worse but ran out of nodes before completing the iteration. It correctly returned the last complete line, which still preferred ...g5.

[Independent Stockfish 19 searches](reference.json) requested two million nodes for each alternative. Black's scores were −5.57 after ...g5 and −2.35 after ...Rc8. The resulting 3.22-pawn difference is a comparison within the same engine. Both positions favored White. The played reply 12.Be3, the retreat 12.Bd2 and the sacrifice 12.Nxg5 all gave White a large advantage when each was searched separately.

| Intervention on this position | 10,000 nodes | 50,000 | 89,792 | 100,000 | 200,000 |
| --- | --- | --- | --- | --- | --- |
| Prior version | g5 | g5 | g5 | g5 | h6 |
| Skip reductions on the advance | g5 | g5 | g5 | g5 | h6 |
| Skip reductions on every reply | h6 | h6 | h6 | h6 | h6 |
| Give the advance two extra plies | g5 | Rc8 | Rc8 | Rc8 | h6 |
| Give the sacrificial reply one extra ply | Rc8 | Rc8 | Rc8 | Rc8 | Rc8 |

The [pilot](pilot.json) compared 16 settings including the control. The [instrumentation](pilot.py) uses the particular move under diagnosis in a disposable copy. The [actual search](../../src/search.rs) uses geometry and static exchange evaluation. No FEN, puzzle ID, move list, budget threshold or tuning environment variable enters the rule.

## What changed

Only consider the pawn immediately in front of a king on b, c or g of its home rank. Require an enemy queen, an intact three-pawn shield, an unobstructed two-square advance and a king out of check at the root. When the opponent's first reply is a knight or bishop capture of that advanced pawn with a negative material exchange, extend the search by one ply. The existing line limit still applies. No score bonus, move ban or second search is added. The eligibility mask is a single u64. Normal search and MultiPV share the reply logic. The [allocation tests](../../src/search/alloc_tests.rs) cover interruption, undo and the single- and multiple-line paths.

The [broader experiment](https://github.com/eqqorin/grandmaster-academy/commit/1748a4fc96a17a07ccfe3b05ad6792905fd3ce1b) allowed missing neighboring pawns. At 10,000 nodes it introduced two harmful ...g5 decisions after ...h6. Stockfish gave the replacements **303 and 77 centipawns less** than the old choices at one million nodes per move. In the first case Black's score fell from +4.20 to +1.17. Testing [two timing alternatives](options.json) did not reliably solve both problems. Requiring the intact shield restored 21...Rfe8 and 12...Nc6.

There is a cost to narrowing the rule. In [recorded game 11](played.json), the broad version found ...Rc8 at 89,792 nodes, an 86-centipawn improvement. The retained build still plays ...g5 there. The broader trial also found 24.c3 at archive index 919 where 24.c4 allowed forced mate. White remained severely behind after 24.c3. The retained version preserves the earlier 24.c4. Mate scores in the harness use a sentinel. That change cannot be interpreted as a centipawn gain.

## What the data supports

The [archive scan](sample.py) found 24,464 distinct positions with a legal double advance in front of a flank king and the opposing queen still on the board. It removed the development games and puzzle roots. Of these, 7,775 allowed a legal minor-piece capture of the defended landing square. That is a candidate set. The real rule also requires a negative exchange. Games come from earlier engine experiments, and positions in the larger sample can be correlated.

| Comparison | Broad trial against previous | Retained build against previous |
| --- | --- | --- |
| [Original position](target.json), 1,000 to 1,000,000 nodes | Rc8 at all 16 budgets | Rc8 at all 16 budgets |
| Color-reversed position | Same moves, mostly h3 | Same moves, mostly h3 |
| [192 distinct opening histories](independent.json), 20,000 nodes | 2 first moves changed | No first moves changed |
| [18 historical advances](observed.json), five budgets each | 5 first moves changed | 2 first moves changed |
| [7,533 other positions](wide.json), 10,000 nodes | 7 first moves changed | 1 first move changed |
| [1,279 puzzles](puzzles.json), 10,000 nodes | 1,155 expected first moves | 1,155 expected first moves |

The [broad trial grades](grades.json) on the 192 decisions were +4 and +1 cp at 300,000 nodes per move, then −31 and +8 at one million. The [wider grades](wide_grades.json) rechecked changes of 50 cp or more and any changed choice involving the front pawn. The [retained replay](intact.json) preserved the 13...Nf6 improvement at 89,792 nodes in historical game 6 (+231 cp). At 200,000 nodes in that same game it changed ...Bb7 to ...Bb4 (−8 cp). The original 11...g5 position is separate. The [repeat screen](intact_wide.json) found just one changed first move, 13...Re8 instead of ...Ng6 at index 4759. Its reference difference was +8 cp at 300,000 nodes. Only three full search results changed. All 1,279 searches in the [puzzle rerun](intact_puzzles.json) were unchanged. Since the shield condition was selected after inspecting the failures, this repeat screen is a regression check. A fresh playing-strength test is still needed.

### External tactical benchmark

The [Bratko–Kopec EPD](https://www.chessprogramming.net/python-chess/) supplied 24 positions. At 89,792 nodes each, the prior version, broad trial and retained build matched **14/24** published first moves. Stockfish 19 matched **20/24**. This fixed-node comparison uses the historical answer key and does not reproduce the original time-based scoring protocol. See [raw results](benchmark.json) and [the 500,000-node follow-up](benchmark_review.json).

Eight of Crownforge's ten misses had a pawn move in the answer key. In four cases Stockfish's forced evaluations slightly favored Crownforge's choice over the key. The largest unresolved differences were BK.10 (574 cp, Ne5), BK.06 (306 cp, g6), BK.20 (237 cp, g4) and BK.02 (208 cp, d5). These differences compare the key with the 89,792-node move. At 500,000 nodes the broad build recovered BK.03 and BK.05. [Rust tests](../../tests/tactics.rs) now include BK.01, a queen sacrifice with mate in three, and BK.15, a different queen sacrifice.

### Match evidence

The opponent was an external Stockfish 19 process with one thread, skill 20, strength limiting disabled and pondering off. It was never linked to Crownforge. All games ended on the board or by chess draw rules. No rating inference follows from these small or repeated samples.

- [64 paired games](pairs.pgn) between the prior build and the broad trial, starting from 32 reserved histories, scored 22 wins, 20 draws and 22 losses apiece. Every reversed pair followed the exact same moves. There were **no informative pairs** in this run.
- [Four games from move one](nodes.pgn) at 89,792 requested nodes and [four at 150 ms](repeat.pgn) ended in checkmate against Crownforge, two games per build at each setting. [Two more games](intact_games.pgn) used the retained build at 89,792 nodes. It followed the same lines as the other builds. Stockfish won all ten starts. The time limit was a UCI request, with no clock forfeits. The [timing log](repeat.json) includes scheduling delays, with some calls exceeding 690 ms.
- [Six continuations](continuations.pgn) replayed the three positions where the broad version changed the 89,792-node choice, testing each side of the comparison against Stockfish. All six lost. They are excluded from the ten games above. Stockfish occasionally exceeded its node request, reporting at most 89,960 in those continuations.

### Technical references

The experiments draw on [late move reductions](https://chessprogramming.org/Late_Move_Reductions), [king safety](https://chessprogramming.org/King_Safety), [search extensions](https://chessprogramming.org/Extensions) and [Fishtest's treatment of paired outcomes](https://official-stockfish.github.io/docs/fishtest-wiki/Fishtest-Mathematics.html). The measurements and code here are specific to Crownforge.

## Verification and reproduction

Rustfmt and Clippy with warnings denied passed, including native all-features Clippy and SIMD WASM library Clippy. Native tests passed in the default configuration (140) and with `opening-balance` (147). These suites overlap and do not combine all research features. [Perft Divide](divide.json) matched Stockfish on 176 root moves and 316,641,530 leaves, including start depth six and Kiwipete depth five. Both the broad and retained builds matched their own native searches in WebAssembly across all 1,279 puzzles at 10,000 nodes. The [verifier](verify.mjs) also replayed 80 games with chess.js, including 64 paired games, ten from move one and six continuations. The recorded prefixes in paired games and continuations are excluded from the played search counts.

Use a disposable checkout of this branch. The scripts overwrite reports, and clock games can differ across runs. Run from `engine-core` with Rust 1.101.0, the wasm32-unknown-unknown target, wasm-bindgen 0.2.100, Python 3.12 with chess 1.11.2, and Node 24. Use the repository weights, set `SF` to the verified Stockfish 19 executable and set `BK` to a local file containing the 24 EPD lines from the source linked above. The EPD is used only for the two benchmark scripts and the final native replay. All other experiments run without it.

```sh
set -eu
T=experiments/pawn_cover
work=$(mktemp -d)
prior=fb14cb721a59abc84874fe136c2f54823a47e629
broad=1748a4fc96a17a07ccfe3b05ad6792905fd3ce1b
retained=3751b062af3b9a6999b46dba0ebc95f5098268e3
cp ../src/engine/sharedTable.js "$work/"
echo '{"type":"module"}' > "$work/package.json"
build_engine() (
    label=$1
    mkdir -p "$work/$label-src"
    git archive "$2" -- src Cargo.toml Cargo.lock build.rs kpk_gen.rs weights net book examples |
        tar -x -C "$work/$label-src"
    cd "$work/$label-src"
    cargo build --locked --release --bin uci --example divide
    cp target/release/uci "$work/$label-uci"
    cp target/release/examples/divide "$work/$label-divide"
    RUSTFLAGS="-C target-feature=+simd128" cargo build --locked --release --lib \
        --target wasm32-unknown-unknown
    wasm-bindgen --target web --out-dir "$work/$label" \
        target/wasm32-unknown-unknown/release/gma_engine.wasm
)
build_engine default "$prior"
build_engine trial "$broad"
build_engine intact "$retained"
A="$work/default-uci"
B="$work/trial-uci"
C="$work/intact-uci"
cargo fmt --check
cargo clippy --locked --all-targets -- -D warnings
cargo clippy --locked --all-targets --features opening-balance -- -D warnings
cargo clippy --locked --all-targets --all-features -- -D warnings
cargo test --locked --all-targets
cargo test --locked --all-targets --features opening-balance
node scripts/browser_parity.mjs "$B" "$work/trial" 10000
node scripts/browser_parity.mjs "$C" "$work/intact" 10000
node "$T/verify.mjs" "$work"
```

To regenerate the experiment, run the following after the builds above. The stored archive digest includes every position and both search results. The compact report retains full individual records for changed first moves and cases where either engine chose the pawn advance. The two grade files contain the separate reference searches.

```sh
python3 -B "$T/reference.py" "$SF"
python3 -B "$T/pilot.py" "$prior" "$work/pilot"
python3 -B "$T/sample.py" "$work/pool.json"
python3 -B "$T/played.py" "$work/pool.json"
for mode in target independent puzzles
do
    python3 -B "$T/research.py" "$mode" "$A" "$B"
done
python3 -B "$T/research.py" grades "$SF"
python3 -B "$T/observed.py" "$A" "$B" "$SF"
python3 -B "$T/wide.py" "$work/pool.json" "$A" "$B" 4
python3 -B "$T/wide.py" grade "$SF"
python3 -B "$T/options.py" "$broad" "$work"
python3 -B "$T/games.py" pairs "$A" "$B"
python3 -B "$T/match_nodes.py" "$A" "$B" "$SF"
python3 -B "$T/games.py" repeat "$A" "$B" "$SF"
python3 -B "$T/benchmark.py" "$BK" "$A" "$B" "$SF"
python3 -B "$T/benchmark_review.py" "$BK" "$B" "$SF"
python3 -B "$T/wide.py" "$work/pool.json" "$A" "$C" 5 intact_wide
python3 -B "$T/intact.py" replay "$C" "$BK"
python3 -B "$T/intact.py" puzzles "$A" "$C"
python3 -B "$T/intact.py" games "$C" "$SF"
python3 -B experiments/bitboards/divide.py "$work/intact-divide" "$SF"
```
