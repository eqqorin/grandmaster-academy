# A stronger mate search and a failed move-ordering trial

The quiet-move trial lost **all 24 games** against full-strength
native Stockfish 19. Our independent quiescence and pruning experiment
found 103 additional forced finishes in positions taken from earlier
games. It has not earned a release. Keep the feature off in production.

[Protocol before play](https://github.com/eqqorin/grandmaster-academy/commit/35c83cafc983b5c4fec67369d294808feccf6b1a) ·
[Reproduce](REPRODUCE.md) · [Verification](verified.json) ·
[Stockfish games](invasion-external.pgn) · [Control games](invasion-parent.pgn) ·
[External logs](invasion-external.jsonl) · [Internal logs](invasion-parent.jsonl)

## Results of the registered experiment

The control includes the upstream build 370 emergency fix. For each
[opening](../pressure/development.pgn) the engines switched colors.
We used one thread each, the same CPU for both players in each external
game and no pondering. Stockfish used skill 20, no rating limit and
nn-1a298aa575a0.nnue. Both sides were asked for 250 ms per turn.
The second match used 24,000 nodes per side per turn. All games
finished on the board. We kept all pairs, clock overruns and losses.

| Opponent | Opening offsets | Wins | Draws | Losses | Points |
| --- | --- | ---: | ---: | ---: | ---: |
| Native Stockfish 19 | 32–43 | 0 | 0 | 24 | 0/24 |
| Integrated Crownforge control | 44–63 | 12 | 15 | 13 | 19.5/40 |

Against the control the trial won six opening pairs, tied six and
lost eight. The [paired sign test](paired.json) gives a two-sided
p of 0.791. At the [first divergence](differences.json) in each pair,
the trial move scored at least 30 cp higher at both 60,000 and
240,000 reference nodes five times and at least 30 cp lower four times.

The external [logs](matches.json) show median elapsed times of
241.11 ms and 253.32 ms for Crownforge and Stockfish. Three Crownforge
moves and zero Stockfish moves took at least twice the requested time.
Every turn had positive depth and nodes. The shared machine and short
time controls limit what can be inferred. Independent [chess.js replay](replay.json)
and python-chess agreed on all results across 8,372 plies including
the openings. The [mate scan](tactics.json) found no forced mate in one
or two available to Crownforge across 953 decisions. At two points
Crownforge could have avoided a mate within three moves. Neither is
evidence of a save.

The [branch archive](all-external.json) now covers 412 opening pairs
and **0 wins, 3 draws and 821 losses**. This combines different
Crownforge versions, budgets and two reference binaries. It excludes
the separate initiative studies. No standalone authorized Torch
binary was available. No service was used.

## Why the quiet-move idea failed

The [trial](inject.py) moves pawn breaks near the opposing king and
short [sliding attacks](invasion.rs) with one intervening non-pawn
ahead of ordinary history moves. It exempts the selected moves from
quiet trimming and reduces their late move reduction by one ply.
The static score is unchanged. Background reading included
[king safety](https://www.chessprogramming.org/King_Safety) and
[late move reductions](https://www.chessprogramming.org/Late_Move_Reductions).

On the [1,279-position bank](bank.json) the trial solved 1,145
against 1,149 at 10,000 nodes and 1,196 against 1,198 at 60,000.
On its 279 quiet moves it scored 203 against 207 and 239 against 237.
The first 110 new puzzles also got worse at 10,000 nodes.
In the [seven prior positions](effects.json), the trial found
17…g4 and 23.Qh5 at 600,000 nodes, gaining 196 and 231 cp over
the control in the reference analysis. At 150,000 nodes all three
changed decisions lost at least 304 cp. This inconsistency matters
at the short clocks used here.

## What the losses teach us

[The early-decision screen](LOSS.md) covered 304 turns, with at
most 15 per game. It stopped at the first move giving up at least
100 cp from a reference score of −60 cp or better. Five games
triggered at 40,000 nodes. In [the 600,000-node confirmation](loss.json)
game six fell outside the initial score window. All three Crownforge
builds missed the exact reference choice in the remaining four.

| Game | Played | Alternative | Played cp | Alternative cp |
| ---: | --- | --- | ---: | ---: |
| 9 | 11.Bxh6 | 11.h3 | −121 | 0 |
| 10 | 9…Ba5 | 9…Bxd2+ | −200 | −8 |
| 19 | 20…Re8 | 20…Nxe2+ | −161 | −41 |
| 23 | 9…d5 | 9…d6 | −208 | −4 |

[Follow-up at 2.4 million nodes](confirmed.json) scored every
different suggestion in all five cases. The control found 9…Bxd2+,
20…Nxe2+ and 9…d6 with the larger budget. In game nine it chose
11.Rd1 at −12 cp, just 2 cp below 11.h3. In game six it still
chose 10…b6 at −179 cp. A fresh alternative 10…Qc8 scored −44 cp.
We keep game six outside the four confirmed cases because the
original 10…Rb8 scored −67 cp. This points to two useful tests,
getting enough depth for decisions under time pressure and handling
game six even at the larger budget. The reference scores are estimates.

## A separate test of the last two plies

[Quiescence](horizon.py) reuses the original emergency mate check
before accepting a static score near the root. It needs an attacking
rook or queen, at most twelve pieces, a king on the edge, no check
against the side to move and no pending null branch. Send the move to
the regular terminal search for node, repetition and draw accounting.
The additional [pruning exception](guard.py) lets the first reply
reach that test when reverse futility would otherwise cut it off.

[First plan](HORIZON.md) · [Guard plan](GUARD.md) ·
[Trial](mates.json) · [Quiescence](immediate.json) · [Pruning](guard.json)

Each full solution requires the only winning first move for mate
in two, a mate-in-two score, and a legal line ending in checkmate.
A dash means that build did not run on that sample.

| Defender and group | Nodes | Control | Quiet ordering | Quiescence | Both mate changes |
| --- | ---: | ---: | ---: | ---: | ---: |
| Rook, initial 110 | 256 | 28 | 29 | 31 | 44 |
| Rook, initial 110 | 1,024 | 36 | 34 | 66 | 110 |
| Rook, initial 110 | 10,000 | 66 | 59 | 86 | 110 |
| Rook, reserve 123 | 256 | 28 | — | 35 | — |
| Rook, reserve 123 | 1,024 | 35 | — | 75 | — |
| Rook, reserve 123 | 10,000 | 73 | — | 91 | — |
| Queen, new 18 | 256 | 0 | — | 8 | 8 |
| Queen, new 18 | 1,024 | 3 | — | 14 | 18 |
| Queen, new 18 | 10,000 | 12 | — | 15 | 18 |

The first group informed development. The rook reserve tested only
the first follow-up. The queen group is small. Both mate builds scored
the same 1,149 hits on the regular bank as the control, with identical
hit sets.

To check transfer, we took the [previous 800 games](../pressure/all-external.json)
and gave Crownforge the attacking side three plies before checkmate.
Three games had no mate and two moves in the other games allowed
a defense. We kept all 795 forced finishes. The [test](TRANSFER.md)
used the original histories and checked every defense with python-chess.
A first attempt stopped on incomplete searches. The [rerun](TRANSFER-NOTES.md)
counted them as failures and added the exploratory third column.

| Nodes | Control | Quiescence | Both mate changes |
| --- | ---: | ---: | ---: |
| 1,024 | 570 | 662 | 673 |
| 10,000 | 732 | 759 | 765 |

[All records](endings.json) · [Changes and misses](transfer.json)

There were two depth-zero cases per build at 1,024 nodes. No new
build lost a previously solved finish on those tests. All 33 gains
at 10,000 nodes came from the 493 positions with twelve or fewer
pieces. In every case the attack originally belonged to Stockfish.
We still need to reach such positions with the winning side.

## Counts, cost and implementation checks

The [generator](grid.rs) considered 3,145,728 placements,
of which 1,299,106 passed the square and check filters.
We independently verified **251 distinct seven-piece puzzles**,
including 1,536 replies to the correct key and 7,644 alternative
first moves. Their material differs from the prior five- and
six-piece groups. We checked for duplicate boards between sets
and overlap with the ordinary bank. Legal diagrams were checked
without proving their reachability from the starting position.

[First 110](validated.json) · [Reserve 123](reserve.json) ·
[Queen 18](queen.json) · [Ledger](count.json)

This brings the branch to **50,736,034** distinct synthetic exercises.
The 2,220 native searches, 3,700,283 reported nodes, repeated WASM
checks and archived endings add no exercises. All 2,220 WASM runs
agreed with native node counts, depths, mate scores and moves in
the principal variation.

The [first CPU comparison](time.json) and [second comparison](overhead.json)
used Node WASM on a shared host. In 48 sparse compositions, the
combined mate change used 1.62 times the CPU per reported node yet
0.20 times the CPU per search at the median because it stopped earlier.
On 48 ordinary tactical positions the corresponding time per search
was 1.01 times the control, and on 32 earlier openings it was 0.93.
This is a local timing sample. Per-node accounting excludes the cost
of finding and checking candidate mates.

[Checks](checks.json) cover 79 tests on the quiet trial and 78 on
each mate variant. All passed strict Clippy, perft through depth
four and 1,279 native/WASM comparisons each. The integrated control
also passed all 77 tests and strict Clippy after sorting a module
declaration to pass rustfmt. Its native and WASM binaries stayed
byte-identical to the frozen control. No website file differs from
upstream build 370.

The pressure book is exhausted. The [new development book](development.pgn)
contains 64 openings from 213 attempts, with no games played yet.
Its [second screening](book-check.json) ranges from −34 to +33 cp.
Offset zero is the first available opening. A promotion needs a
separately registered positive paired result with independent fresh
replication. No trial here meets that standard.
