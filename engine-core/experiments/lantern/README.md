# Checking for mate before accepting a static evaluation

**Keep the existing engine.** Crownforge lost all 16 games to
full native Stockfish 19. The quiescence change scored 11½/24
against the integrated control. A separate move ordering trial
produced a small gain on one tactical test. It did not play in
either match. No changes to the live engine.

[Plan locked before play](https://github.com/eqqorin/grandmaster-academy/commit/cff1524500f4c9308160644a413b7750745bb603) ·
[Replication instructions](REPRODUCE.md) · [Game hashes](matches.json) ·
[Reference PGN](lantern-external.pgn) · [Reference log](lantern-external.jsonl) ·
[Control PGN](lantern-parent.pgn) · [Control log](lantern-parent.jsonl)

## Games with the quiescence change

[The previous match](../rim/README.md) combined two changes. This time
we tested just the immediate mate check in sparse positions near the
root, without the pruning exception. [Build hashes and schedule](MATCH.md)
identify each engine. Every opening started after 16 shared plies from
the [screened book](../invasion/book-check.json). Each engine played
both colors. No game or time overrun was dropped.

| Opponent | Book offsets | Wins | Draws | Losses | Pairs won, tied, lost | Two-sided sign test |
| --- | --- | ---: | ---: | ---: | --- | ---: |
| Stockfish 19 at 250 ms per move | 20–27 | 0 | 0 | 16 | 0, 0, 8 | 0.0078125 |
| Integrated control at 24,000 nodes per move | 28–39 | 9 | 5 | 10 | 0, 11, 1 | 1 |

The [paired result](paired.json) clearly favors Stockfish here.
Only one internal opening decided the score. Neither sample supports
releasing this change. [Python](verified.json) and [chess.js](replay.json)
verified the games, including 5,400 plies in the two PGNs. All 16
external games ended in checkmate.

Each external engine used one thread on CPU 6. The reference ran at
skill 20, rating limit disabled, pondering off, with network
`nn-1a298aa575a0.nnue`. Every [recorded turn](turns.json) returned
a positive depth and node count. On shared hardware, the median
elapsed times were 243.71 ms for Crownforge and 257.08 ms for
Stockfish. Each had two turns of at least 500 ms. Across the first
15 moves per side after the book, their median reported search
depths were nine and fourteen plies. Depth and node conventions vary
by engine.

Ten external and all 24 internal games reached a searched
position with at most twelve pieces. Eight internal opening pairs
had identical moves with colors reversed. The other four had their
[first differences](divergence.json) at 4, 4, 12 and 4 pieces.
Only offset 36 changed the match score, with one loss and one
repetition draw. On ply 86, the candidate played h6 and the
control played h5. The [restricted searches](deltas.json) valued
h6 relative to h5 at −3 cp at 60,000 nodes and +25 cp at 240,000.
That evidence does not identify h6 as the losing move.

The [complete recount](all-external.json) independently rechecked
47 external game files. There were **0 wins, 3 draws and 853 losses**
across 428 pairs. The archive covers multiple Crownforge versions,
two native reference binaries and three time budgets. This is a
historical record. A competitive strength claim still requires a
separate preregistered test and independent replication. The next
unused [development opening](../invasion/development.pgn) is offset
40. No authorized offline Torch binary was available.

## Did the games contain a missed win?

The [postgame scan](CHANCES.md) tested all 708 Crownforge turns
after the shared opening using full histories and a fresh native
reference search. At 20,000 nodes, ten games had a positive peak.
At 250,000 nodes, seven of those same positions still scored above
zero. The table shows the top four by the second search, with their
unrestricted [2.4-million-node results](peaks.json). Forced moves
were evaluated separately at 1.2 million nodes, from the mover's
perspective. All numbers are centipawns.

| PGN round and color | Ply | Played | Deep reference | Deep score | Forced played | Forced reference |
| --- | ---: | --- | --- | ---: | ---: | ---: |
| 21 White | 17 | Be3 | Re1 | +5 | −26 | +26 |
| 23 Black | 18 | Ne4 | Nc6 | +17 | +8 | +18 |
| 26 Black | 18 | Bxc3+ | Bxc3+ | +18 | +12 | +12 |
| 24 White | 19 | e5 | Qd2 | +28 | +23 | +25 |

All four occurred by ply 19. The largest confirmed *estimate* in
these four unrestricted probes was +28 cp. Selecting the most
optimistic early estimates biases the sample. The scan did not
establish a missed win and cannot rule one out. [Raw searches](chances.json)
include all turns, alternative reference moves and both offline
Crownforge builds at 600,000 nodes. Neither build suggested Re1
in round 21. This position is useful for diagnosing early rook
placement, with fresh positions needed for testing any general change.

## Independent capture history experiment

The [trial](CAPTURES.md) starts from the same control and introduces
a [bounded history table](captures.rs) with 4,608 signed 16-bit
entries. The color, mover, destination and victim identify a capture.
Real full-search cutoffs reward the successful move and penalize
earlier failed captures once per key. The [patch](inject.py) limits
the adjustment to ordering, with no history retained across searches.
The build passed [79 Rust tests and strict Clippy](build.json) and
[1,279 native and WebAssembly comparisons](parity.txt).

| Regular tactic set | Control | Capture history | Gained | Lost | Capture keys alone, out of 406 |
| --- | ---: | ---: | ---: | ---: | --- |
| 10,000 nodes | 1,149 | 1,152 | 4 | 1 | 368 to 369 |
| 60,000 nodes | 1,198 | 1,198 | 2 | 2 | 380 to 380 |

The [changed hits and failures](casework.json) are retained. These
tests use the existing 1,279 positions. None increases the puzzle
count. The small gain at the lower budget did not persist.

### Why identical budgets can yield different answers

We replayed five [previous mistakes](../invasion/confirmed.json)
with full game histories and cold searches. The [measurements](observations.json)
reuse the previous control scores and add new choices as needed.
Each difference below compares the trial with the control in
centipawns from the mover's perspective, with the reference
restricted to each move for 2.4 million nodes. Positive favors
the trial. These are selected cases.

| Prior game | Original node budget | Control and trial | Difference | At 600,000 nodes | Difference |
| ---: | ---: | --- | ---: | --- | ---: |
| 6 | 188,288 | Qc8 and b6 | −135 | Both b6 | 0 |
| 9 | 95,360 | Both Bf4 | 0 | Rd1 and Bf4 | −13 |
| 10 | 47,616 | Both a5 | 0 | Both Qe7 | 0 |
| 19 | 220,224 | Both Re8 | 0 | Both Re8 | 0 |
| 23 | 147,136 | Rf8 and d6 | +96 | d5 and h6 | +69 |

A [follow-up at fixed depths](DEPTH.md) reproduced all 20 choices
at the reported depths. The two differences at the original
budgets disappeared when both builds completed the same iteration.
In game 6 both changed to b6 at depth ten, which cost the trial
166,604 nodes and the control 238,080. In game 23 both changed
to d6 at depth nine, costing 110,047 and 178,207 nodes respectively.
An extra ply helped once and hurt once. The two differences at
600,000 nodes remained at the shallower common depth.
[All iterations](depths.json) and [comparisons](comparison.json)
include the unchanged decisions.

## New synthetic mate problems

The [generator](generate.py) examined 1,048,576 placements of
KQRP against kqp. Of 391,940 screened positions, **6,913** met
the full criteria. White has at least two legal captures and
only one first move forces mate in two. That move must be a
capture. [Independent proof](proof.py) covered every legal first
move, 239,126 alternatives and 15,514 defenses to the solutions.
It checked the absence of a faster finish and overlap with the
regular bank and earlier seven-piece sets. Earlier smaller material
classes cannot have the same placements.

[Positions](keys.txt.gz) · [Proofs](verified-keys.json.gz) ·
[Control searches](control.json.gz) · [Capture searches](trial.json.gz) ·
[Counts and changes](ledger.json)

| Nodes | Correct first move, control | Correct first move, trial | Complete mating line, control | Complete mating line, trial |
| ---: | ---: | ---: | ---: | ---: |
| 256 | 5,114 | 5,114 | 225 | 225 |
| 1,024 | 6,257 | 6,257 | 6,178 | 6,178 |
| 10,000 | 6,913 | 6,913 | 6,913 | 6,913 |

A complete line requires a reported mate in two, the unique key,
a legal defense and an actual checkmate after three plies.
There were no incomplete searches or incorrect short mate claims.
Equal totals hide one gain and one loss at 1,024 nodes.

* In 869369, the trial found 1. dxc6 Kb8 2. Qh8# in 1,010 nodes.
  The control searched 1. Qh8+ instead and needed 1,036 nodes to
  finish the correct line at the higher budget.
* In 748828, the control found 1. Rxd7 c5 2. Qb7# in 1,022 nodes.
  The same mate follows 1...c6. The trial chose 1. Qxd7+ at the
  lower budget and needed 1,055 nodes to find the rook capture.

[Control WebAssembly](control-wasm.json) and [trial WebAssembly](trial-wasm.json)
matched all 41,478 native searches in nodes, depth, mate distance
and line. Both passed depth-four perft from the start and Kiwipete.
The 24,397,895 native nodes and all reruns are separate from the
**50,742,947 distinct synthetic exercises** in the [ledger](ledger.json),
up from [50,736,034](../invasion/count.json). The new exercises
measure short tactical finishes. They supply no game results.
