# Defending a threatened piece

Three trial builds use the [combined rook build](../lifts/README.md) as their parent. The [selection plan](https://github.com/eqqorin/grandmaster-academy/blob/2f0baa5ce916d58d09da22980d335f74ee8b2b3b/engine-core/experiments/escapes/PLAN.md) preceded testing. The [match schedule](https://github.com/eqqorin/grandmaster-academy/blob/ff5a5fa918f1443d8df07def72bbaed67fc443d0/engine-core/experiments/escapes/MATCH.md) preceded play. The experiments are confined to offline research.

## The defensive choice

In [round 101](../continuation/combined/both-external.pgn) the knight on h5 threatens the white bishop on f4. The original engine checked with the other bishop. Stockfish preferred withdrawing the threatened bishop to c1. Crownforge still missed that move with root reductions disabled at 2.4 million nodes. Of the [192 prior first differences](geometry.json), only 16 gave a choice of a quiet escape. Both players used one on three occasions, Stockfish alone on two and neither on 11. Geometric threats include pinned attackers.

The [implementation](escapes.rs) identifies a minor piece, rook or queen attacked by a cheaper piece or attacked and undefended. Bishops and knights have equal rank in the comparison. It uses bitboards and fixed-size fields.

* **Order** promotes quiet escapes to a square the opponent doesn't attack, checks rays exposed by the move and spares qualifying moves from quiet pruning and late move reductions. Nonlosing captures and the hash move retain priority.
* **Value** reuses mobility masks and scores threatened minor pieces, rooks and queens at 30, 44 and 60 cp. A threatened side to move pays half the base cost. Each additional target costs another 20 cp. The signed total is limited to ±180 cp.
* **Both** applies the two changes together.

After a first Clippy run flagged indexed loops, the implementation switched to iterators. Each variant passed 67 Rust tests including tests for both colors, newly opened rays, defended targets and simultaneous threats. Clippy passed with warnings denied. [Native and WebAssembly](parity.txt) agreed on 1,279 positions at 10,000 nodes. Depth-four perft passed.

## 3,950,382 new endgame exercises

Black to move with a king and a knight, bishop or rook attacked by the white king or either white pawn. The pawns occupy different files on ranks two through six, with at least one on rank four or lower. Neither king starts in check. No castling rights or en passant. At least three legal moves and a unique winning move, or exactly one draw when every alternative loses. No conditional table outcomes. The [generator](compose.py) uses the local five-man WDL tables through the pinned Fathom revision. The scratch verifier then invokes Crownforge move generation on every retained diagram and probes each child. These solvers share the lookup code and tables.

| Black piece | Eligible diagrams | Accepted exercises | Verified successors |
| --- | ---: | ---: | ---: |
| Knight | 16,753,974 | 2,268,380 | 24,783,168 |
| Bishop | 11,516,110 | 1,057,816 | 13,299,124 |
| Rook | 10,146,556 | 624,186 | 11,169,544 |
| Total | 38,416,640 | 3,950,382 | 49,251,836 |

There are **600,090 only wins** and **3,350,292 only draws**. In **105,726** positions the sole solution moves the king. Automatically retreating the attacked unit can lose the game. The [previous count](../lifts/check.json) plus this batch gives **20,618,080 distinct synthetic exercises**. The pawn ranks and side to move separate this family from the other KPP studies. Different reflections count separately. Each diagram is checked for legality, without a historical reachability claim. Rejected boards, successors, repeat searches, game turns and search nodes add zero to this count.

Each [stream](keys.json) is strictly ordered by the first six bytes. A record contains ten bytes in this order.

1. Black unit kind (1 knight, 2 bishop, 3 rook)
2. Left pawn, right pawn, White king, Black king, black unit squares, with a1 at zero
3. Solution origin, solution destination, WDL value (2 draw or 4 win for Black), legal move count

[Sampling](keys.py) took up to 128 smallest digests per piece, outcome and kind of solution. The 1,810 sampled exercises include 658 wins and 1,152 draws. The separate python-chess decoder confirmed all 25,153 legal moves across that sample. Rare classes have extra weight, and these related compositions cannot establish an Elo gain.

## Unassisted decisions

[Counts](comparison.json) are correct first moves. The ordinary tests repeat 1,279 positions at two budgets. The endgame tests repeat the same 1,810 positions with no table access in either playing binary.

| Build | Ordinary 10k | Ordinary 20k | Endgames 4k | Endgames 20k |
| --- | ---: | ---: | ---: | ---: |
| Default | 1,149 | 1,163 | 1,302 | 1,359 |
| Previous combined rook | 1,151 | 1,169 | 1,302 | 1,359 |
| Order | 1,149 | 1,163 | 1,302 | 1,353 |
| Value | 1,147 | 1,168 | 1,304 | 1,356 |
| Both | 1,154 | 1,167 | 1,297 | 1,356 |

**Both** led on the primary comparison. Its 2,321 correct benchmark decisions across the two budgets exceeded the parent by just one. Relative to the parent it gained 12 and lost nine at 10k, then gained 12 and lost 14 at 20k. The [89 forced reference searches](costs.json) each requested 240,000 nodes. The [reference check](review.json) favored the benchmark answer on every change in correctness. At 10k the trial regressed on 06O8q and still missed 06dkb. It solved both at 20k.

Against the previous trial on [exact endgames](outcomes.json), the selected build kept nine additional wins but saved 14 fewer draws at 4k. At 20k it kept two fewer wins and saved one fewer draw. On the 574 exercises requiring a king move, the trial solved 283 at 4k versus 309 for default. At 20k it solved 329 versus 327. On the 700 exercises requiring a quiet piece move it led 520 to 502 at 4k, then trailed 543 to 549 at 20k. This reversal is a reason to examine shallow move ordering further.

Eleven gains and 13 regressions persisted across both budgets. For example, in sample 307, `8/8/2P5/5bK1/1k6/8/7P/8 b - - 0 1`, the trial drew with 1…Bh3 while default chose the losing 1…Bc8. In sample 148, `8/8/8/8/2PKbP2/8/6k1/8 b - - 0 1`, only 1…Kf3 draws. The trial moved the bishop at both budgets. Sample indices start at zero.

The [two motivating positions](early-both.json) show a similar tradeoff. In round 101 the trial played 9.Bd2 at 600k and 2.4M, improving on the earlier check but still missing 9.Bc1. In round 43 it still chose 10.Nd5 at 2.4M where the parent had switched to 10.Be2. These selected failures are useful regression cases.

## All 112 games

The [scheduled matches](MATCH.md) used all remaining offsets in the continuation book with colors reversed. The [results](matches.json) retain every game. Pair counts compare total points in the two games of each opening from the trial’s perspective.

| Opponent and games | Wins | Draws | Losses | Points | Pairs ahead / level / behind |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Native Stockfish 19](escape-external.pgn) | 0 | 0 | 32 | 0/32 | 0 / 0 / 16 |
| [Default Crownforge](escape-default.pgn) | 18 | 10 | 12 | 23/40 | 10 / 5 / 5 |
| [Previous combined rook](escape-parent.pgn) | 15 | 15 | 10 | 22½/40 | 9 / 6 / 5 |

The [external log](escape-external.jsonl) records the single-threaded serial games at 150 ms requested per move on the same logical CPU. Median measured times were 146.01 ms for Crownforge and 153.19 ms for Stockfish. There were 24 and 27 responses respectively at or above twice the request. All 32 ended in checkmate. The [default](escape-default.jsonl) and [parent](escape-parent.jsonl) comparisons used a fixed 12,000 nodes per move. Those internal scores are exploratory and give no reliable Elo estimate.

The [archive across builds](series.json) now has **0 wins, 2 draws and 414 losses** across 208 paired openings. A recount from 28 external PGNs found 396 games requesting 150 ms, 12 requesting 250 ms and eight requesting 350 ms per move. The two earlier draws were by repetition and the fifty-move rule. This combines different trials and time controls. It cannot establish superiority. No offline Torch binary was available.

[Independent replay](replay.json) covered all 15,497 plies, including openings. [Defensive move counts](report.json) show that Crownforge used a quiet escape on 133 of 257 occasions against Stockfish, which used one on 85 of 248 occasions. Different positions and material make the raw percentages descriptive. A move to an unattacked square can still be a mistake.

The [short mate check](tactics.json) covered all 1,507 Crownforge turns after the opening against Stockfish. There was no missed forced mate in one or two moves, and no move allowing mate in one or two where a legal move avoided it within that horizon. At six plies before checkmate, three choices allowed a forced mate in three when a longer defense existed. These were round 210 at ply 70 (…b6 instead of …Be6 or …Bf5), round 213 at ply 92 (…Kg5 instead of …Ke6), and round 214 at ply 108 (…Kh7 instead of …f6). Those alternatives delay mate without proving a draw.

## Failed search reliability check

The [original audit](schedule.py) failed. Two moves had zero nodes and depth zero. The [replay](recovery.py) requires that precise failure, checks for the two recorded events, verifies the game records and explicitly keeps [release eligibility false](reliability.json). It neither replaces the moves nor replays the games with new searches for scoring.

The [deadline test](expired.rs) reproduced both first-legal-move fallbacks by giving the same search code an expired deadline. Each position followed an irreversible move. With the game histories restored and a budget of 12,000, 120,000 or 600,000 nodes, the same trial selected the same alternative at all three budgets. Stockfish also chose that alternative freely at 240,000 nodes. The [separate forced searches](expired.json) below use 240,000 nodes per move and scores from the mover’s point of view.

| Round | Legal moves | Elapsed | Played | Score | Searched alternative | Score |
| --- | ---: | ---: | --- | ---: | --- | ---: |
| 209 | 36 | 335.71 ms | 14.a3 | −179 cp | 14.cxd5 | −32 cp |
| 214 | 32 | 373.31 ms | 17…b3 | −854 cp | 17…Nxf6 | −184 cp |

This reproduces how the engine can choose these moves. The original logs do not establish where the time went or what the final result would have been with a different choice. The next reliability test should measure setup time separately and check the emergency choice with an exhausted budget while preserving the real deadline and node count.

A [recount of the external games](archive.json) includes 14 sets of per-move logs covering 252 games at 150 ms. The remaining 164 games enter the results but have no authenticated timing data in this recount. The [script](archive.py) checks move order against the PGN before attributing elapsed time to each side.

| Engine across logged games | Turns | Median | At least 300 ms | Zero nodes and depth |
| --- | ---: | ---: | ---: | ---: |
| Crownforge | 11,209 | 145.55 ms | 115 | 6 |
| Stockfish | 11,335 | 152.70 ms | 145 | 0 |

Five of the six zero-search moves took at least twice the requested time. The other took 158.36 ms. Four events predate this trial. Timing alone does not identify the cause. Most losses occurred in games with no detected zero-search move, so a fallback fix by itself would leave a large playing strength gap.

## A different move when the clock has expired

This [follow-up](emergency.rs) was developed after the games. It runs only in a scratch copy. It replaces the initial root choice before the first iteration. The original quick check for legal moves deeper in the tree is unchanged. For each legal move the trial estimates material won, including promotion value, minus the opponent's potential gain from exchanges on the destination. Checks, retreats of threatened pieces and captures break ties in that order. The extra work applies at the root even if time remains. Its effect on elapsed time needs a fresh test.

The [native test driver](budget.rs) calls the search with zero milliseconds, requiring a legal one-move suggestion with zero depth and nodes. It also calls the previous first-legal policy directly. All six original choices were reproduced using the recorded boards and the same reversible history as the UCI driver. Every [result](fallback-results.json) is a diagnostic. The reliability requirement still fails on zero-node responses.

| Reused exercise set | Original correct | Trial correct | Newly correct | Newly wrong |
| --- | ---: | ---: | ---: | ---: |
| Ordinary, 1,279 positions | 94 | 517 | 450 | 27 |
| Exact endgames, 1,810 positions | 301 | 778 | 491 | 14 |

In the [six recorded cases](fallback.json), Stockfish evaluated each distinct choice at a requested 240,000 nodes with the game history restored. It favored four trial choices and scored two the same. The new choices include 14.cxd5 and 17…Nxf6 in the two most recent failures. In the two older positions with a forced mate against Crownforge, the mate scores were unchanged. All choices, including the 41 puzzle regressions, are recorded. No new games or unique exercises were added.

The scratch build passed 68 Rust tests and Clippy with warnings denied. At normal budgets the recorded choices matched the combined trial across all 1,279 ordinary exercises at both 10,000 and 20,000 nodes, and on the rook drills at 500 and 4,000 nodes. WebAssembly and native agreed on all 1,279 ordinary positions at 10,000 nodes. Depth-four perft passed. The initial choice now costs more work and no new time-controlled match has tested its effect on reliability.

## Fresh development openings

[256 new synthetic openings](development.pgn) passed the [two-stage screen](book.json) from 742 proposals. Each starts after 16 plies. The 24,000- and 96,000-node checks both required a White evaluation within ±35 cp. The second screen ranged from −33 to +35 cp, with a mean of +2.79 cp. The [audit](book-check.json) checks 512 distinct positions at plies eight and sixteen against seven prior books. Offsets 0–255 in this book are unused. They add zero to the exercise count. Any eventual confirmation of strength will need separate preregistration and independent replication on fresh openings.

## Reproduction

Run at the repository root with the cached locked Rust dependencies, Clippy, the WebAssembly target, matching wasm-bindgen, Python with chess and Syzygy support, Node and GCC. Set `REF`, `CONTROL` and `PARENT` to the documented native Stockfish, unmodified Crownforge and [combined rook](../lifts/README.md) binaries. Set `F` to Fathom at c9c6fef0dddc05d2e242c183acf5833149ab676d and `TB` to the directory of the twelve [pinned WDL files](../passers/syzygy.sha256). Binary digests are machine and toolchain dependent.

To check the archived evidence without replaying an engine match, run the following commands. The match audit requires the pinned reference executable to confirm its identity and settings. The replay must print `Search reliability FAILED`. Its success means the failure and the game ledger were both reproduced.

```bash
set -eo pipefail
export PYTHONDONTWRITEBYTECODE=1
H=engine-core/experiments/escapes
Y=$(mktemp -d)
python3 "$H/decisions.py" --review | cmp - "$H/geometry.json"
python3 "$H/rank.py" "$H" | cmp - "$H/comparison.json"
python3 "$H/revalue.py" "$H" --audit | cmp - "$H/review.json"
python3 "$H/outcomes.py" "$H" "$TB" | cmp - "$H/outcomes.json"
python3 "$H/recovery.py" "$H" "$REF" "$Y/audit"
for f in matches verified series reliability; do cmp "$H/$f.json" "$Y/audit/$f.json"; done
python3 "$H/archive.py" "$REF" | cmp - "$H/archive.json"
python3 "$H/fallback.py" --audit | cmp - "$H/fallback-results.json"
python3 "$H/expired.py" "$H" --audit | cmp - "$H/expired.json"
node "$H/../races/replay.mjs" --escapes | cmp - "$H/replay.json"
node "$H/../races/tactics.mjs" --escapes | cmp - "$H/tactics.json"
python3 "$H/report.py" | cmp - "$H/report.json"
python3 "$H/future.py" "$H" | cmp - "$H/book-check.json"
```

To regenerate the endgames and repeat the screening, keep the variables above. Use an empty scratch folder. A fresh book is only needed to reproduce the next group of openings. No browser code, playing engine or match process loads the offline tables.

```bash
Y=$(mktemp -d)
python3 "$H/compose.py" "$Y" "$F" "$TB" --build
python3 "$H/compose.py" "$Y" "$F" "$TB" --generate
python3 "$H/keys.py" "$Y" "$TB" | cmp - "$H/keys.json"
for m in order value both; do bash "$H/build.sh" "$Y" "$m"; done
python3 "$H/trials.py" "$Y" default "$CONTROL"
python3 "$H/trials.py" "$Y" combined "$PARENT"
for m in order value both; do python3 "$H/trials.py" "$Y" "$m" "$Y/$m-uci"; done
python3 "$H/rank.py" "$Y" > "$Y/comparison.json"
cmp "$Y/comparison.json" "$H/comparison.json"
bash "$H/browser.sh" "$Y"
bash "$H/expired.sh" "$Y"
python3 "$H/expired.py" "$H" "$Y" "$REF" | cmp - "$H/expired.json"
python3 "$H/manifest.py" "$Y" | cmp - "$H/screen.json"
python3 "$H/revalue.py" "$Y" "$REF" | cmp - "$H/costs.json"
python3 "$H/future.py" "$Y/newbook" --generate "$REF"
cmp "$Y/newbook/development.pgn" "$H/development.pgn"
cmp "$Y/newbook/book.json" "$H/book.json"
```

To build the emergency trial after the combined build and check both expired and regular searches, run the following in the same environment. The first command requires a fresh `$Y/emergency` directory path. The regular comparison allows only the executable digest to change.

```bash
bash "$H/emergency.sh" "$Y"
python3 "$H/fallback.py" "$Y" "$REF" | cmp - "$H/fallback.json"
python3 "$H/fallback.py" --audit | cmp - "$H/fallback-results.json"
python3 "$H/../lifts/screen.py" "$Y/emergency/target/release/uci" > "$Y/bench-emergency.json"
python3 - "$H" "$Y" <<'PY'
from pathlib import Path
import sys, json
h,y=map(Path,sys.argv[1:])
expected=json.loads((h/'bench-both.json').read_text())
expected['engine']=json.loads((h/'fallback.json').read_text())['uci']
assert expected == json.loads((y/'bench-emergency.json').read_text())
PY
```
