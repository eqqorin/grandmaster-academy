# How Crownforge chooses quiet replies

[All 256 games and final match results](FOLLOWUP-RESULTS.md) · [2,143,712 new separated-pawn exercises](SEPARATED.md)

**Crownforge drew as White against full native Stockfish 19 in [round 8](context-external.pgn#L271).** The same position recurred after 69…Qd5+, 71…Qd5+ and 73…Qd5+. Black had won the reverse game. The trial lost the other 15 games. The [previous archive](../quiescence/through-horizon.json) included 208 losses. The two hosts used different binaries. These exploratory matches cannot establish an Elo change, a causal explanation for the draw or superior strength.

## What changed

The [isolated patch](search.patch) adds a [continuation history](continuation.rs) to the existing move ordering. Quiet replies are ranked partly by how well each response has worked after the previous piece reached its destination. The side to move, previous piece, previous square reached, responding piece and response destination identify a cell. A promotion is indexed by the resulting piece. The table has 2 × 384 × 384 signed 16-bit entries, 576 KiB per search worker. It is allocated once on search initialization. Nothing persists between searches.

Cutoff rewards start at 32 times depth squared, capped at 2,048. Earlier quiet attempts receive a penalty half that size. Each change subtracts the old value times the absolute reward divided by 8,192 and clamps to ±8,192. No new scores are read or learned in a null-move subtree. Quiescence and capture probes pass no context. The separate countermove option is off in all games. There are no changes to default search, trained weights or the website. No player games were used.

## Tests and first matches

The [plan](PLAN.md) at commit `2800b1f` has SHA-256 `3783ef10c74a082200227b8b2f20e47384bba874f2ec47afcc8e752b102b30a3`. The [first attempt](https://github.com/eqqorin/grandmaster-academy/actions/runs/53024862228) stopped before play at the network checksum gate. The [successful run](https://github.com/eqqorin/grandmaster-academy/actions/runs/53025577111) fetched the full object. Both builds passed 64 Rust tests including three new ones. Native and browser searches agreed on all 1,279 puzzles at 10,000 nodes and starting position perft passed at depth four. The two preflight puzzle reports and reconstructed contexts matched byte for byte. A separate local debug library build passed 48 tests with six optional features enabled.

| Opponent | Opening offsets | Per move | Won | Drew | Lost | Points | Pairs ahead / tied / behind |
| --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| [Native Stockfish 19](context-external.pgn) | 0–7 | 150 ms | 0 | 1 | 15 | 0.5/16 | 0 / 0 / 8 |
| [Default Crownforge](context-default.pgn) | 8–31 | 12,000 nodes | 24 | 13 | 11 | 30.5/48 | 13 / 6 / 5 |

Both colors of every [opening](../quiescence/development.pgn) finished by board result. The [timed games](context-external.jsonl) ran serially on logical CPU 3 of a shared Intel Xeon 6973P-C. One thread each, skill 20, no strength limiting or pondering. Median elapsed times including communication were 144.16 and 150.65 ms. Neither engine took 300 ms on any turn. The [fixed-node games](context-default.jsonl) ran two at a time on CPUs 0 and 1. There were no zero-depth or zero-node responses in either match. The internal result was selected for [further study](FOLLOWUP.md) after seeing the scores.

The [game manifest](matches.json) records executable, book, PGN and log hashes. The [native check](verified.json) verified the reference binary `154ad263a8855d3022bbfc545d2fd74e92b2c4a6338ac88684b0887b57005c88` and every board result. The [second replay](replay.json) used the site's chess library to check all 8,787 plies, including book moves, across 64 games. Its totals are ordered losses, draws, wins. [The runner definition](https://github.com/eqqorin/grandmaster-academy/blob/2800b1f88fd2a4288df9cdf681f4578227bbb15f/.github/workflows/crownforge-continuation.yml) preserves compiler and setup commands. The branch-only workflow was retired after use. Rust was 1.100.1. Stockfish was built with x86-64-avx2 from the source commit and full network specified in the plan. No reference executable is distributed with the website.

## Tactical checks

| [First move](summary.json) | Default | Trial | Gained | Lost |
| --- | ---: | ---: | ---: | ---: |
| [10,000 nodes](test-10000.json) | 1,149 | 1,151 | 6 | 4 |
| [20,000 nodes](test-20000.json) | 1,163 | 1,162 | 8 | 9 |

A [separate reference analysis](choices.json) forced all 47 distinct choices on the 23 changed positions for 900,000 requested nodes each using the original host. Every change in puzzle agreement had the same direction as the corresponding reference preference. Scores are from the mover's perspective, with mates encoded relative to 5,000. Search budgets are requested counts. The reference can slightly overshoot.

* On `0C79A` the trial found 47.Kd6 at both budgets. [An exhaustive check](proof.json) confirmed it is the only key forcing mate within three moves against all 11 legal replies, with no mate in two. Against 47…Rb2 the line is 48.Rxb2 f2 49.Rb8#. The control found it at 80,000 nodes.
* Both budgets improved `04kbx` but lost `0232z` and `0QU25`. On the latter, 33.Re1 scored −478 cp against +599 for 33.Rxd4. At 20,000 nodes in `01wyO`, 41…a4 scored −723 against +657 for 41…b4. The [earlier passer trial](../passers/README.md) made that same pawn mistake.
* The [original host retest](recheck.json) matched both builds on every recorded change. On just those 23 selected cases, 80,000 nodes gave 17 and 18 correct answers. At 320,000 both solved 19, with different misses. This set was selected for changes, so those rates cannot be extrapolated.

The [full-history review](diagnostic.json) used 15 selected mistakes. At 120,000 nodes the candidate changed 11 replies. Eight improved and three deteriorated according to 40 forced searches of 440,000 requested nodes. At 1,920,000 nodes the candidate changed one of three decisions. In round 100 it selected 15…e4 (+28 cp) instead of 15…Nf5 (−38). In round 102 both selected 15…Nh4 (−209), missing 15…Be6.

A [separate trace](trace.json) from the original host followed 14 positions at 960,000 nodes per engine per position. From Black's perspective the default gave +71 after 15…Nh4 and the reference gave −200. After 16.Be4 e5 17.Rg1 Ng6 the gap grew to +61 versus −324. Immediately after 15…Be6 both estimates were close to equal (−19 and −4). The discrepancy persists after advancing several moves. This observation alone does not isolate a search or evaluation defect.

The [prior endings check](endings.json) replayed 1,485 Crownforge decisions in the previous 32 losses. There was no missed mate in one or two. Six plies before the end, it classified all 309 legal choices for survival beyond an opponent mate in three. Only passers rounds 72 and 75 had escapes, 29 of 35 and 13 of 15 choices. Longer survival does not imply a draw. This first stage used only retests. Its total stayed at [11,774,938 distinct synthetic exercises](../passers/README.md).

## Reviewing the draw and other opportunities

The [independent replay](draw.json) confirms the same board, turn, castling and en passant rights on plies 138, 142 and 146. The final queen ending had three pawns each. The [postgame study](chances.json) used the original host reference, with its digest recorded separately from that of the match opponent. Both were full native Stockfish 19 with the same settings.

Across the 16 games it screened 776 Crownforge turns after the first opening exchanges. For each game it retested the two highest estimates at 240,000 nodes after a first pass at 12,000. The highest reviewed estimate was +34 cp on move 10 in the drawn game. Independent full-history searches at two million requested nodes per option gave 10.Ba2 +19 and the actual 10.Be2 +5. For all 130 post-book turns in the draw, the estimates at 120,000 nodes with full history ranged from −13 to +32 cp for White. The two extreme positions were rechecked at two million nodes. Neither showed a decisive advantage. This screen cannot rule out other chances.

## Reproduction

Use a fresh directory with cached Cargo dependencies, the wasm32-unknown-unknown target, wasm-bindgen 0.2.100, Node and Python with chess 1.11.2. For original-match verification, REFERENCE must be the exact runner executable. The binary is not in this repository. A locally compiled release with another hash can be used for an independent experiment, with a new manifest. The JavaScript checks need no engine binaries.

```bash
E=engine-core/experiments/continuation
D=$(mktemp -d)
node "$E/contexts.mjs" | cmp - "$E/contexts.json"
for task in replay summary proof endings draw; do
    node "$E/$task.mjs" | cmp - "$E/$task.json"
done
mkdir "$D/audit"
python3 "$E/study.py" "$E" "$REFERENCE" --replay "$D/audit"
cmp "$D/audit/matches.json" "$E/matches.json"
cmp "$D/audit/verified.json" "$E/verified.json"
```

To reproduce the development protocol independently, use a new empty directory. Keep new outcomes separate. Time-limited results can change.

```bash
D=$(mktemp -d)
bash "$E/build.sh" "$D"
python3 "$E/diagnostic.py" "$D" "$REFERENCE" > "$D/diagnostic.json"
python3 "$E/study.py" "$D" "$REFERENCE" --play external
python3 "$E/study.py" "$D" "$REFERENCE" --play default
mkdir "$D/audit"
python3 "$E/study.py" "$D" "$REFERENCE" --replay "$D/audit"
```

Postgame analyses on the original AMD host used the previous native Stockfish binary (LOCAL_REF), default Crownforge (CONTROL) and continuation build (TRIAL). Their hashes are in [the follow-up plan](FOLLOWUP.md). The extra library test used the isolated patched crate.

```bash
cargo test --locked --lib --manifest-path "$D/trial/Cargo.toml" \
    --features 'reply-ordering adaptive-pruning trend-pruning correction-history probcut fork-frontier'
python3 "$E/choices.py" "$E" "$LOCAL_REF" > "$D/choices.json"
python3 "$E/recheck.py" "$D/choices.json" "$CONTROL" "$TRIAL" > "$D/recheck.json"
python3 "$E/trace.py" "$CONTROL" "$LOCAL_REF" > "$D/trace.json"
python3 "$E/chances.py" "$LOCAL_REF" > "$D/chances.json"
```
