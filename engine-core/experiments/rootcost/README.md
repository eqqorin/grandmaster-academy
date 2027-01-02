# Revisiting a costly quiet move

**Keep firstpass as the control.** Promoting one quiet alternative
passed an opening screen but did not establish a playing-strength gain.
All changes are confined to an offline build. No deployment.

## Paired matches

The [pregame record](https://github.com/eqqorin/grandmaster-academy/commit/f5df24252b15009e01acddc52c7a127f593ff139)
fixed the [schedule](MATCH.md), [native binaries and sources](screen.json)
and 32 fresh openings. The [logs](matches.json) and [independent replay](replay.json)
cover 7,934 plies in all 64 games. Both sides played each opening.

| Opponent | W | D | L | Points | Pair wins, ties, losses |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Stockfish 19](rootcost-external.pgn) | 0 | 0 | 24 | 0/24 | 0, 0, 12 |
| [Firstpass](rootcost-parent.pgn) | 12 | 14 | 14 | 19/40 | 6, 7, 7 |

Stockfish won all 24 games by checkmate. [Reference verification](verified.json)
covers the native Stockfish 19 binary, one thread, Skill Level 20,
UCI_LimitStrength false, nn-1a298aa575a0.nnue and pondering off.
Both ran on CPU 6 with 150 ms requested per move. Median elapsed
times were 146.44 ms for Crownforge and 153.69 ms for Stockfish.
In the [timing logs](cumulative.json), 22 Crownforge and 19 reference
turns took at least 300 ms. All were retained. Each of the 1,073
[Crownforge turns](stages.json) completed a search.

The internal match gave each side 24,000 nodes per move. A
[two-sided paired sign test](paired.json) gives p = 1 with only 13
decisive opening pairs. A one-point deficit is inconclusive.

## Which moves changed in the games?

We preserved the complete move history through the first divergence
of each internal pair. All 20 pairs diverged. The [reference lines](splits.json)
scored each observed option separately from its own root. At 200,000
nodes the median change was −6.5 cp and at 1,200,000 it was −5 cp.
The [comparison](differences.json) found five losses of at least 30 cp
at both budgets and no gains of that size at both. These are selected
positions reached during play. They have a different distribution
and search budget from the earlier pilot.

| Opening offset | Trial | Firstpass | Change at 200k | Change at 1.2M |
| --- | --- | --- | ---: | ---: |
| 168 | 11...Be6 | 11...Bf5 | −38 | −36 |
| 171 | 11...a5 | 11...Nc6 | −46 | −73 |
| 177 | 9.Qg3 | 9.Qf4 | −31 | −39 |
| 178 | 12...Bc7 | 12...b6 | −59 | −53 |
| 182 | 10...Re8 | 10...exd4 | −107 | −62 |

## Why revisit an expensive move?

A change in the order of two close alternatives coincided with the
[previous switch at offset 142](../leaves/replies/README.md).
[Research on root reordering](https://webdocs.cs.ualberta.ca/~tony/ICCA/ICCA-Review.pdf)
motivated measuring how much search each move took. The [scratch
implementation](build.py) counts all nodes for each quiet move
in the current root search, including retries. Two [fixed-size
records](cost.rs) suffice to keep the costliest alternative after
excluding the winner. Once a depth of at least three completes,
the next iteration tries it ahead of ordinary quiet moves.
It leaves the hash move, promotions and non-losing captures ahead.
A failed window clears the partial ranking before retrying.
The score, history updates and interior ordering rules are unchanged.

The [predefined pilot](https://github.com/eqqorin/grandmaster-academy/commit/f7c76affeb95e944e96be8fa9447b1652c0e5c2d)
used 96 earlier synthetic positions with White to move after 16 plies.
At 150,000 nodes per build, [26 positions](moves.json) changed moves.
Every change received separate [forced reference searches](scores.json)
at two budgets. All 70 agreements count as zero in the averages.

| Nodes per choice | Better | Worse | Equal among changes | Mean gain across 96 |
| --- | ---: | ---: | ---: | ---: |
| 200,000 | 17 | 9 | 0 | +1.14 cp |
| 600,000 | 14 | 11 | 1 | +1.43 cp |

The [pilot](summary.json) met the predefined conditions for playing
the matches. The sample is too small and too specific for an Elo claim.
The original ordering test failed before the hint was connected.
Afterward, [77 Rust tests](lock.json) and Clippy passed. Native and
WASM search matched in [1,279 comparisons and depth-four perft](parity.txt).
See [the reproduction guide](REPRODUCE.md).

## Cumulative record

[Independent recount](all-external.json) across 40 studies and two
native Stockfish 19 binaries gives **0 wins, 2 draws and 702 losses**
over 352 pairs. Of 23,594 logged Crownforge turns in 540 games, 15
had no completed search. This ledger combines different Crownforge
versions and time budgets. The next unused development opening
is offset **184**.

The total remains **32,629,816 verified distinct synthetic puzzles**.
Replayed games, repeated positions, diagnostic probes and search
nodes add no puzzle credit. No authorized offline Torch was available.
