# Mate-search match and early decisions

Crownforge lost all 16 games to full native Stockfish 19.
The combined mate changes scored 12/24 against the integrated
Crownforge control. Keep both changes experimental. The [previous
gain](../invasion/transfer.json) of 103 forced finishes at 1,024
nodes did not produce an advantage here.

[Frozen plan](https://github.com/eqqorin/grandmaster-academy/commit/93f3f9cddb30b5b0beb9b6359b68e5d5fe1e1e3e) ·
[Reproduce](REPRODUCE.md) · [External games](rim-external.pgn) ·
[Parent games](rim-parent.pgn) · [External logs](rim-external.jsonl) ·
[Parent logs](rim-parent.jsonl) · [Hashes](matches.json)

## Games

The [book](../invasion/book-check.json) was screened before play.
We used both colors from each position. Both engines in the external
match used a single thread on the same CPU and 250 ms per move.
Stockfish 19 used skill 20, no rating limit, no pondering and network
nn-1a298aa575a0.nnue. No opening, move, search failure or loss was
removed. [python-chess](verified.json) and [chess.js](replay.json)
agreed on the results. The two PGNs contain 5,431 plies including
opening moves.

| Opponent | Offsets | Wins | Draws | Losses | Pairs won / tied / lost | Two-sided sign p |
| --- | --- | ---: | ---: | ---: | --- | ---: |
| Stockfish 19 | 0–7 | 0 | 0 | 16 | 0 / 0 / 8 | 0.0078125 |
| Control at 24,000 nodes | 8–19 | 8 | 8 | 8 | 2 / 8 / 2 | 1 |

All external games ended by checkmate. The internal match had 16
checkmates, four repetitions and four fifty-move draws. The
[paired tests](paired.json) are exploratory. The [archive](all-external.json)
on this branch covers **0 wins, 3 draws and 837 losses** in 420 pairs
with different clocks and builds. Other branches are separate.
Offset 20 is next in the [book](../invasion/development.pgn).
There are no new synthetic positions in the puzzle count.
The [ledger](../invasion/count.json) stays at **50,736,034**.

## What changed on the board

[Turn records](turns.json) show a positive node count and completed
depth for every move. On this busy shared host Crownforge's median
move time was 249.91 ms with four moves at or above 500 ms.
Stockfish's median was 264.55 ms with six such moves. On the first
15 decisions per side, median depth was seven plies for Crownforge
and thirteen for Stockfish. The two programs count nodes differently.
We used elapsed time for external play and fixed nodes for internal
play. Timing changes prevent direct comparisons with previous batches.

Only nine of the 16 external games and 22 of 24 internal games reached
a searched position with twelve pieces or fewer. The mate test can
also activate after captures inside the search.

In seven of twelve internal pairs, the full move sequences agreed
after colors were reversed. All five [first differences](divergence.json)
occurred with twelve pieces or fewer. On offsets 10, 12 and 18, cold
Stockfish searches restricted to each move preferred the control by
at least 30 cp at both 60,000 and 240,000 nodes. No challenger move
cleared this threshold in the other direction. These evaluations are
sensitive to search depth and include positions with large advantages.

In a [separate replay](sensitivity.json) the control and the combined
trial reproduced all five decisions at 24,000 nodes. With the
quiescence change alone, all five moves matched the control.
The pruning exception accounts for these first differences in
this comparison. At 96,000 nodes all three builds agreed on four
positions. Offset 12 still differed. At 480,000 reference nodes,
the original trial move was 71 cp worse on that offset. The
disadvantages on offsets 10 and 18 shrank to 28 and 22 cp.
The [raw follow-up](parts.json) includes each distinct move. Keep
the quiescence-only idea separate for further testing.

## Separate experiment on search depth

[The scout experiment](SCOUT.md) reduces depth by one ply at
ordinary non-principal nodes with no stored move and at least
sixteen pieces. It excludes shallow nodes, the root, its first
reply, checks, null branches and other sensitive cases. It stores
the reduced depth. This candidate did not play in either match.

[Raw searches](observations.json) · [Cases and bank](scouting.json) ·
[Build checks](build.json)

We replayed all five [previous cases](../invasion/confirmed.json)
with full history. Cold, fixed-node decisions can differ from moves
in the original timed games. Each row compares two cold searches
at the exact node count originally reported, then at 600,000 nodes.
These are selected positions. The gaps come from separate restricted
2.4-million-node Stockfish searches, from the moving side's perspective.

| Earlier game | Original nodes | Control / trial | Difference in cp | At 600,000 nodes | Difference in cp |
| --- | ---: | --- | ---: | --- | ---: |
| 6 | 188,288 | Qc8 / Qc8 | 0 | b6 / Qc8 | +135 |
| 9 | 95,360 | Bf4 / Bf4 | 0 | Rd1 / Bf4 | −13 |
| 10 | 47,616 | a5 / a5 | 0 | Qe7 / Qe7 | 0 |
| 19 | 220,224 | Re8 / Re8 | 0 | Re8 / Re8 | 0 |
| 23 | 147,136 | Rf8 / d6 | +96 | d5 / d5 | 0 |

The trial reached one more completed ply in six of ten comparisons.
It found 9…d6 at the original budget and lost it again at 600,000
nodes. Neither version found 20…Nxe2+ at either budget.

At 10,000 nodes the scout and control solved the same 1,149 out
of 1,279 regular puzzles. At 60,000 both solved the same 1,198.
The median completed depths were six and nine for both builds.
The extra ply in selected positions did not extend to a higher
median depth or broader tactical gains.

The separate build passed 78 Rust tests, strict Clippy, perft to
depth four and all 1,279 native/WASM comparisons at 10,000 nodes.
These tests do not establish a rating gain. The website and engine
defaults remain unchanged.
