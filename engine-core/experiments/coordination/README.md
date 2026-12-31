# Quiet mates and central king safety

Crownforge lost all 44 games to full native Stockfish 19. The corrected search found all 116,849 shortest mates in a narrow family of five-piece positions. These results fit together. In [a review of the actual games](opportunities.json), the 24 games using either mate build had **zero eligible turns** in 981 Crownforge decisions after the openings. The other 20 games included 22 eligible positions in 916 turns. None of those had mate in one or two. A better finish cannot rescue the earlier decisions that lost these games.

The [combined trial](PLAN.md), [mate trial](PROOF-PLAN.md) and [follow-up](FOLLOW-UP.md) were planned locally before their respective matches. These are development runs. All evaluation changes and the new search stay in separate experimental builds.

## Match results

Each opening was played in both colors. Offsets are zero-based in the [development book](../forks/development.pgn). The scores below are from the trial's perspective. See the [match records](matches.json) for binary and file hashes, measured timing, paired results and terminations.

| Trial | Opponent | Offsets | Per move | Wins | Draws | Losses |
| --- | --- | --- | --- | ---: | ---: | ---: |
| [Combined](coord-external.pgn) | Stockfish 19 | 62–71 | 150 ms | 0 | 0 | 20 |
| [Combined](coord-quick.pgn) | Default | 72–95 | 12,000 nodes | 18 | 18 | 12 |
| [Combined](coord-correct.pgn) | Correction history only | 96–107 | 12,000 nodes | 10 | 5 | 9 |
| [Initial mate search](proof-external.pgn) | Stockfish 19 | 108–113 | 150 ms | 0 | 0 | 12 |
| [Initial mate search](proof-quick.pgn) | Default | 114–121 | 8,000 nodes | 6 | 4 | 6 |
| [Corrected mate search](shorter-external.pgn) | Stockfish 19 | 122–127 | 150 ms | 0 | 0 | 12 |
| [Corrected mate search](shorter-quick.pgn) | Default | 114–121 | 8,000 nodes | 6 | 4 | 6 |

All 148 games were replayed, including 19,204 plies with the opening moves. The second run of offsets 114–121 repeated the same 16 lines. It adds no independent evidence. All 128 openings in this book have now been used across the studies.

The [reference audit](verified.json) checks the native binary, network, settings, opening pairs and results. Both sides used one thread on CPU 6 with one timed game at a time. Stockfish used skill 20 with strength limiting and pondering off. Actual median response times were 147–150 ms for Crownforge and 155–159 ms for Stockfish after rounding. Other work ran on the shared host. All 44 games ended in checkmate. The internal matches used two games concurrently and fixed node limits. They give no rating estimate. A strength claim would need a preregistered paired test against the current full native release and independent replication on unused balanced openings.

## Exact compositions

The [generator](../../examples/quiet_mates.rs) screened 1,609,363 distinct positions with White to move. The black king is on a8–d8, the white king on rank six at distance two or three, the white queen on any free square, the white pawn on ranks two to six and the black pawn on ranks two to seven. Neither king starts in check. No initial en passant target or castling rights are present.

A solution must be the only move forcing mate in at most two, with no mate in one. It cannot start with a capture, promotion or check. Every legal reply, including underpromotions, must permit immediate checkmate. Stalemate fails. The [seven shards](sweep.json) contain 116,849 distinct solutions across 900 arrangements of kings and queen. Pawn variations are correlated. These are legal diagrams without a claim of historical reachability from the initial game position.

Each ten-byte record has five square numbers in black king, white king, queen, white pawn, black pawn order, a four-byte UCI move and a reply count. Strict ordering by white king, black king, queen and pawns prevents duplicates. [An independent python-chess replay](crosscheck.json) verified every key against all 278,230 defenses. Of these puzzles, 81,936 have multiple replies. A seeded [sample of 384](quiet.json) also rechecked all alternative first moves independently, with one position per sampled king and queen arrangement. Five sampled positions overlap the 32-position [pilot](pilot.json).

## Search results

The [runner](all_keys.rs) submits only the position to a fresh native search with a 4,000-node limit. It checks the returned move, score, budget and legal variation against the key afterward. A reported mate in two must end in checkmate on ply three. [Full results](full.json) include missed keys and node counts.

| Search | Correct key and mate in two | Total nodes | Most nodes for one position |
| --- | ---: | ---: | ---: |
| Default | 39,461 | 386,660,037 | 4,000 |
| Initial mate search | 116,846 | 42,182,551 | 4,000 |
| Corrected mate search | 116,849 | 42,171,526 | 890 |

The default also reported 13,916 mates in three and 396 mates in four. A missed shortest mate can still be a winning line. The [bounded search](mate_probe.rs) follows completed depth one on the main worker at full skill for requests of depth three or more. It requires at most eight pieces, an attacking queen or rook and a defending king on an edge. It spends up to 1,536 nodes inside the normal time and node allowance. It verifies every legal defense before returning a line. Draws, stalemate and interrupted proofs cannot justify a mate score.

The first version skipped the proof whenever it saw any mate score. Three positions already showed a longer mate at depth one. In the first, it played e7+ and announced mate in three. Kb6 forces mate on the next move. The [correction](build_proof.sh) skips a proof only for a positive mate in at most two. [Regression tests](shorter.rs) cover all three misses, immediate mate and interruption.

| On 384 positions | 500 nodes | 4,000 nodes | 10,000 nodes |
| --- | ---: | ---: | ---: |
| Default or combined, correct first move | 64 | 213 | 341 |
| Default or combined, confirmed mate in two | 55 | 213 | 341 |
| Either mate search, both measures | 367 | 384 | 384 |

The [corrected sample](quiet-shorter.json) uses the same positions. This sample gives equal weight to selected king and queen arrangements, so its accuracy differs from the full enumeration.

[An additional test](transfer.json) used Black to move with a queen or rook and knight against a king and pawn. The [independent generator](transfer.py) selected 64 quiet mates for each attacking piece without consulting either build. At 500 nodes the default proved 22 of 128 and the correction proved 126. At 4,000 nodes the scores were 93 and 128. These small, deliberately constructed sets measure short mates only.

The two families add **116,977** distinct verified puzzles to the [9,359,677 earlier forks and skewers](../forks/README.md). Material and the side to move separate the families. The total of **9,476,654** excludes rejected positions, repeated searches and nodes. Normal search ran on every new mate position and on samples of the earlier families.

## Middlegame checks

The combined build enables correction history on the [central exposure trial](../center/README.md). On 1,279 standard puzzles it solved [1,152 against 1,149](coord-10000.json) at 10,000 nodes and [1,165 against 1,163](coord-20000.json) at 20,000. Both gains include regressions. The [initial](proof-10000.json) and [corrected](shorter-10000.json) mate searches each tied the default at 1,149 with no changes to which puzzles were solved.

The [three earlier decisions](decisions.json) were replayed at 60,000, 240,000, 960,000 and 3,840,000 nodes. The combined build missed 18…h6 at every budget, found 19…Bc5 at the three larger budgets and found 22…O-O only at 240,000. At the largest budget it still preferred 22…Rg8. The earlier disagreement remains unresolved.

A [post-match screen](failures.json) found an early defensive mistake in 28 of the 44 games. It stops at the first qualifying decision per game within 72 plies. The [screen](../../scripts/defensive_decisions.py) uses 6,000-node estimates and a second comparison at 110,000 nodes, with a minimum loss of 90 centipawns at the second pass. Its median flagged ply was 30.5. These evaluations are approximate. A game without a flag can still contain mistakes.

Round 66 ended after 17…e5 18.Qxh7#. In [fresh retries with game history](fallback.json), the default and combined builds both returned 17…e5 when a one-node cap left them at depth zero. Both avoided immediate mate at all ten larger budgets. This isolates a risk in the first-legal fallback. The original game log records totals for nodes and depth, so the actual depth on that turn is unknown. The [runner](../../scripts/gauntlet.py) now saves nodes and depth in ply order. Its [report](../../scripts/match_report.py) checks totals and distinguishes missing information from a reported zero depth. The old logs remain readable.

## Reproduction

Use a full Git checkout with commits `dc69473`, `98e4d6a`, `72877b9` and `1964b9a`. Linux, GNU tools, patch, Python with python-chess, Rust with the wasm32-unknown-unknown target, wasm-bindgen 0.2.100 and Node are required. These runs used rustc 1.101.0. Set `REFERENCE` to the absolute path of the full offline Stockfish 19 binary and `CORE` to an available logical CPU. From the repository root run the following.

```bash
bash engine-core/experiments/coordination/reproduce.sh
```

The [script](reproduce.sh) creates the original control and three variants in temporary directories, plus the [correction-history comparison build](correction.patch) from before the UCI hint and neural changes. All five UCI executables were reproduced byte for byte here. It verifies the composition stream and full-search summary, exercises the browser and native builds and replays the archived games. Native hashes may differ with the host or toolchain. Verification of the original reference archive requires the exact binary in [the manifest](verified.json). Timed games can vary across runs. The compressed browser asset on the research branch is built with default settings, with no experimental search enabled.

Local checks included 63 Rust tests each on the combined and initial mate builds and 65 on the follow-up. All three passed native and browser parity for 1,279 positions at 10,000 nodes and perft to depth four. The default passed release verification, 61 Rust tests and 20 Node tests. The mechanical Clippy cleanup produced no search differences on the same 1,279 positions.
