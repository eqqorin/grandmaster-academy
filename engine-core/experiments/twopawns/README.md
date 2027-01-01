# Crownforge two-pawn endings and castling study

[Website change #283](https://github.com/eqqorin/grandmaster-academy/pull/283)
· [Plan](PLAN.md) · [Reproduction](commands.md) · [Production hashes](production.sha256)

Build 366 solves king and two pawns against a lone king when starting
analysis in this ending. The castling trial stays in research. Neither
build won a game against full-strength Stockfish 19 in this study.

## Where the endgame change helped

In one [regression test](upgrade.py), White moves first with Kh1 and pawns on a3 and c2 against Ka4. At depth one
build 365 played Kg2, allowing the defender to draw. Build 366 plays
the only winning move, c4. The single-pawn table lets it recognize
when yielding one pawn still wins. The new table also distinguishes
blocked promotions, drawing captures and stalemates. It is generated
at compile time from chess rules.

| Only-move test | Build 365 | Build 366 |
| --- | ---: | ---: |
| White pawns, only win | 40,158 / 55,984 | 55,984 / 55,984 |
| White pawns, only drawing defense | 140,288 / 162,706 | 162,706 / 162,706 |
| Black pawns, only win | 40,096 / 55,984 | 55,984 / 55,984 |
| Black pawns, only drawing defense | 140,647 / 162,706 | 162,706 / 162,706 |
| Total at depth one | 361,189 / 437,380 | 437,380 / 437,380 |

[Independent enumeration](unique.json) selected positions with at least
three legal moves and just one winning attack or one drawing defense
at a fresh clock. The [White](white.json) and [Black](black.json)
tests use reflected versions of the same 218,690 positions. There
were 76,191 additional correct choices and no losses. The 1,024
[balanced cases](cases.json) overlap this set. Counting each case
once per depth, the [previous](before.json) and [updated](after.json)
WASM results were 788 and 1,024 at depth one, 936 and 1,024 at
depth four, and 995 and 1,024 at depth eight. These are endgame
checks, so they do not increase the count of unique training puzzles.

All 7,438,086 legal configurations with White pawns, including both
sides to move, agreed with [offline Syzygy outcomes](table.json).
A separate [dictionary check](dictionary.json) compared the website
lookup against the generated values in both orientations. It matched
all 14,876,172 inputs and passed 14,154,176 boundary checks on the
fifty-move clock. The independent comparison covers win, draw and loss.
The clock test checks internal consistency against the solver's own
distances. The longest stored distance to progress was 15 plies.

The packed table occupies 747,872 bytes. The repository's gzip check
measured 402,959 bytes of WASM in total, up from 269,963. The tests
included 69 Rust tests, Clippy with warnings denied, 37 JS tests,
[desktop and mobile layouts](browser.log), [worker fallback](smp.log)
and an [installed app upgrade](upgrade.jsonl) through build 365, build
366 and offline play. The [search signatures](signatures.json) on
1,279 tactical and 18 diagnostic positions were unchanged.

## Matches

Every result is from the named candidate's perspective. The release
and castling trial are separate changes against build 365. Reversed
pairs start after eight moves per side unless marked normal start.

| Candidate | Opponent | Budget per move | Wins | Draws | Losses |
| --- | --- | --- | ---: | ---: | ---: |
| [Release](pawns-parent.pgn) | 365 | 12,000 nodes | 11 | 10 | 11 |
| [Release](pawns-external.pgn) | Stockfish 19 | 150 ms | 0 | 0 | 16 |
| [Release, normal start](start.pgn) | Stockfish 19 | 1 second | 0 | 0 | 2 |
| [Castling trial](castle-parent.pgn) | 365 | 12,000 nodes | 10 | 9 | 5 |
| [Castling validation](castle-validation.pgn) | 365 | 12,000 nodes | 74 | 61 | 57 |
| [Castling trial](castle-external.pgn) | Stockfish 19 | 150 ms | 0 | 0 | 8 |
| [Castling trial](castle-longer.pgn) | Stockfish 19 | 300 ms | 0 | 0 | 6 |

[Reference](verified.json) settings were skill 20, strength limiting
disabled, pondering off and one thread. Both engines used the same
CPU with the same requested time per move. The harness records actual
elapsed times with no adjudication for clock overruns. All external
games completed a search on every turn. The [standard start](standard.json)
games ended in checkmate after 100 and 123 plies. In those games
the median elapsed times were 966 ms for Crownforge and 1,007 ms
for Stockfish. See [initial matches](matches.json), [validation](validation.json)
and [longer games](longer.json) for per-match details.

Both Python and the site's rules library replayed the 280 games.
A separate ten-game [smoke check](smoke.log) scored 3 wins, 5 draws
and 2 losses including two draws by the ply cap. This check uses
different rules and is excluded from the table. All 16 opening pairs
in the direct comparison of builds 365 and 366 scored 1–1. These
data give no general strength estimate.

## Why the castling trial stays in research

The trial improved [four earlier decisions](decisions.json) out of
18 and [gained four tactical answers while losing two](tactics.json).
The independent validation used 96 fresh openings with no shared
position at ply 8 or 16 against the main book and eight earlier
development books. The trial scored 104.5/192, ahead in 33 pairs,
tied in 41 and behind in 22. The two-sided sign test on 55 decisive
pairs gave p = 0.177. The first screen and validation remain separate.

[First disagreements](diverge.json) occurred in 91 pairs. A 120,000
node reference search per move preferred the trial in 49, build 365
in 41 and tied once. Rechecking the six largest estimates in each
direction at 800,000 nodes per move confirmed both benefits and
regressions. In pair 41, 9.O-O improved on 9.Rf1 by 164 centipawns.
In pair 87, 14.Bxa6 allowed 14...bxa6 and scored 526 centipawns
below 14.Ba4. The trial repeated that capture with four times the
nodes. These deliberately selected extremes are diagnostic examples.

The entire rookrace development book through offset 255 and this
folder's validation book have now been used. Exclude both from fresh
tests. Preserve the paired results and failed ideas with the wins.

## Why more search alone may miss a better move

In the two [normal-start games](openings.json), the largest estimated
early errors were 12.Bd2 and 11...Bxf3. A recheck at one million
reference nodes per move favored 12.Be3 by 48 centipawns and
11...g5 by 108. The website chose Be3 and Rc8 at 2.4 million nodes.
The castling trial repeated both original moves at the recorded budgets.

The [short-game review](diagnosis.json) screened the first twelve
decisions after the opening in each release game. The reference used
40,000 nodes per decision and 600,000 per alternative on the largest
estimated mistake in each game. Crownforge reproduced all sixteen
moves with full game history and the recorded node counts. Nine
estimated gaps were at least 100 centipawns. Five remained that large
at ten times the nodes, and all five repeated their original moves.

The [follow-up](children.json) compared those same five positions
after each alternative was played. The reference used two million
nodes per forced move. Crownforge searched each resulting position
independently at the original budget and then at ten times the
budget. Values below are the estimated advantage of switching
moves, from the original player's perspective, in centipawns.

| Round | Change | Reference | Crownforge 1× | Crownforge 10× |
| --- | --- | ---: | ---: | ---: |
| 246 Black | Bd6 to Nd7 | +153 | +8 | +1 |
| 248 Black | Bxh1 to Nxd7 | +156 | −80 | −81 |
| 251 White | Qc2 to f3 | +181 | −48 | −25 |
| 251 Black | Rac8 to Bf5 | +144 | +58 | +14 |
| 252 White | Kd2 to Kf2 | +444 | −13 | −21 |

Investigate the three moves with reversed preferences, especially
20.Kd2 against 20.Kf2 in round 252. Both lines include ...Rxe7
and dxe7. Verify the value of the advanced pawn and the defender's
counterplay. The two positive cases also merit a search-ordering
test. Each child receives its own full budget in this diagnostic.
It does not isolate the cause of the mistake. These positions
are selected from losses and must stay out of blind validation.
