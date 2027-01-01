# Rook versus pawn and the limits of draw recognition

**No win against Stockfish.** The static draw trial lost all 24
games by checkmate to native Stockfish 19. It tied the integrated
default 20–20. All 20 internal pairs followed identical moves
under color reversal. Leave the production engine alone.

[Study design](https://github.com/eqqorin/grandmaster-academy/commit/9d25a0dc6a032482a9c241fe6427ed18928400f7) · [Selection](https://github.com/eqqorin/grandmaster-academy/commit/5fe8471b94c71f5f2b122232946889414094b57d) · [Frozen match](https://github.com/eqqorin/grandmaster-academy/commit/e3f4216f1cd334768f4ba24f326899ca5c33db73) · [Reproduction](REPRODUCE.md)

## Paired development games

| Opponent | Pairs | Budget per move | W | D | L |
| --- | ---: | --- | ---: | ---: | ---: |
| [Full native Stockfish 19](rookhold-external.pgn) | 12 | 150 ms | 0 | 0 | 24 |
| [Integrated Crownforge control](rookhold-parent.pgn) | 20 | 24,000 nodes | 16 | 8 | 16 |

The [64 new synthetic openings](development.pgn) came from 213
proposals. Two separate screens limited the final positions to a
range of −30 to +31 cp at the second check. We excluded prior books
and the separate initiative studies, including horizontal and color
reflections at plies 8 and 16. The [engine hashes](lock.json) and
[pair order](MATCH.md) were fixed before play. Each engine had one
thread on the same CPU for the external match. Stockfish used maximum
skill, no strength limit and no pondering. The two search logs
([external](rookhold-external.jsonl), [control](rookhold-parent.jsonl))
include all turns. The [PGN replays](replay.json) cover 8,504 plies.
The [first divergence check](differences.json) found no move changes
between the two internal builds. [None of the games](reach.json)
reached KR versus KP on the board. This does not measure how often
the material appeared inside a search tree.

**Timing gate failed.** Median response times were 145.74 ms for the
trial and 152.99 ms for Stockfish. Respectively 17 and 21 turns
reached 300 ms. In the first game, 34.Bxc4 returned after 394.77 ms
with zero nodes and depth zero. A [cold retry](delay.json) with
2.4 million nodes selected 34.h4. The reference preferred h4 but
evaluated both moves as badly losing (−721 and −741 cp respectively
in the forced searches). The loss stays in the record. We cannot
infer the cause of the delay from the clock alone.

All external games were saved before a workspace disconnection.
Fourteen control pairs had been flushed in full. Only offsets 26–31
were run on recovery, using identical hashes, color order, node
limits and worker count. The [join](recover.py) checks every offset
and original opening before it emits the [combined log](recovery.json).
No unfinished games earn credit.

The [verified archive](all-external.json) now covers **752 games,
0 wins, 3 draws and 749 losses** across 42 series and 376 pairs.
This aggregates different Crownforge builds and budgets. It is not an
Elo estimate. There were 16 Crownforge turns without a search across
25,877 logged moves. The separate initiative runs are excluded.
No offline Torch binary was available. The next unused book offset
is 32. The synthetic puzzle total is **50,735,783**.

## What changed in the engine

The [earlier diagnostic](../pawnfilter/DRAW.md) suggested that one blind
spot was the exchange from two pawns against a rook to one pawn against
a rook. A local oracle could recognize the resulting draw. This time
Crownforge computes its own draw flags from the rules of chess. No
Fathom or Syzygy code or labels enter either build. No puzzle keys,
opening moves or stored solutions are visible to the engine.

The [generator](generate.cpp) normalizes the pawn to White on files
a–d. For each pawn rank it propagates wins, losses and draws through
legal king, pawn and rook moves. It reuses the integrated KPK generator
after a rook capture by the pawn side. Unresolved cycles are draws.
The promotion boundary matters because a new queen can still lose
to a rook. The independent [checker](validate.cpp) compares the bit
for every normalized legal diagram against local WDL. These are
validation states, **zero** additional tactical puzzles.

| Promotion assumption | Draw flags | False flags |
| --- | ---: | ---: |
| [Uncontested promotion wins for the pawn](rejected.json) | 1,197,780 | 18,399 |
| [Also require a draw assuming every such promotion loses](strict.json) | 246,095 | 0 |
| [Explicitly solve whether the rook can beat the new queen](validation.json) | 1,155,890 | 0 |

The final rule recognizes 95.36% of the 1,212,140 draws among 9,031,524
legal positions. It abstains on 56,250 draws. A blank bit says nothing
about which side is winning. The 1,572,864-byte lookup requires no heap
allocation or network access in search. The static arm returns zero
during evaluation only. The second arm returns zero immediately at a
verified interior node outside null-move search. Neither claims a game
draw. The match runner uses the actual game history.

## Five-man defense

[8,688,281 new diagrams](keys.json) survived screening of 41,636,929
eligible positions. Black has a knight, bishop or rook. White has one
pawn on a7–d7 and one on a different file on ranks 2–4. All have Black
to move, neither king in check and at least three legal choices.
There are 2,025,963 unique wins and 6,662,318 unique drawing defenses.
The advanced pawn fixes the reflection. Earlier promotion sets had a
rear pawn on ranks 5–6 or two pawns on the same file. Raw hashes,
order checks and independent [legal masks](masks.json) cover all
122,859,219 legal moves in the retained stream. The firstpass
[emergency policies](answers.json) were scored on every position.
The frozen comparisons below use the integrated default, including
the game history and two-pawn fixes.

| Cold search at 12,000 nodes | Control | Static | Interior |
| --- | ---: | ---: | ---: |
| [2,058 stratified puzzles](results.json) | 1,927 | 1,910 | 1,910 |
| [768 reserved rook puzzles](holdout.json) | 667 | 665 | 659 |

On the first sample the static rule gained 26 answers and lost 43.
For rook wins decided by a king move it improved from 93/128 to
107/128. For problems where only a capture saves a draw it fell from
119/128 to 103/128. The [interior rule](cut-results.json) gained 34
and lost 51. The [preselected tie break](choice.json) favored the
static trial. On the reserve it gained 26 and lost 28. An accurate
four-piece draw score can still leave a five-piece choice wrong.

The [default](parent-cases.json) chose 1…Ra4 in the Rf8 position
even after eight million nodes. The [static](trial-cases.json) and
[interior](cut-cases.json) trials still missed at 600,000 but both
found 1…Rf8 at 2.4 million and eight million. Round 193's 32.Ra4
appeared at 600,000 and both larger budgets on every build.
Both trials passed 75 Rust tests, Clippy with warnings denied,
1,279 native/WASM parity positions and perft through depth four.
Browser checks separately matched all 768 rook keys, including
depth, nodes and PV prefixes, plus both deep Rf8 decisions
([static](web-trial.json), [interior](web-cut.json)).

## Testing winning captures separately

A [follow-up plan](https://github.com/eqqorin/grandmaster-academy/commit/a1be41ae2c07ec7856320d5541fee38b0f063fad) tests one narrower change from the same
default. After a root capture, prefer a verified winning KR versus KP
trade. Use the marker only for the side that just captured, with the
pawn side to move and a zero halfmove clock. Apply it in emergency
selection and one ply below the root. Preserve terminal mate checks.
No draw flags from the earlier prototype enter this build.

The [first win generator](rejected-win.json) had 195 false wins.
Capturing the new queen with the king could leave the rook undefended
or the opposing king stalemated. The [correction](trade.py) checks
the resulting bare-king ending. Across the same 9,031,524 normalized
legal diagrams, the [new check](certificate.json) marked 6,973,240
of 6,995,847 wins for the rook with zero false positives. This is a
four-piece validation count, not a game result.

| [12,000-node tests](captured.json) | Positions | Default | Win rule | Gains | Losses |
| --- | ---: | ---: | ---: | ---: | ---: |
| Original sample | 2,058 | 1,927 | 1,929 | 2 | 0 |
| Previously seen reserve | 768 | 667 | 669 | 2 | 0 |
| Fresh rook sample | 768 | 683 | 686 | 3 | 0 |

The [zero-search comparison](emergency.json) found 890,421 correct
choices out of 2,716,174, up from 884,225. All 6,196 changes recovered
a unique winning move. The scanner preserved 1,368,012 complete
answers before interruption. The resumed output matched the partial
bytes at the boundary. Only the remaining 1,348,162 records were
completed after reconnection. No new puzzles are counted.

[Deep retries](capture-cases.json) still missed Rf8 at eight million
nodes. The winning capture rule has earned a separate game test.
It is not the engine in the 64 games above. No promotion or changes
to the live site are warranted by these results.

The winning-capture build passed 74 Rust tests, Clippy with warnings
denied, the 1,279-position browser parity suite and perft through
depth four. Separate [WebAssembly checks](web-capture.json) reproduced
the seven gains and matched all 2,304 rook decisions. Its browser
module was 691,710 bytes under deterministic gzip compression.
