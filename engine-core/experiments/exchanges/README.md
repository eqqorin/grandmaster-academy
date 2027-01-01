# Crownforge build 368 and the choice of capture

[Website change](https://github.com/eqqorin/grandmaster-academy/pull/285)
· [Test plan](PLAN.md) · [Reproduction](commands.md)
· [Browser files](production.sha256) · [Game record](results.json)

## A winning capture that build 367 missed

Black has a king on a5 and a pawn on a6. White has a king on e4
and a knight on b5. It is Black's move. Both Black pieces can take
the knight. After Kxb5 White can draw against the a-pawn. After axb5
Black wins with the b-pawn. At depth four, 367 scored Kxb5 at +70
centipawns and axb5 at +65, choosing the draw. Build 368 scores Kxb5
at zero and axb5 at +360. The positive score signals a known win.
Its magnitude reflects the pawn's progress.

The previous search consulted the pawn tables only when starting
analysis with one or two pawns against a bare king. Build 368 also
checks the position after a legal first move that enters such an
ending. It preserves the checkmate test and the existing search for
progress when the starting position was already solved. Only the
chosen capture's outcome is known. The engine must still evaluate
other moves and calculate positions outside these endings.

### How often this distinction matters

We [enumerated](double.py) legal positions with White to move, both
kings, a White pawn on files a–d and ranks 2–6, and one Black knight,
bishop or rook that both the king and pawn could capture. Of 35,511
such positions the two captures had different win outcomes in 4,083.
Ten of these offered another winning move. The [remaining 4,073](double.json)
each had exactly one winning move as verified by offline Syzygy.
The program selected the positions without consulting Crownforge.

| Winning capture found | Build 367 | Build 368 |
| --- | ---: | ---: |
| Depth 1 | 2,280 / 4,073 | 4,073 / 4,073 |
| Depth 4 | 2,438 / 4,073 | 4,073 / 4,073 |

[Breakdown by captured piece](double-results.json). These positions
isolate the specific decision behind the fix. The improvement does
not imply a similar change in ordinary positions.

A [separate sample](captures.py) generated legal captures into known
pawn endings. We evaluated the capture's sign in the full set of
ranked moves even when the engine preferred a different move. For
each material class the sample contained 1,024 drawn and 1,024
winning captures, balanced across colors and excluding reflected
duplicates of the resulting positions.

| Correct capture outcome at depth 4 | Build 367 | Build 368 |
| --- | ---: | ---: |
| One pawn, draw | 445 / 1,024 | 1,024 / 1,024 |
| One pawn, win | 1,023 / 1,024 | 1,024 / 1,024 |
| Two pawns, draw | 126 / 1,024 | 1,024 / 1,024 |
| Two pawns, win | 1,024 / 1,024 | 1,024 / 1,024 |
| Total | 2,618 / 4,096 | 4,096 / 4,096 |

At depth one [367](old-scores.json) got 2,270 right and
[368](new-scores.json) got all 4,096. These are scores of individual
moves, distinct from the selected best move above. No repeated
tests or overlapping endgame sets add to any prior puzzle count.

### Why the wider change stayed in research

The [first experiment](trade.patch) consulted the pawn solver throughout
search. The [1,536-position comparison](summary.json) included both
sides to move and both colors with a pawn against a knight, bishop
or rook. Each position had exactly one winning or drawing move.

| Correct move | 367 | Wider trial | 368 |
| --- | ---: | ---: | ---: |
| Depth 1 | 1,306 | 1,311 | 1,311 |
| Depth 4 | 1,472 | 1,474 | 1,476 |
| Depth 8 | 1,512 | 1,512 | 1,512 |

At depth four the wider trial gained five but lost three previously
correct defenses. It also lost 01zXC in the tactical bank. In that
position both sides still have two pawns at the start. A change in
the score of a later exchange can alter move ordering and pruning
before either side reaches that ending. The release limits the new
lookup to direct trades. It lost no correct choices at any of the
three depths, and both website versions solved exactly the same
1,149/1,279 [tactical positions](tactics.json) at 10,000 nodes.

## Browser verification

The rebuilt WASM and native binaries matched a second build after
the test-only change. [Native and browser search](parity.log)
agreed across the 1,279 tactical positions. All 72 Rust tests and
39 JavaScript tests passed. Clippy passed with warnings denied.
The existing null-move test now initializes the pawn root as real
search does, retaining its original assertion about search nodes.
Both [mobile and desktop checks](browser.log) and the
[worker fallback](smp.log) passed. In the [installed-app test](upgrade.jsonl)
the cached 367 chose Kxb5. Its replacement chose axb5 both online
and offline. The combined gzip size of the WebAssembly files rose
from 404,722 to 404,770 bytes. The site contains Crownforge's own
tables generated from chess rules. No offline reference engine or
Syzygy file was added.

## Defensive decisions

The [defensive experiment](guard.patch) was built separately from 367.
It counts attacks on poorly defended pieces and attacks by a cheaper
piece. The bonus is 27 centipawns with the move and 15 when the
opponent can reply, plus 15 per extra target. It skips pawn targets
and positions with fewer than eight pieces.

At 10,000 nodes it gained eight tactics and lost eleven for a total of
1,146 out of 1,279. Stockfish [checked all 19 differences](changes.json)
at 200,000 nodes per forced move. In each case it preferred the
solution. The trial recovered seven of its eleven misses at 80,000
nodes. At [20,000 nodes](bank.json) the trial solved 1,170 against
1,163 for 367, gaining eleven and losing four. Review 01x2C and
06O8q before reusing these weights. The release omits them.

For the [first differing decisions](comparison.json) across 64 opening
pairs at 12,000 nodes, Stockfish preferred the trial in 38 cases and
367 in 26. The median difference was +12.5 centipawns for the trial.
This measures selected decisions. Later errors can erase those gains.
In particular the trial still missed 20.Kf2 in the [earlier mistakes](mistakes.json).

### Black's 22nd move in the earlier draw

Replaying [the same histories](decisions.json) from round 191 of
[the previous match](../conversion/revised-external.pgn) gives the
same 102 Black choices for builds 367 and 368. They reproduced 85 of
the moves played in the draw. At 110,720 and 221,440 nodes both
chose h6, while the defensive trial chose Qc7. At 553,600 and
1,107,200 nodes both versions and the trial chose Bd6 as played.
Stockfish's [two-million-node estimates](defense.json) from Black's
perspective were −165 for h6, −115 for Qc7 and −70 for Bd6.

The [browser iteration record](frontier.json) shows why this is a
useful case for search work. The best move changes from Qc7 at depth
seven to h6 at eight and Bd6 at nine. The ninth iteration took
228,159 nodes in total, just above the second limit. Bd6 remained
first through depth twelve. When scoring all legal moves separately
at the second limit the engine already ranks Bd6 first at depth six.
This gives a case to investigate move ordering and re-search costs.

## Games against build 367

Each pair consists of two games from one opening with colors reversed.
Scores are from the candidate's perspective. The last column is a
two-sided sign test on pairs after excluding ties.

| Candidate and games | Nodes per move | W–D–L | Pairs ahead / tied / behind | p |
| --- | ---: | ---: | ---: | ---: |
| [Wider lookup](trade-parent.pgn) | 12,000 | 24–20–20 | 4 / 28 / 0 | 0.125 |
| [Defensive trial](guard-parent.pgn) | 12,000 | 52–39–37 | 26 / 22 / 16 | 0.164 |
| [Defensive trial, new openings](guard-deeper.pgn) | 24,000 | 46–44–38 | 23 / 22 / 19 | 0.644 |
| [Build 368](direct-parent.pgn) | 12,000 | 9–14–9 | 0 / 16 / 0 | 1.000 |

None of these tests establishes a general playing strength increase.
The second defensive match used both a new book and a larger search
budget. The change in score cannot be attributed to either in isolation.

## Games against full-strength Stockfish 19

Both engines used one thread and the same CPU for each game. Stockfish
used skill 20 with strength limiting and pondering disabled. The games
used equal requested search times per move without clock adjudication.
Other jobs ran on the shared host. Elapsed turn times include overhead
and can exceed the requested time. The [records](results.json) include
timing, game endings, color splits and file hashes.

| Crownforge build | Requested ms | Median ms, Crownforge / Stockfish | W–D–L |
| --- | ---: | ---: | ---: |
| [Build 368](direct-external.pgn) | 150 | 149.29 / 157.06 | 0–0–16 |
| [Build 368](direct-longer.pgn) | 350 | 344.60 / 363.46 | 0–0–8 |
| [Wider lookup](trade-external.pgn) | 150 | 151.68 / 160.69 | 0–0–16 |
| [Wider lookup](trade-longer.pgn) | 300 | 291.22 / 306.84 | 0–0–8 |
| [Wider lookup, standard start](start.pgn) | 1,000 | 964.49 / 1,006.35 | 0–0–2 |
| [Defensive trial](guard-external.pgn) | 150 | 151.11 / 159.82 | 0–0–16 |
| [Defensive trial](guard-longer.pgn) | 300 | 291.63 / 307.90 | 0–0–8 |

Stockfish checkmated Crownforge in all 74 games, including all 24 with
build 368. The different candidates had different openings and their
results cannot be compared as a head-to-head test. There were no
zero-depth searches. See [the first 64 games](verified.json),
[the last eight book games](deeper-verified.json) and
[the two standard starts](standard.json) for verification.

Python chess and chess.js checked all 426 games, including the 352
internal games. The archive contains 62,944 plies including openings.
Both [development](development.pgn) and [deeper](deeper.pgn) books
have been used in full. Exclude them from fresh validation.

### Where the release lost ground

The [loss review](losses.json) examined the first twelve decisions
after the book in each of build 368's 24 games. For each game we
selected the largest estimated drop at 40,000 Stockfish nodes, then
rechecked the played move and alternatives at 600,000 nodes each.
The median gap for these selected moves was 144 centipawns. This is
a diagnostic sample biased toward large mistakes. It does not measure
average loss per move.

Replaying the full history with the original node counts reproduced
all 24 moves and depths. At four times those counts the release changed
15 choices and matched Stockfish's first choice in six. The
[three gaps of at least 300 centipawns](recheck.json) were checked
again at two million nodes per forced move. All three were Black
decisions in the 150 ms match. Scores are estimates from Black's view.

| Round | Played | Score | Alternative | Score | Build 368 at ten times the nodes |
| --- | --- | ---: | --- | ---: | --- |
| 137 | 16...Rxa2 | −424 | 16...Bh3 | +9 | 16...Bg7 (−1) |
| 140 | 20...Rxf7 | −737 | 20...Nd5 | −291 | 20...Rxf7 |
| 144 | 13...O-O-O | −451 | 13...Ne7 | −59 | 13...O-O-O |

In round 140 Black was already in trouble. Avoiding the capture alone
would still have left White with a large estimated advantage.

The two persistent errors have different [reply patterns](replies.json).
After 20...Rxf7 21.Rd8+ Bf8, Black's search expected 22.Bd4. Starting
the search three plies later, Crownforge found 22.f5 at each budget,
but its deepest estimate was only +62 for White. Stockfish estimated
+730 at one million nodes for that move. After 13...O-O-O, starting
the search from White's turn still failed to find 14.Nb3 at all three
budgets. Test search reductions on quiet attacking moves and king
safety separately before drawing conclusions about the cause.

## Production check

All four pull request workflows passed for
[build 368](https://github.com/eqqorin/grandmaster-academy/commit/92412f5862a96fa187380917cc1b98ac3d91fd33).
Eight public files at [GM Academy](https://gmacademy.app) matched
[the manifest](production.sha256) with and without a cache-busting
query. The downloaded engine matched the release results on both
prior pawn suites, 1,024 repetition histories, 1,536 endgame decisions,
4,096 capture scores and 4,073 positions with two possible captures.
Only the direct capture change shipped.
