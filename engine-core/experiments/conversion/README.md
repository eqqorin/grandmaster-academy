# Crownforge game history and evaluation trials

[Build 367](https://github.com/eqqorin/grandmaster-academy/pull/284)
· [Plan and follow-ups](PLAN.md)
· [Reproduce](commands.md)
· [Deployed files](production.sha256)
· [Drawn game and other 150 ms games](history-external.pgn)

## What changed on the website

A position from the real game used to be worth a draw on the first
return. Crownforge now checks whether it had already been seen twice.
For example, start from White Kf6 and Qg6 against Black Kh8. After
1.Qf5 Kg8 2.Qg6+, both 2...Kf8 3.Qf7# and 2...Kh8 3.Qg7# lose.
Build 366 scored 2...Kh8 as a draw. Build 367 sees the forced mate.
If White repeats the queen maneuver once more, 4...Kh8 really does
return the game to its starting position for the third time. Build
367 finds the saving move and stops once the draw is on the board.

The fix compacts the actual game's position keys in place, once
per request. It leaves room for the candidate variation and keeps
the early cutoff for loops explored within it. The full original
history is still available to the book and style code before the
search starts. The null-move search still ignores prior positions.
Single-line analysis and Multi-PV agree on the regression. The new
pressure terms are excluded from the website.

### Controlled testing

[Generate the test histories](cycles.py) from the
[previously enumerated two-pawn positions](../twopawns/unique.json).
A reversible sequence of king moves can return to an earlier position.
For the attacking side the return is the only win. For the defender
it loses, while a different move draws. The generator checked the
legal moves and the outcomes of all alternatives against offline
Syzygy. It balanced White and Black attackers and defenders equally,
excluded reflected duplicates and verified each third occurrence
independently with python-chess.

| Test on 1,024 histories | Build 366 | Build 367 |
| --- | ---: | ---: |
| Correct move on second visit, depth 1 | 481 | 1,024 |
| Correct move on second visit, depth 4 | 520 | 1,024 |
| Correct move on second visit, depth 8 | 552 | 1,024 |
| Correct draw score with a third visit available, each depth | 1,024 | 1,024 |
| Stops on drawn root, each depth | 0 | 1,024 |

The [browser comparison](cycles.json) uses the same cases at each
depth. A correct move can still have a wrong score. In particular,
366 scored every sole attacking win as a draw. This sample tests a
specific failure mechanism. It does not measure overall game strength
and adds no new puzzles to the historical count.

Both builds solved the same 1,149 of 1,279 [ordinary tactical
positions](tactics.json) at 10,000 nodes. Candidate native and WASM
results [matched](parity.log) on all 1,279 positions. The 3,072
one-pawn and 3,072 two-pawn searches without repetition preserved
the previous results. The website checks included 71 Rust tests,
Clippy with warnings denied, 38 JS tests, [browser layouts](browser.log),
[worker fallback](smp.log) and a cached [upgrade and offline
replay](upgrade.jsonl). The two WASM files total 404,722 gzip bytes
under the repository asset check, up 1,763 bytes.

## What happened in the draw

In round 34 Crownforge played Black. After 21...Qh6 and 22...Qh3+
it checked from h2 and h3 until 27...Qh2+ repeated the same position
a third time. The recorded minimum search depths were five for
Crownforge and nine for Stockfish. [Replaying the decisions](draw.json)
at the original node counts with the same history reproduced all
19 moves after the eight-move opening. Both versions chose exactly
the same moves. This draw cannot be attributed to the fix.

A [separate review](review-draw.json) checked all 19 decisions and
searched selected alternatives more deeply. It found no clear missed
win. Black's 19...Bd5 scored −38 centipawns against +19 for 19...Bg4.
For the final check the deeper comparison scored 27...Qh2+ at zero,
27...c6 at −508 and 27...Rxe7 at −547. The scores are finite estimates
from Black's perspective. At twice the clock allowance Stockfish won
both [rematches](history-repeat.pgn). These games are reported separately.

## Where the evaluation trial helped and hurt

The [patch](pressure.patch) counts attacks and multiple attacks. It
rewards attacks on inadequately defended pieces, vulnerable squares
near the enemy king and advanced passed pawns with a safe push. These
experimental terms are separate from the trainer's linear coefficients.

The [earlier five mistakes](mistakes.json) came from real searches
on synthetic games. At the original budgets, three moves improved
and two were unchanged. The biggest switch was 20.Kd2 to 20.Kf2 in
round 252, with an estimated gain of 444 centipawns. The trial chose
20.Kd1 at ten times the budget. Searching the positions after Kd2 and
Kf2 separately still favored Kd2 in the trial. The result is unstable
and the underlying evaluation error remains open.

At 10,000 nodes the trial found 20 previously missed tactical moves
and dropped 13 others, reaching 1,156/1,279. The [forced comparison](changes.json)
used 200,000 reference nodes per move and favored the recorded answer
in all 33 cases. For example, the trial found Qf3 in 0A5s6 but played
Qxe6+ in 0AaTE where Rb8 was much stronger. At 80,000 nodes the
baseline got 24/33 of these selected positions right and the trial
got 28/33. This subset was selected by disagreement.

## First differences

For each color-reversed pair in the initial internal matches,
[the comparison](compare.py) follows the identical history until
the first disagreement, then reproduces both moves at 12,000 nodes.
It evaluates both moves at 100,000 reference nodes each. The five
largest positive and five largest negative differences were rechecked
at 600,000 nodes per move. Mate scores in these diagnostic logs use a
5,000-point convention. The results are estimates on selected moves.

For [build 367 versus build 366](history-comparison.json), one pair
had identical moves. In the other 31 the reference favored 367 on
15 first differences and 366 on 15, with one tie. The median difference
was zero.

For [the first pressure trial](pressure-comparison.json), all 64
pairs diverged. The reference preferred the new move in 37 and the
baseline in 27. The median difference was +6 centipawns.

[Reviewing the two games from move one](openings.json) identified
early mistakes that remain useful test cases. The deeper reference
comparison gave 7.b4 a 73-centipawn advantage over 7.Qd5 as White.
As Black, 12...Nf6 scored 134 centipawns higher than 12...Nf4, though
Black was already losing. These differences use separate forced
searches of about a million nodes each, from the moving side.

## Deeper tactical tests

At [20,000 nodes](deeper-bank.json) the full patch applied to build
367 got 1,166/1,279 versus 1,163 for the release. There were 13 gains
and ten losses. Seven gains and two losses recurred across the two
budgets. We [tested every combination](isolate.json) of the three
new scoring terms. On both persistent misses, 0232z and 0AaTE, all
four combinations with the attacked-piece term missed the move.
All four without it found the move. This held at 10,000, 20,000 and
40,000 nodes. At 80,000 nodes and above all eight combinations
solved both positions.

[Removing the nine-centipawn reward for attacking weak pawns](revised.patch)
recovered both missed moves at both budgets. This revision scored
[1,154/1,279 at 10,000 nodes](revised-10k.json) and
[1,172/1,279 at 20,000 nodes](revised-20k.json). The respective
changes against build 367 were +16/−11 and +17/−8. Six gains and
one loss, 00WoW, occurred at both budgets. The sacrifice in 06O8q
still regressed at 20,000 nodes. [Repeating the five game tests](revised-mistakes.json)
showed that the revision picked Kd1 at both budgets on the critical
king move. These regressions and the missing trainer integration
keep both evaluation variants in research.

## Game results

Each internal pair used the same synthetic opening twice, swapping
colors. The pair counts compare the candidate's combined points to
one. The two-sided exact sign test excludes tied pairs. Its p values
are unadjusted for multiple comparisons. We preserved the separate
samples because we tried related changes and different budgets.

| Candidate vs control | Nodes per move | Wins | Draws | Losses | Pairs ahead / tied / behind | p |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [367 vs 366](history-parent.pgn) | 12,000 | 25 | 16 | 23 | 6 / 20 / 6 | 1.000 |
| [Pressure on 366 vs 366](pressure-parent.pgn) | 12,000 | 51 | 41 | 36 | 26 / 21 / 17 | 0.222 |
| [Same trial on fresh openings](pressure-check.pgn) | 12,000 | 54 | 38 | 36 | 29 / 20 / 15 | 0.049 |
| [Pressure on 367 vs 367](combined-parent.pgn) | 24,000 | 38 | 35 | 23 | 22 / 17 / 9 | 0.029 |
| [Revised pressure vs 367](revised-parent.pgn) | 12,000 | 47 | 39 | 42 | 21 / 25 / 18 | 0.749 |

The repetition correction is supported by the rules tests. The
internal games do not show a clear strength difference between
the two website builds. The original pressure terms led in each
internal comparison but introduced specific tactical errors. The
revision gave up much of the apparent advantage. None of these
trials establishes a rating or superiority over another engine.

### Full-strength Stockfish 19

The native reference used Skill Level 20, UCI_LimitStrength false,
one thread, its full network and no pondering. Both engines ran on
the same CPU for a pair and received equal requested time per move.
The offline reference and all research data stay outside the site.

| Crownforge | ms per move | Wins | Draws | Losses |
| --- | ---: | ---: | ---: | ---: |
| [367](history-external.pgn) | 150 | 0 | 1 | 15 |
| [367, fresh openings](history-fresh.pgn) | 250 | 0 | 0 | 24 |
| [367, selected rematch](history-repeat.pgn) | 300 | 0 | 0 | 2 |
| [367, standard start](start.pgn) | 1,000 | 0 | 0 | 2 |
| [Pressure on 366](pressure-external.pgn) | 150 | 0 | 0 | 16 |
| [Pressure on 367](combined-external.pgn) | 200 | 0 | 0 | 16 |
| [Revised pressure](revised-external.pgn) | 150 | 0 | 1 | 7 |
| [Revised pressure, selected rematch](revised-repeat.pgn) | 300 | 0 | 0 | 2 |

The website release scored 0 wins, 1 draw and 43 losses. Across all
versions there were 0 wins, 2 draws and 84 losses. The unequal search
budgets across series and two selected rematches make this a record
of outcomes, unsuitable for estimating a rating. The two draws were
as Black at 150 ms. Stockfish won all four games on those openings
at 300 ms.

The [complete record](results.json) covers 544 internal games and
86 against Stockfish. Each match has PGN, raw per-move data, hashes,
a Python verification and a second replay using the site's chess.js
rules. See [main schedule](verified.json), [deeper trial](deeper-verified.json)
and [standard start](standard.json). All 192 development, 56 deeper
and 64 retest openings have now been used. Exclude all three books
from future independent tests.

### Timing and the one fallback

The test runner allowed both engines to finish a move. It awarded
no points for a timeout. Elapsed wall time includes scheduling and
protocol overhead. In the Stockfish games, 28 of 4,168 Crownforge
calls and 33 of 4,209 reference calls took at least twice the
requested time. One call recorded zero nodes and depth zero.
In round 56 of the deeper trial Crownforge played 20.Ra1 in 367 ms
on a 200 ms request. The game ended in checkmate and remains a loss.
[Replaying with the series median of 76,608 nodes](contrast.json)
gave 20.Bg3. The reference scored Ra1 at −279 and Bg3 at −296,
both clearly unfavorable. We cannot attribute this loss to the
fallback. Both sides recorded positive nodes and depth throughout
the draws.

### The second draw

The revision drew round 191 as Black after 110...Re2+ brought about
a third repetition. Both players had only a king and a rook.
[Replaying all 102 decisions](revised-draw.json) at the original
node counts reproduced every move. Build 367 chose a different move
on 17 of those same positions. The reference preferred the revision
on 11 of those moves and 367 on six at 400,000 nodes per choice.
The median difference was only one centipawn. The comparison holds
the actual position fixed at each turn. It cannot predict how a
game with 367 would have unfolded after the first difference.

[Reviewing all 102 decisions](review-revised.json) showed no clear
win. The best position in the screen came before 30...bxa4. A deeper
comparison rated that move +35 centipawns. The reply 59...Rxe3
scored +3 compared with −439 for 59...Rb4 and −416 for 59...Kg4.
By move 72 all three alternatives tested were equal.

The largest disagreement came at 22...Bd6. [At two million nodes
per move](defense.json), Stockfish independently chose Bd6 and
scored it −70 when forced, compared with −165 for 367's 22...h6.
This is a useful defensive test case for future work. It does not
show that the draw depended on that move.

## Deployment verification

The public files matched [the merged release](https://github.com/eqqorin/grandmaster-academy/commit/8eff8e1cb9c3a45d97bc28e881a32ff7f933a821)
at all eight [paths](production.sha256), both with a fresh query
and through the ordinary site URLs. Both the service worker and
the site build marker reported 367. The public engine download
reproduced all 3,072 one-pawn and 3,072 two-pawn checks as well as
[the three-depth repetition comparison](cycles.json).
