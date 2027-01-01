# Testing capture history in games

**Keep capture history out of the release.** The [small tactical
gain](../lantern/casework.json) did not carry into this paired
match. The challenger finished five points below half against the
control. Stockfish 19 won all 16 games by checkmate.

[Plan frozen before play](https://github.com/eqqorin/grandmaster-academy/commit/94ca0753bb6016ac35be5260d94185ca8d980fce) ·
[Reproduce](REPRODUCE.md) · [Reference games](caporder-external.pgn) ·
[Internal games](caporder-parent.pgn) · [Search logs against Stockfish](caporder-external.jsonl) ·
[Search logs against the control](caporder-parent.jsonl)

## Games

The [prior capture history build](../lantern/build.json) played
unchanged, without the quiescence trial. We used every remaining
opening in the [invasion book](../invasion/development.pgn). Each
opening had 16 shared plies followed by two complete games with
colors reversed. The results below are from the challenger's
perspective. No games, late turns or failed searches were discarded.

| Opponent | Offsets | Wins | Draws | Losses | Points | Pairs won, tied, lost | Sign test |
| --- | --- | ---: | ---: | ---: | ---: | --- | ---: |
| Full Stockfish 19 | 40–47 | 0 | 0 | 16 | 0/16 | 0, 0, 8 | 0.0078125 |
| Integrated control | 48–63 | 6 | 10 | 16 | 11/32 | 2, 6, 8 | 0.109375 |

Both [sign tests](paired.json) are two-sided and exclude tied
opening pairs. The internal deficit is a reason to withhold the
change. Ten non-tied pairs provide limited precision. The reference
match clearly favored Stockfish.

[Reference verification](verified.json) records a single thread,
skill 20, no rating limit, no pondering and network
`nn-1a298aa575a0.nnue`. Both engines ran sequentially on CPU 6
with 250 ms per move. [Median times](cumulative.json) were
241.03 ms for Crownforge and 253.25 ms for Stockfish on shared
hardware. Two Crownforge and nine Stockfish turns reached 500 ms
or more. The internal match used 24,000 nodes per engine per turn.
All turns in both matches completed positive depth and nodes.
Across the first 15 decisions per side or until the game ended,
median reported [depth](turns.json) was nine plies for Crownforge
and sixteen for Stockfish. Depth conventions vary by engine.

The [match audit](matches.json) and [independent replay](replay.json)
checked 6,199 plies in 48 games. The [full recount](all-external.json)
covers 48 external PGNs and 436 color-reversed pairs with **0 wins,
3 draws and 869 losses**. The tests used multiple Crownforge builds,
two native reference binaries and different move times. The archive
does not estimate the rating of a single engine. There was no
authorized standalone Torch binary for offline testing.

### Where the internal games first changed

All sixteen pairs had different move sequences. At the first
disagreement, the [restricted comparisons](divergence.json) favored
the control 12 times at 60,000 nodes and 11 times at 240,000.
Median changes for capture history were −12.5 and −33.5 cp. Six
choices lost at least 30 cp at both budgets and one gained that much.
[Raw probes](deltas.json) contain the unchanged game histories in
combination with the [internal move logs](caporder-parent.jsonl).

A [selected recheck](RECHECK.md) used a full 2.4 million nodes
per distinct move. All fourteen original choices were reproduced
at 24,000 Crownforge nodes. Five of the six adverse differences
remained larger than 30 cp. At offset 54 both moves led to a
reported forced mate against the moving side, with a one-step
difference in the encoded mate scores. That row is excluded
from centipawn interpretations at this depth.

| Offset | Control move | Capture history | Change at 2.4 million | Control and capture at 600,000 Crownforge nodes |
| ---: | --- | --- | ---: | --- |
| 50 | Rh3 | Bf4 | −117 cp | Both Nd8 |
| 51 | dxe4 | O-O | −125 cp | Both dxe4 |
| 54 | c4+ | g5 | Both face mate | Both c4+ |
| 57 | Bf4 | Ke1 | +133 cp | Both f3 |
| 58 | Bxg7 | Bxd6 | −366 cp | Both Bxg7 |
| 59 | exd4 | c5 | −215 cp | exd4 and O-O |
| 62 | a5 | Bxe6 | −89 cp | Ne5 and a5 |

At the higher Crownforge budget five of seven pairs converged.
The choice at offset 58 illustrates a lost opportunity. The
reference rated Bxg7 at +367 cp and Bxd6 at +1 cp. The
[larger searches](large.json) and [summary](seven.json) include
all suggested alternatives. This diagnostic was selected from
extreme scores and is unsuitable for estimating general performance.

## An independent change to late move reductions

The [separate trial](INTERIOR.md) keeps one extra ply for selected
quiet replies near the start of a principal variation. The [implementation](interior.rs)
applies only at plies one through four, with at least five plies
remaining, on legal moves four to twelve with nonnegative priority.
The [patch](interior.py) protects existing exemptions and does not
change the root or combine the change with capture history. This
experiment played no games.

The [build](build.json) passed 79 Rust tests, strict Clippy,
[WebAssembly parity](parity.txt) on 1,279 positions and perft at
depth four. At 10,000 nodes both the control and the new reduction
trial solved the same 1,149 positions. At 60,000 both solved 1,198,
gaining 03rKZ and losing 00iXO in the new trial.

### Five previous mistakes

[All 708 decisions](../lantern/chances.json) in the preceding
16-game external batch were eligible. We selected the first
drop per game of 100 cp or more from at least −75 cp over two
plies. This is a noisy screen. Comparing moves from the same
position helps isolate the effect of the move played.

[Reference searches](observations.json) compared the game move and
each suggestion at 1.2 million nodes per move, then at 2.4 million
if the builds differed at either Crownforge budget. Gaps below use
the deepest restricted comparison available, in centipawns from
the mover's perspective. The alternative is the unrestricted
2.4-million-node pick. The [full results](decisions.json) include
every suggestion, search depth and score.

| Round | Color | Played | Alternative | Gap | Control, capture, interior at original nodes | At 600,000 nodes |
| --- | --- | --- | --- | ---: | --- | --- |
| 23 | White | Ng6 | O-O | 149 | Ng6, Ng6, Ng6 | O-O, O-O, Nc7 |
| 23 | Black | Kg7 | Kf8 | 259 | Kg7, Kg7, Kg7 | Kg7, Kg7, Rc8 |
| 25 | Black | Bh4 | b5 | 129 | Bh4, Nxd2, Bh4 | Nxd2, Nxd2, Nxd2 |
| 27 | Black | e5 | Nd5 | 646 | e5, e5, e5 | Nd5, Nd5, Nd5 |
| 28 | White | Ba3 | Nb1 | 86 | Ba3, a4, Ba3 | Ba3, a4, a4 |

At the original budgets, capture history improved two choices here
and the interior trial changed none. At 600,000 nodes the interior
change gained 158 cp on Black's decision in round 23 and lost
56 cp on White's. The strongest move for Black in that game was
still missed. These examples were selected after play. They cannot
determine promotion.

### A concrete timing regression to track

In [round 27](../lantern/lantern-external.pgn) after 12.Rd1,
Black's queen was on d8 opposite White's rook on d1. With just
18,688 nodes the control expected 12...e5 13.Bxa6. Stockfish
played 13.Bc4 instead, opening the d-file against the queen and
aiming down the c4–f7 diagonal. The actual continuation was
13...Nd4 14.Nxd4 exd4 15.Qh5 Ng6 16.Ng5.

The [additional analysis](bishop.json) found that 12...Nd5
blocks both lines and leaves the e6 pawn in place. After
13.Bc4 Black can castle. Fresh two-million-node searches
scored Black at −627 cp after 12...e5 and +4 cp after 12...Nd5.
The direct comparison above used a different budget and root.

All three builds changed to Nd5 on the first doubling to 37,376
nodes and retained it at each sampled budget through 600,000.
This does not establish an exact threshold. The EPD below
records a reference preference for regression testing. Uniqueness
is unproved and the puzzle count stays unchanged. Use the
[full history replay](line.py) for exact reproduction.

```text
r1bqk2r/1pb1nppp/p1n1p3/8/4N3/3B1N2/PP2QPPP/R1BR2K1 b kq - bm Nd5; am e5; id "Crownforge lantern R27 Black"; hmvc 5; fmvn 12;
```

### Opening comparison without outcome selection

We used [all 24 starting positions](OPENING-TEST.md), including
positions where all three engines chose the same move. For each
build we searched 150,000 nodes from White's perspective with full
history. Every distinct move received separate restricted reference
searches. [Raw results](runs.json) and [averages](transfer.json)
include ties as zero.

| Change | Moves changed | Mean at 240,000 reference nodes | Mean at 1.2 million | Better, equal, worse at 1.2 million |
| --- | ---: | ---: | ---: | --- |
| Capture history | 4/24 | +0.29 cp | −2.29 cp | 1, 20, 3 |
| Interior reduction | 4/24 | +1.04 cp | −2.42 cp | 1, 20, 3 |

Both small positive averages reversed. At offset 51 both trials
chose Rd1 instead of the control's e4. The deeper restricted
scores were −56 and +6 cp respectively. This was the only loss
of 30 cp or more at both budgets for each trial. Neither trial
achieved a gain that large at both budgets. The sample is small,
and the two changes share several decisions. Keep both offline.

## Fresh positions for subsequent work

The invasion book is exhausted. The [new development book](development.pgn)
has 64 synthetic openings from 211 attempts with seed 594088601.
We rejected 143 on the first stage and four after a second screen.
The [provenance and lines](book.json) cover 23 prior books including
the parallel research history. Both ply-eight and ply-sixteen
positions were screened for overlap, including color and file
reflections. All 128 fingerprints are distinct. Native Stockfish
checked each accepted position at 24,000 and 96,000 nodes within
±35 cp. The [second scores](book-check.json) range from −33 to +34.
These evaluations are approximate. No game here used this new book.
Start subsequent work at offset zero.

The [synthetic ledger](../lantern/ledger.json) remains at 50,742,947
distinct exercises. Game turns, opening proposals, puzzle repeats
and search nodes do not increase that number. No release or public
strength claim follows from this study.
