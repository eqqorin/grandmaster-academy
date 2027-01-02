# Rook against pawn

The experimental evaluation raised the score on one difficult type of
king move from 19 to 33 correct out of 128. It also missed more winning
captures on the older sample. **Keep this out of production.** The direct
parent comparison was even, one timed decision failed the reliability
check and Stockfish 19 won all 24 games.

## Paired games

The [plan](PLAN.md) predates the fit. The [schedule](MATCH.md) fixed
the four binary hashes and all opening pairs before play. Both colors
played from each opening after 16 plies. The external series requested
150 ms per move on CPU 6 with one search thread per side. Native
Stockfish 19 used Skill Level 20, strength limiting off, its full
network and no pondering. Both internal opponents received the same
12,000 nodes per turn as the trial.

| Opponent and PGN | Wins | Draws | Losses | Score | Pairs won / tied / lost | Pair sign test |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Native Stockfish 19](rookrace-external.pgn) | 0 | 0 | 24 | 0/24 | 0 / 0 / 12 | 0.00049 |
| [Standard Crownforge](rookrace-default.pgn) | 19 | 9 | 12 | 23½/40 | 10 / 5 / 5 | 0.302 |
| [Defensive parent](rookrace-parent.pgn) | 16 | 8 | 16 | 20/40 | 0 / 20 / 0 | 1 |

The [two-sided tests](paired.json) count the direction of non-tied
pairs. Only the parent comparison isolates this evaluation. In 19 of
those 20 pairs, switching sides produced identical move lists. The
[board audit](coverage.json) found zero turns in the four-piece ending
across all 104 games. The search may still have considered it in a
variation. The two internal tests provide little evidence about its
practical value.

The [manifests](matches.json) bind all three PGNs and per-move logs.
An [independent replay](replay.json) checked 15,050 plies. Every
external loss ended in checkmate. A separate [recount](all-external.json)
of 33 development series verifies **0 wins, 2 draws and 534 losses**
over 268 distinct, color-reversed openings. The series span multiple
Crownforge versions and two native Stockfish 19 binaries. Requests were
150 ms for 516 games, 250 ms for 12 and 350 ms for eight. The
[64 earlier games](../continuation/legacy.json) with incomplete evidence
stay outside the count. This is a development history. There is no
single-build rating or superiority result. No authorized offline Torch
binary was available.

## Reliability and late tactics

In the [current series](series.json) median elapsed times were 145.39 ms
for Crownforge and 153.06 ms for Stockfish. There were 20 and 22
responses respectively at 300 ms or longer. One Crownforge result,
19.Rxb7 as White in round 193, reported zero nodes and depth after
375.36 ms. Across the [372 games with move logs](cumulative.json),
14 of 16,250 Crownforge decisions reported no search. We cannot assign
the delay to a particular stage from these logs.

[Rechecking](delay.json) the stalled move at 12,000, 150,000, 600,000
and 2,400,000 nodes gave the same Rxb7 all four times. At 2.4 million
nodes Stockfish chose 19.Ra1. Searching the two choices separately at
the same budget gave −234 cp for Ra1 and −281 for Rxb7 from White's
perspective. This is weak evidence for attributing the loss to the delay.

The [short mate search](tactics.json) found no mate in one or two for
Crownforge in 924 turns. It also found no turn that allowed a mate in
one or two with a move available to avoid that horizon. At six plies
from the end, three games had moves that avoided mate within three.
We checked [every legal choice](last.json) there with 240,000 reference
nodes requested per move. The strongest estimates were as follows.

| Round | Crownforge played | Alternative | Reference after the alternative |
| --- | --- | --- | --- |
| 193 | 41...c4 | 41...Bd8 | White mates in five |
| 195 | 29.Bd3 | 29.Rc5 | White −1,007 cp |
| 198 | 40...Kf4 | 40...g6, fxg4, Kh6 or Kg6 | White mates in four |

The estimates beyond three moves are engine predictions. The exhaustive
short check alone does not establish a saving line. Repeating each
search at its original reported node count reproduced all three moves.

## Earlier decisions under deeper search

We [reviewed](decisions.json) the first ten trial decisions from every
external game after the opening. At 24,000 nodes we compared each
played move with an unrestricted Stockfish choice, keeping the largest
estimated gap in each game. We then allowed Stockfish 240,000 nodes
for a new unrestricted choice and separately for each distinct move,
including Crownforge's deeper choices. A gap below zero means the forced
search scored that move higher than the unrestricted choice.

| Crownforge budget | Scored higher / equal / lower than played | Matched reference choice | At least 100 cp behind |
| --- | ---: | ---: | ---: |
| Original game | — | 0 | 12 |
| 150,000 nodes | 7 / 17 / 0 | 4 | 9 |
| 600,000 nodes | 13 / 10 / 1 | 6 | 7 |
| 2,400,000 nodes | 14 / 9 / 1 | 8 | 6 |

The [24 selected positions](shortfalls.json) overrepresent apparent
mistakes. Selection and scoring both used the same reference engine.
These are diagnostic results. They do not predict a match score.

In round 201 as Black the original 13...Ndxe5 gave way to 13...Rad8
at 150,000 nodes and then 13...b4 at both higher budgets. The 240,000-node
reference comparison scored those moves at −296, −104 and −53 cp
respectively for Black.

A [deeper recheck](recheck.json) gave Stockfish 2.4 million nodes for a
fresh choice and again for each candidate on all six remaining large
disagreements. Five [gaps](confirmed.json) stayed above a pawn.

| Round | Game move | Trial at 2.4M | Reference | Trial deficit at 2.4M |
| --- | --- | --- | --- | ---: |
| 195 | 13.Nc4 | Nc4 | Bc4 | 84 cp |
| 197 | 17.Bf3 | Bf3 | Bxc6 | 113 cp |
| 198 | 13.Re1 | Qe2 | Nxe5 | 153 cp |
| 199 | 9.Nxe4 | Bg3 | Bxe7 | 107 cp |
| 202 | 11...Ng5 | Ng5 | O-O | 238 cp |
| 203 | 14...Qg4 | Qg4 | Qa6 | 623 cp |

In round 202 all four Crownforge attempts chose Ng5. The deeper forced
scores for Black were −285 cp for Ng5 and −47 for castling. In round 199,
the longer search moved away from a reasonable move. The original Nxe4
was just 22 cp behind Bxe7. These are useful targets for testing king
safety and exchanges. In round 203 even the preferred defense scored
−514 cp. None of these results demonstrates a missed win.

## From the last capture to the preceding move

After replaying the [earlier lines](observations.json) to their actual
endpoints, 85 of 98 missed king wins ended in drawn rook-versus-pawn
positions. The [original plan](PLAN.md) counted 86. One preliminary line
stopped before promotion when the new material lacked a local table.
All 98 root scores were above +200 cp. The correction changes no
training split, test selection or schedule.

The earlier study identified a recurring evaluation error. In positions
where the defending king needed to join the fight, the engine could take
a pawn and reach an ending it valued as winning. The lone surviving pawn
and its king could draw. The [regression](regression.rs) reproduces one of
these mistakes from the [previous sample](../pawnnet/keys.json), index 1362.
Black has a rook on d8, king on g2 and faces White's king on a6 and pawns
on b4 and e5. Only 1...Kf3 wins. The parent played 1...Ra8+ at 120,000
nodes. Its line continued 2.Kb7 Re8 3.b5 Rxe5 4.b6 Re2 5.Ka6.

The [old static score](metrics.json) at the end of that line was +382 cp
for Black in a drawn position. The new value is +96. The regression failed
before the change and passed after it. That correction alone did not solve
this example consistently. The new search found 1...Kf3 at 4,000 nodes
and switched to 1...Rd4 at both higher budgets.

### Implementation and limits

The trial starts from the defensive build in [Dispatch](../dispatch/README.md).
The only change to play is a [search evaluation](conversion.rs) for a
lone rook against one opposing pawn. [Features](geometry.rs) describe
king distances, pawn tempo and promotion, rook lines, contact with the
pawn and attacks on the rook. Canonicalization puts the pawn on files
a–d, advancing toward rank eight. Inference uses a fixed array, an
[integer tree](tree.rs) with 512 leaves and at most 16 decisions. A
terminal row stores 440 times the estimated difference between win and
loss probabilities for the rook side, rounded to centipawns. Blend three
parts estimate with one part classical score. Both remain from the side
to move during search.

This is a heuristic. The tree has no position index, exact WDL data,
external dependencies or authority to stop search. All tablebase probes
were offline labeling and verification steps. No opponent code was added
to Crownforge. The public build, coaching breakdown and site are unchanged.

### Four-piece evaluation

The [generator](labels.rs) tries twelve distinct rook squares with an odd
stride from a deterministic starting point for each pawn and king group.
It rejects overlaps, adjacent kings and positions with a king in check.
Both sides to move for each accepted diagram go in the same fold. The
integer mix of the canonical pawn and both king squares selects a bucket
modulo ten. The [fit](training.json) uses buckets 2–9, validates on 1 and
tests on 0. All positions in this learning set are separate from the
count of synthetic puzzles.

| Split | King and pawn groups | Positions | Parent MAE | Trial MAE |
| --- | ---: | ---: | ---: | ---: |
| Train | 65,484 | 1,183,530 | — | — |
| Validation | 8,160 | 147,498 | 151.84 | 46.81 |
| Test | 8,020 | 144,872 | 150.55 | 46.54 |

The targets are fixed at −440, 0 or +440 cp for a loss, draw or win.
Their scale is a modeling choice. The error decrease estimates agreement
on that scale and is not an Elo gain. On 17,627 drawn test positions the
mean absolute error fell from 378.84 to 125.57 cp. Across the whole test
split 137,337 positions improved and 5,487 worsened. A separate Python
tablebase reader checked 5,852 labels, including reflections and color
swaps. The [compiled adjustment](checks.json) agreed with the independently
computed integer prediction for all 292,370 validation and test rows.

The first fit produced the integer tree and scores but its JSON writer
rejected an integer type from NumPy. The fixed emitter converts the two
sizes to Python integers. A repeat fit produced byte-identical tree and
prediction files. No hyperparameters changed.

## New endgame research

[Generation](wide.py) screened 54,954,568 legal five-piece diagrams with
Black to move. The black knight, bishop or rook starts unattacked. White's
two pawns are at least five files apart on ranks two to six, with at least
one on rank four or below. Neither king is in check. Require three or
more legal choices and exactly one winning move or one draw when every
other move loses. Exclude conditional outcomes. The diagrams are legal
positions without an assertion that every game history was reconstructed.

| Black piece | Unique puzzles | Legal moves verified |
| --- | ---: | ---: |
| Knight | 1,321,950 | 13,640,242 |
| Bishop | 918,216 | 12,001,386 |
| Rook | 689,138 | 11,974,814 |
| **Total** | **2,929,304** | **37,616,442** |

[Move masks](masks.json) verify each origin, destination and result
between the Fathom root moves and a separate Crownforge generator
probing the same tables after each move. The [manifest](keys.json)
contains 690,658 only wins and 2,238,646 only draws. Each stream is
strictly ordered by piece and squares. File spacing excludes the
[adjacent](../levers/keys.json) and [two-to-four-file](../pawnnet/keys.json)
sets. The attacked-piece set and other prior families differ by attacks,
side, material or ranks. As before, file reflections count as separate
positions. The new cumulative count is **25,784,448 distinct synthetic
exercises**. Training rows, search nodes, openings and repeated attempts
add zero to that total.

### Emergency choices on all 2,929,304 puzzles

We also ran the [unsearched move comparison](unsearched.json) over
every retained position. With zero search budget the older first-legal
rule chose 324,797 correct moves. The existing emergency policy chose
1,359,192, including 289,182 only wins and 1,070,010 only draws. It
gained 1,066,673 answers and lost 32,278. The [scanner](../dispatch/grid.rs)
never gives the solution to the move selector. Both choices must be
legal. The separate zero-budget driver agreed on the full 1,720-position
sample. These are two fallback rules and neither runs the new tree.
The selected subset below receives genuine search.

### Blind move selection

An independent Python Syzygy check verified all legal choices on a
deterministic 1,720-position sample. The sample takes up to 128 positions
per piece, outcome and solution type by lowest hash. These are stratified
results, not a forecast of performance over all endings. All 1,298 non-rook
controls returned identical moves, node counts and depths at 20,000 nodes.
The playing engines did not have access to the tables.

Each cell below gives correct answers for the parent followed by the
trial out of 128 positions where exactly one move wins. The 38 rook
positions with only a draw appear separately in the [full results](wide.json).

| Key required | 4,000 nodes | 20,000 nodes | 120,000 nodes |
| --- | ---: | ---: | ---: |
| Rook capture | 124 → 128 | 127 → 128 | 128 → 128 |
| King move | 19 → 30 | **19 → 33** | 26 → 45 |
| Non-capturing rook move | 69 → 90 | 90 → 97 | 106 → 102 |

The [prespecified comparison](PLAN.md) gained 17 king moves and lost
three at 20,000 nodes. The exact two-sided sign test over the 20
discordant positions gives p = 0.00258. All 128 positions are distinct
even under file reflection. This supports an improvement on this
specific puzzle task. The trial still missed 95 of the 128 at that
budget. No inference about overall playing strength follows.

Across all 422 new rook positions the totals were 241 → 276, 268 → 290
and 298 → 311 at the three respective budgets. The [outcome check](observations.json)
at the middle budget found 236 → 258 wins preserved out of 384. Both
engines held 32 of 38 draws. At the largest budget the parent held all
38 draws and the trial held 36. No move from a winning position led
directly to a loss in either rook sample.

The [older diagnostic sample](old.json) exposed the following tradeoff
on puzzles with more closely spaced pawns.

| Key required | 4,000 nodes | 20,000 nodes | 120,000 nodes |
| --- | ---: | ---: | ---: |
| Rook capture | 123 → 116 | 127 → 118 | 127 → 119 |
| King move | 24 → 41 | 29 → 37 | 30 → 50 |
| Non-capturing rook move | 52 → 85 | 76 → 93 | 92 → 97 |

All 76 Rust tests and Clippy passed. [Browser parity](parity.txt) covered
1,279 positions and depth-four perft. The [ordinary benchmark](changes.json)
was unchanged at 1,154 and 1,167 correct out of 1,279 at 10,000 and
20,000 nodes. The earlier 80 rook drills were unchanged at 12 and 80
correct at 500 and 4,000 nodes. One already incorrect ordinary answer
changed to another incorrect move.

## Separate speed pilot

Reducing the number of instructions in check detection and sliding
move generation might help in timed play. The [pilot](lanes.py) uses
the defensive parent without the rook evaluation. Its [attack routine](lanes.rs)
combines opposite rays. A subtraction identifies the interval from the
nearest lower blocker to the nearest higher one, inclusive. A final
mask removes the squares off that line. This uses the same precomputed
rays, works on native and WebAssembly targets and needs no additional
lookup table.

The [exhaustive test](blockers.json) compared the original routine, the
proposed routine and a simple square-by-square walk on 1,048,576 rook
and 71,168 bishop occupancies. Every other square was tested both full
and empty. Combined queen attacks also matched the walk on those
boards. These mask checks do not count as puzzles. Clippy, 72 Rust tests,
1,279 browser comparisons and depth-four perft passed.

The [native comparison](speed.json) used the fifth Crownforge decision in
each of the 24 games, including all previous moves. Both programs ran
one at a time on CPU 6 and received 100,000 nodes on every request.
The second pass reversed program order on each board. All 96 results
matched their counterparts on move, score, line, depth and nodes.

| Metric | Defensive parent | Pilot | Reduction |
| --- | ---: | ---: | ---: |
| Aggregate process CPU time | 11.340 s | 10.273 s | 9.4% |
| Aggregate elapsed time reported by the search worker | 12.426 s | 11.098 s | 10.7% |

The [timing summary](throughput.json) records 4.8 million nodes per build.
The pilot used less CPU on 17 of 24 boards, with a median reduction of
6.7% over paired boards. The small sample and machine-specific timing
limit the result. This pilot was built after the games. The [separate match plan](lanes/MATCH.md) reserves the first 12 fresh
openings for this build. It does not change the published engine.

## Fresh development openings

The [new book](development.pgn) was created after the timed series.
Of 782 synthetic attempts, 256 passed both evaluation screens within
±35 cp and the collision checks. All [512 positions](book-check.json)
after eight and sixteen plies are distinct and differ from the same
checkpoints in eight earlier books. The [generation record](book.json)
retains the seed, teacher, scores and search lines. These positions
are for later development only. Begin at offset 0. Offset 244 in the
current ledger refers to the earlier Escapes book.

## Reproduction

Use the repository root with a populated offline Cargo cache, Rust 1.101,
Clippy, wasm32-unknown-unknown, wasm-bindgen 0.2.100, GCC, Node and
Python 3.12 with chess 1.11.2, NumPy 2.3.5 and scikit-learn 1.8.0.
Follow [Dispatch](../dispatch/README.md) through the defensive build.
Set `W` to its scratch directory, `CONTROL` to standard Crownforge and
`REF` to the pinned native Stockfish 19. The [schedule](MATCH.md) gives
the expected binary hashes. Set `F` to the existing Fathom checkout and
`TB` to the Syzygy folder from [Levers](../levers/README.md). The checker
verifies Fathom and all table files and expects the historical engine
source in local Git. Artifact hashes can depend on compiler, CPU and
numerical libraries.

### Offline generation and fit

```bash
set -euo pipefail
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2 PYTHONDONTWRITEBYTECODE=1
export OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1
unset CARGO_TARGET_DIR GMA_NNUE_FILE GMA_RESIDUAL_FILE RUSTFLAGS
P=engine-core/experiments/rookrace
D=engine-core/data/rookrace
mkdir "$D"
for step in --build --generate; do
  python3 "$P/wide.py" "$D/wide" "$F" "$TB" "$step"
done
python3 "$P/wide.py" "$D/wide" "$F" "$TB" --audit | cmp - "$P/keys.json"
python3 "$P/../levers/legals.py" "$D/wide" "$F" "$TB" "$D/masks" "$P/keys.json" | cmp - "$P/masks.json"
rustc --edition=2021 -O -D warnings "$P/labels.rs" -L native="$D/wide/check" \
  -l static=reprobe -o "$D/labels"
SYZYGY_DIR="$TB" "$D/labels" > "$D/teacher.bin"
python3 "$P/train.py" "$D" | cmp - "$P/training.json"
cmp "$P/tree.rs" "$D/tree.rs"
```

For the emergency comparison set `Y` to the scratch directory from
[Escapes](../escapes/README.md). Use the [Dispatch](../dispatch/grid.sh)
grid build and the earlier budget driver.

```bash
python3 "$P/unsearched.py" "$D/wide" "$D/fallback" \
  "$W/grid/target/release/scan" "$Y/emergency/target/release/budget" | cmp - "$P/unsearched.json"
```

### Build and tests

```bash
parent="$W/defending"
RUSTFLAGS='-C target-cpu=native' cargo build --locked --release \
  --manifest-path "$parent/Cargo.toml" --bin eval_probe
bash "$P/build.sh" "$parent" "$D" > "$D/build.log" 2>&1
base="$parent/target/release/uci"
trial="$D/trial/target/release/uci"
python3 "$P/validate.py" "$D" "$parent/target/release/eval_probe" \
  "$D/trial/target/release/eval_probe" "$TB" | cmp - "$P/metrics.json"
python3 "$P/verify.py" "$D" | cmp - "$P/checks.json"
bash "$P/parity.sh" "$D" trial
python3 "$P/../lifts/screen.py" "$trial" | cmp - "$P/bench.json"
for family in old wide; do
  python3 "$P/puzzles.py" "$family" "$base" | cmp - "$P/$family-parent.json"
  python3 "$P/puzzles.py" "$family" "$trial" | cmp - "$P/$family-trial.json"
  python3 "$P/puzzles.py" "$family" --audit | cmp - "$P/$family.json"
done
python3 "$P/freeze.py" "$D/trial/wasmcheck/wasm/gma_engine_bg.wasm" | cmp - "$P/screen.json"
python3 "$P/run.py" --check "$REF"
```

To reproduce the corrected count, set `prev` to the earlier
[Pawnnet](../pawnnet/README.md) trial binary. Its digest and the
resulting search lines must match the original records.

```bash
python3 "$P/observations.py" --generate "$prev" "$D/previous.jsonl"
python3 "$P/observations.py" "$D/previous.jsonl" "$TB" | cmp - "$P/observations.json"
```

### Replay without scheduling more games

```bash
status=0
python3 "$P/run.py" --audit "$P" "$REF" "$D/audit" || status=$?
test "$status" = 0 || test "$status" = 2
for report in matches paired verified series cumulative; do
  cmp "$D/audit/$report.json" "$P/$report.json"
done
python3 "$P/coverage.py" "$P" | cmp - "$P/coverage.json"
python3 "$P/delay.py" "$P" --audit | cmp - "$P/delay.json"
python3 "$P/last.py" --audit | cmp - "$P/last.json"
python3 "$P/opening.py" --audit | cmp - "$P/shortfalls.json"
python3 "$P/confirm.py" --audit | cmp - "$P/confirmed.json"
python3 "$P/history.py" "$REF" | cmp - "$P/all-external.json"
node "$P/../races/replay.mjs" --rookrace | cmp - "$P/replay.json"
node "$P/../races/tactics.mjs" --rookrace | cmp - "$P/tactics.json"
python3 "$P/openings.py" "$P" --audit | cmp - "$P/book-check.json"
```

To repeat the postgame searches, use the same one-thread engines.

```bash
python3 "$P/delay.py" "$P" "$trial" "$REF" | cmp - "$P/delay.json"
python3 "$P/last.py" "$trial" "$REF" | cmp - "$P/last.json"
python3 "$P/opening.py" "$trial" "$REF" | cmp - "$P/decisions.json"
python3 "$P/confirm.py" "$REF" | cmp - "$P/recheck.json"
```

The audit writes the results before returning status 2 on a failed
reliability check. The original play command was
`python3 "$P/run.py" --play "$D/games" "$REF" "$CONTROL" "$trial" "$base"`.
Timing varies. Never pool a repeat on these openings as fresh games.
To regenerate the future book in a new directory, use
`python3 "$P/openings.py" "$D/book" "$REF"`.


### Separate move generation check

These commands run the isolated pilot on Linux, using a single logical
CPU for the timed part. The raw elapsed times will differ across runs.

```bash
python3 "$P/probe_lanes.py" "$parent" "$D/blocker-test" | cmp - "$P/blockers.json"
mkdir "$D/lanes"
bash "$P/lanes.sh" "$parent" "$D/lanes" > "$D/lanes/build.log" 2>&1
taskset -c 6 python3 "$P/speed.py" "$base" "$D/lanes" > "$D/speed.json"
python3 "$P/speed.py" --audit | cmp - "$P/throughput.json"
```
