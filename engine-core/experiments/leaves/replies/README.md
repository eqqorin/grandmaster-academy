# Shallow reply search on seven disagreements

This postgame diagnostic uses the [retuned candidate](../README.md)
and the [seven selected disagreements](../choices.json). Do not change
the release or research control based on this screen. No games or
new puzzles are counted. These examples were selected after the
matches and cannot be used to estimate general playing strength.

At 2,400,000 nodes per search, the instrumented engine reproduced
every original candidate choice, score, depth, node count and line.
The [test plan](PLAN.md) changes the first three reply plies only.
The root and all later plies retain the original settings. The column
headings identify which shortcuts were disabled. Selective pruning
here means reverse futility, null moves and quiet move trimming.

| Opening offset | Unchanged | Late reductions off | Selective pruning off | Both off |
| --- | --- | --- | --- | --- |
| 136 | O-O | O-O | O-O | O-O |
| 137 | g4 | g4 | g4 | g4 |
| 138 | g3 | g3 | g3 | g3 |
| 139 | Qb3 | b4 | Qb3 | Qb3 |
| 142 | c5 | Bb4 | dxe4 | dxe4 |
| 143 | Qd6 | O-O | Qd6 | Qd6 |
| 151 | Bf5 | g4 | g4 | Bf5 |

Turning both off recovered 9...dxe4 at offset 142. The reference
estimated a 72 cp improvement over 9...c5 at 1.2 million nodes.
Completed depth fell in all seven positions, by one to three plies.
Disabling selective pruning alone recovered the capture at the same
depth, but also changed 9...Bf5 to 9...g4 at offset 151, giving up
86 cp. Neither intervention recovered castling at offset 139.

The [root trace](traces.json) helps isolate the switch at offset 142.
At depth 13 the baseline searched c5 first and scored −66. Its full
depth scout on dxe4 returned the alpha bound of −66. With selective
pruning disabled at reply plies 1 to 3, the engine searched dxe4 first
and scored −65. Its full depth scout on c5 returned the alpha bound
of −65. Neither second move was reduced at the root in those iterations.
A scout returning alpha cannot establish a tie. The change in order
and the selective searches below the root warrant separate tests.

[Results](summary.json) use move, completed depth and reference
scores at 200,000 and 1,200,000 nodes. Scores are in centipawns for
the player moving. The [additional probes](more.json) cover both
previously unseen choices. Existing forced-move scores come from
[the original disagreements](../splits.json) and [deeper moves](../extra.json).
Each retained root row gives depth, legal rank, move, priority,
alpha, beta, reduction, scout, retry and returned score. A missing
scout or retry is −30001. Trace rows can include incomplete iterations.

## Reproduction

First reproduce [the candidate](../REPRODUCE.md) including its
isolated build. Run from the repository root with the same environment.
Use an empty scratch folder and the original offline native reference.
The two scripts run from the scratch folder.

```bash
D=engine-core/data/leaves
U="$D/replies"
E=engine-core/experiments/leaves/replies
mkdir "$U"
cp "$E"/{PLAN.md,prepare.py,study.py} "$U/"
python3 "$U/prepare.py" "$D/trial"
args=(--locked --manifest-path "$U/trial/Cargo.toml")
cargo test "${args[@]}" -- --test-threads=2
cargo clippy "${args[@]}" --all-targets -- -D warnings
RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin uci
python3 "$U/study.py" trace > "$U/traces.json"
cmp "$U/traces.json" "$E/traces.json"
python3 "$U/study.py" "$REF" > "$U/more.json"
cmp "$U/more.json" "$E/more.json"
python3 "$U/study.py" audit | cmp - "$E/summary.json"
```

All 77 Rust tests and Clippy passed on the diagnostic build.
The [build record](build.json) identifies the binary, scratch search
source, code, reports and dependency hashes. The raw trace hashes
also allow checking a fresh reconstruction.
