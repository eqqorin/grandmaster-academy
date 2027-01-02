# Pawn cover for a king in the center

## Earlier decisions

Crownforge lost all 16 games in the [preceding match](../approach/approach-external.pgn). Reviewing only the last moves often finds positions where every defense leads to mate. The [opening review](review.py) instead takes every Crownforge decision from moves 9 through 23. That's 240 turns from eight opening pairs.

For each position, native Stockfish 19 evaluated its own choice and the played move at a requested 48,000 nodes with a fresh search. When the choices matched, the review reused that result. It picked at most one position per game, with the largest apparent drop of at least 50 cp while the unrestricted estimate was still at least −150 cp. Ties went to the earlier turn. The [record](review.json) includes both moves at 480,000 nodes each for all 15 selected cases. The sign reversed in round 108 as Black. In the remaining 14 the reference still preferred the alternative. This is follow-up analysis with estimated scores, with no implication that an alternative wins.

* In round 105 as White, 9.Ng3 scored −104 cp against +5 for 9.O-O. Even at 16 times the original node budget the previous trial played Ng3. The new build castled at all three budgets.
* With colors reversed, 15…O-O scored −182 against −113 for 15…Be6. The change also found Be6 at all three budgets. A flat castling bonus would reward the original mistake.
* In round 106 as White, 20.Rc1 allowed 20…f5. The deeper comparison gave Rc1 −660 and 20.O-O-O −161. Both scores favor Black. The new build found queenside castling at the original 129,152 nodes and at 16 times that amount. At four times the budget it still chose Bc4.

## One change

The default shelter term counts pawn gaps and approaching enemy pawns on the wings. The [builder](build.sh) applies the same calculation on files d and e for a king on the first two relative ranks when the opponent still has both a rook and queen. This uses the existing tapered weights and the same bitboard calculation. No move bonus, preset answer, position recognition or new playing dependency. A new symmetry test covers both colors, missing heavy pieces and intact shelter. There are 62 passing Rust tests. The [native and browser check](parity.txt) matched 1,279 positions at 10,000 nodes and passed perft at depth four.

The [diagnostic retries](responses.json) start from the full histories with cleared search state. The set was selected for previous mistakes and informed the change. It is unsuitable for estimating playing strength.

| Multiple of original nodes | Previous trial matched the alternative | New build matched the alternative |
| --- | ---: | ---: |
| 1 | 0/14 | 4/14 |
| 4 | 5/14 | 6/14 |
| 16 | 5/14 | 7/14 |

The default also matched 0/14 at the original budget. [Verification](verify.py) rebuilds the set from both the PGN and log, checks the scores and plays the recorded variations. The [summary](check.json) also checks the puzzle comparisons.

| Nodes per position | Default | New build | Gained | Lost |
| --- | ---: | ---: | ---: | ---: |
| [10,000](retest-10000.json) | 1,149 | 1,150 | 3 | 2 |
| [20,000](retest-20000.json) | 1,163 | 1,165 | 4 | 2 |

All 1,279 positions at both budgets are retests. The total number of distinct synthetic exercises remains 16,667,618.

### A quiet mate in three

At 20,000 nodes the trial found **47.Kd6** in 0C79A. The default chose 47.Rxg7, which allows 47…Kf8. The [independent proof](mate.py) rules out mate in two and checks all 18 first moves. Only Kd6 forces mate within three moves. The [strategy](mate.json) includes all 11 replies. After 47…Rc2 the line is 48.Rb8+ Rc8 49.Rxc8#. Against 47…Rb2 White must contend with a different defense and 48.Rxb2 allows mate next move against all four replies. The other nine replies allow immediate mate.

### Where the new build regressed

A deeper [comparison of the ten changed positions](costs.json) used 240,000 requested nodes per choice and agreed with the recorded answer in each case. The trial lost 0MioD at 10,000 and 02nDq at 20,000. In 06O8q it chose Nxg6 at both budgets. The reference put that move at +4 cp and Qxg6+ at +699. These are estimated evaluations. Mate scores in the log use a separate 5,000-point convention.

The new [sacrifice regression test](sacrifice.py) requires Qxg6+ at both original budgets and records six higher budgets. The [default](baseline.json) passed but missed the sacrifice at 40,000 through 640,000 before recovering at 1,280,000. The [trial](regression.json) failed the test and first found the move at 320,000, holding it through 1,280,000. More search did not reliably preserve the answer. This test is separate from the Rust suite.

## Paired games

The [pre-match commit](https://github.com/eqqorin/grandmaster-academy/commit/844b2bd682498c07ef1bd747521531e1171c94e1) pinned the candidate, comparison builds, [schedule](MATCH.md) and opening ranges. Both colors were played from each synthetic opening. No games were discarded. See the [manifest and timings](matches.json), [independent replay](replay.json) of 9,475 plies and [report](report.json).

| Opponent | Offsets | Won | Drew | Lost | Pairs ahead / tied / behind |
| --- | --- | ---: | ---: | ---: | --- |
| [Full native Stockfish 19](shelter-external.pgn) | 136–143 | 0 | 0 | 16 | 0 / 0 / 8 |
| [Default Crownforge](shelter-default.pgn) | 144–167 | 21 | 10 | 17 | 6 / 14 / 4 |

Against Stockfish both engines used the same logical CPU, one thread each and 150 ms requested per move. Stockfish ran at maximum skill with the full network and no strength limit. Measured median response times, including overhead, were 145.59 ms for Crownforge and 152.70 ms for Stockfish. Seven and eleven respective responses took at least 300 ms. All games ended in checkmate. Across 725 Crownforge decisions the [short-mate review](tactics.json) found no available mate in one or two and no avoidable concessions of mate within two. At one six-ply checkpoint a different move could have delayed mate beyond three.

Against default the score was 26/48 at 12,000 nodes per move. Five of 24 pairs had identical move lists. The trial castled after the book in 34 games and the control in 27. The trial had a central king subject to a nonzero additional gap or storm term on 173 of its turns, compared with 431 such turns for default when applying the same criterion retrospectively. The counts describe played positions, including repeated positions. They do not establish why the score changed. Only ten pairs differed in score and the result remains inconclusive.

The [series](series.json) through this point covers **368 verified games against full native Stockfish 19, with 0 wins, 2 draws and 366 losses** across research builds and budgets. Older games without full manifests remain separate. Leave the live engine and default build unchanged. Offsets 168–255 remain available.

## Reproduction

From the repository root with Python, chess 1.11.2 and Node, verify the records without rerunning games. For the original UCI comparisons use the pinned native executables from [screen.json](screen.json) and [the previous screen](../approach/screen.json). The rebuild requires Rust, offline Cargo dependencies, the wasm32-unknown-unknown target and wasm-bindgen 0.2.100. Native binary hashes can depend on the host.

```bash
set -euo pipefail
T=engine-core/experiments/shelter
Z=$(mktemp -d)
python3 -B "$T/verify.py" | cmp - "$T/check.json"
python3 -B "$T/mate.py" | cmp - "$T/mate.json"
node "$T/../races/replay.mjs" --shelter | cmp - "$T/replay.json"
node "$T/../races/tactics.mjs" --shelter | cmp - "$T/tactics.json"
python3 -B "$T/report.py" | cmp - "$T/report.json"

# REFERENCE is the original full native opponent, CONTROL the unmodified build.
# REPLY is the trial binary from the approach experiment.
export CONTROL
bash "$T/build.sh" "$Z"
for n in 10000 20000; do cmp "$Z/retest-$n.json" "$T/retest-$n.json"; done
python3 -B "$T/review.py" "$REFERENCE" "$REPLY" "$CONTROL" | cmp - "$T/review.json"
python3 -B "$T/retry.py" "$T/review.json" "$Z/shelter-uci" | cmp - "$T/responses.json"
python3 -B "$T/sacrifice.py" "$CONTROL" | cmp - "$T/baseline.json"
# Record the known failure. Omit --record when testing future candidates.
python3 -B "$T/sacrifice.py" "$Z/shelter-uci" --record | cmp - "$T/regression.json"
python3 -B "$T/costs.py" "$REFERENCE" | cmp - "$T/costs.json"
python3 -B "$T/match.py" "$T" "$REFERENCE" --audit "$Z/audit"
for f in matches series verified; do cmp "$T/$f.json" "$Z/audit/$f.json"; done
```
