# Crownforge 370 and the king-safety trials

[Website release #287](https://github.com/eqqorin/grandmaster-academy/pull/287) ·
[Every Stockfish game by engine and clock](allgames.json) ·
[Primary plan](PLAN.md) · [Reproduction](REPRODUCE.md)

Crownforge had **zero wins, three draws and 151 losses** in this round
against native Stockfish 19. The three draws came from experimental
builds with shared openings. The release build lost its four games
from the starting position. The emergency fix is live at
[GM Academy](https://gmacademy.app). The evidence does not establish
a rating gain.

## What went live

[Build 370](https://github.com/eqqorin/grandmaster-academy/commit/bb6342ef9bcccfa7bedab4dfa818e6550a16d7b2)
changes the main worker's choice if it finishes no search iteration.
The worker checks for legal mate first, then prefers a move that
does not allow immediate mate when possible. It checks the position
after each candidate, including special moves. This costs extra work
outside the recursive node count when search stops immediately.
Completed iterations still take precedence.

| Browser positions at zero and one search node | 369 | 370 |
| --- | ---: | ---: |
| Puzzle mates in one | 67/116 | 116/116 |
| Mates in one from archived games | 38/129 | 129/129 |
| Synthetic immediate defenses | 92/147 | 147/147 |

The [before](before.json) and [after](after.json) checks use the same
[positions](cases.json). python-chess generated the labels. The site's
rules engine checked each played move. The defensive group gives
the threatened side the move in legal positions with at least one
safe option and one losing one. These cases isolate a failure mode.
They cannot measure its frequency in normal play.

The [published files](candidate.sha256) matched on direct and query
downloads, including the service worker and WASM. Both downloads
passed the position checks. The local upgrade exercise loaded build
369, updated to 370 and replayed the check offline. The release passed
76 native tests, strict Clippy, 41 site checks, mobile and desktop
browser tests, shared memory and fallback tests, and all four PR
workflows. At 10,000 nodes the 369 and 370 modules both matched the
370 native build on all 1,279 tactical positions. Each solved 1,149.
Perft through depth four passed.

The [zero-node measurements](repeat.json) under load had median elapsed
times of 0.09 ms for 369 and 0.41 ms for 370, with substantial tail
latency. In the [first batch](timing.json) and [two](reversed.json)
[repeats](retest.json), the new module also took longer at a 1,024-node
cap. Three positions per pass stopped before depth one at this cap.
The remaining 389 decisions matched in both repeats. In [32 openings
at 16,000 nodes](opening-speed.json), both modules returned identical
moves, scores, depths and node counts. Across four measured passes the
elapsed totals were 3.87 s and 3.96 s respectively. These Node WASM
measurements come from a shared machine. They do not predict latency
on a particular phone.

## Games against native Stockfish 19

Both programs used one thread with identical requested move times on
the same CPU per game. Stockfish ran at skill 20, strength limiting
disabled, with network nn-1a298aa575a0.nnue and no ponder. Parallel
games and tests shared the host. No resignations, clock forfeits or
evaluation cutoffs were used. Clock overshoots remain in the results.
The [raw settings and hashes](verified.json) cover 144 games from 72
opening pairs. The two players shared the first eight moves, then
switched colors for the other game. The openings had a pregame screen
of at most 35 centipawns from equality. Other games started from move
one. No postgame analysis or table downloads were sent to the players.

| Player | Games | Wins | Draws | Losses |
| --- | ---: | ---: | ---: | ---: |
| Build 369 | 48 | 0 | 0 | 48 |
| Build 370 | 4 | 0 | 0 | 4 |
| King safety | 66 | 0 | 2 | 64 |
| Reply ordering | 34 | 0 | 1 | 33 |
| Knight attacks | 2 | 0 | 0 | 2 |

| Requested time per turn | Games | Draws | Losses |
| --- | ---: | ---: | ---: |
| 200 ms | 64 | 2 | 62 |
| 500 ms | 48 | 0 | 48 |
| 1,000 ms | 40 | 1 | 39 |
| 3,000 ms | 2 | 0 | 2 |

All ten games from the standard initial position ended in losses.
The release games at [three seconds per move](longer/guard-start.pgn)
lasted 45 and 60 moves. Their median reported depths were 11 plies
for Crownforge and 21 for Stockfish. One search in the entire
reference series failed to finish an iteration. That was the
king-safety trial's 27.Nxd5 in round 60. It reported zero nodes after
273.72 ms at a 200 ms request. No games were discarded.

## Draws and opportunities

* [Round 63, game two](king-fast-3.pgn#L19-L35). The king-safety trial
  defended as Black at 200 ms. After 161.Rd2+ Rxd2 162.Kxd2 only kings
  remained. The [last 142 pre-move positions](rook-proof.json) all
  scored drawn in independent Syzygy WDL and DTZ tables. The earlier
  [48,000-node scan](longdraw.jsonl) of 82 Black decisions peaked at
  +17 cp. At 900,000 nodes Stockfish agreed with 45...Kh6 at +12.
* [Round 112, game two](reply-fast-3.pgn#L55-L71). The reply-ordering
  trial played White at 200 ms. The position after 14.Bf4 had occurred
  after 10.Bf4 and 12.Bf4. A [350,000-node review](shortdraw.jsonl)
  estimated +13 cp for 14.Nxc5.
* [Round 148, game two](king-second-1.pgn#L55-L71). The king-safety
  trial played White at 1,000 ms. The final position occurred after
  Black's moves 63, 65 and 75. The [postgame review](repetition.json)
  screened all 67 White decisions after the opening. At one million
  nodes per candidate, 75.Re7 and 75.Re2 both scored zero. The highest
  estimate among the deeper alternatives on moves 10 and 12 was +27.

## Where the release lost ground

In the [one-second games](guard-start.pgn), 370 lost as both colors.
Neither game needed the emergency fallback. We checked each of
Crownforge's first 22 decisions at 70,000 nodes, ranking apparent
losses in positions still within 150 cp of equality or better. We then
[reanalyzed](mistakes.json) two per game at one million nodes per
candidate. Scores below are estimates from Crownforge's perspective.

As White, 16.Rd1 let Black play 16...Nd4, attacking the queen.
Crownforge's fresh search at the original node budget expected
16...Qg5. The deeper comparison scored 16.Rd1 at −661 cp and 16.Ne2
at −167. Four times the original nodes led Crownforge to 16.Qc4,
estimated at −242. As Black it chose 1...d5 against e4 at both
budgets. The comparison put 1...d5 at −73 and 1...e5 at −22.

The [longer games](longer/mistakes.json) show earlier opportunities.
At three seconds, 370 played 9.h4 as White. In the same postgame
comparison 9.h4 scored −60, while 9.Qe4 scored −1 and 9.Nd2 scored −8.
At four times the original node count, 370 found 9.Nd2. As Black it
played 5...Nc6 at both budgets, scored at −200 versus −102 for 5...c5.
The king-safety trial found 5...c5 at the original budget and reverted
to 5...Nc6 with more nodes. A longer search alone was unreliable.
No alternative here proves a win.

In the [64 paired-opening games](progress.json) for the king-safety
trial, a postgame scan at 60,000 nodes per sampled position put
Crownforge at least 150 cp behind in **0 games on move 9, 6 on move
13, 31 on move 17 and 47 on move 21**. No sampled position in this
screen reached +100 cp. All 64 games were still in progress on move
21. This points to losses during the transition into the middlegame.
It does not exclude a chance on an unsampled move.

## Comparing experimental changes

[King safety](king.patch) counts exposed squares near the king and
potential checks when the attacker has a queen. [Reply ordering](reply.patch)
remembers responses to the last piece and destination. Both tried
32 fresh opening pairs against 369 at 16,000 nodes per turn. The
king-safety trial scored 36–28. Reply ordering scored 29–35.
That first comparison chose the candidate for an independent set of
24 pairs against 369 at 250 ms. King safety scored 20 wins, 17 draws
and 11 losses, or 28½–19½. The two-sided paired sign-flip test gave
p = 0.178. A general strength gain remains uncertain.

In [24 earlier mistakes](defenses.jsonl), king safety improved six
and worsened three. Reply ordering improved ten and worsened two.
On the tactical bank the first gained six and lost six. The second
gained two and lost two. Both missed the previous 17.Qc2 and
16...Nf6 defensive alternatives at both tested budgets.

The [knight experiment](tempo.patch) on 370 raises the priority of
quiet knight moves that attack a queen and protects them from some
pruning. Its [recheck](tempo/recheck.json) still chose 16.Rd1 at both
node budgets. It also lost two puzzle solutions without a gain. The
trial passed 77 native tests and strict Clippy but failed the tactical
comparison. All three trials remain separate from the production code.

## Evidence and limitations

[Detailed primary results](results.json) cover the planned 150 reference
games and 176 separate control games. [Clock audit](clocks.json) lists
individual zero-depth events against the reference. Original timings
include scheduling noise. The engine depths and node counts reflect
different search algorithms. The three-second release pair and knight
experiment are [separate](longer/PLAN.md) [follow-ups](tempo-plan.md).

While the first two batches were running, the launcher was edited to
queue subsequent work. Both shells reported a trailing parse error
after the games finished. We retained every game. The final launcher
passes syntax checks. The independent checks verify the 160 scheduled
opening indices, two colors at each, complete footers, game scores,
binary identities and terminal boards from both raw moves and PGN.
