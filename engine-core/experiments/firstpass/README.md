# Crownforge’s first completed search and emergency choices

**Stockfish 19 won all 24 games by checkmate.** Every Crownforge turn
completed a search, so none of these games measured the new emergency
selector directly. This [experimental build](screen.json) remains off
the live site.

## What changed

A [logical reset](apply.py) advances the private transposition table's
generation instead of clearing all 131,072 slots. A stale entry cannot
answer a probe or block replacement. On counter wrap every slot is
cleared. The shared browser protocol is unchanged. The new native
instrumentation records time to the first completed iteration.

For an interrupted search without any completed depth, the existing
material, check, escape and capture order still has priority. For ties,
the [trial](tie.py) now evaluates the resulting board from the mover's
perspective. This is a static move choice with zero search credit.

The [plan](https://github.com/eqqorin/grandmaster-academy/commit/e006eceead06d850dc40aed26880845b7509ab22)
preceded the tests. Both changes passed their respective selection
rules. The [test record](tests.json) has 74 passing Rust tests, including
start position, Kiwipete, expired deadlines and generation rollover.
Clippy passed with warnings denied. Native and browser searches matched
on 1,279 positions at 10,000 nodes, and browser perft passed at depth 4.

## New exercises

[Enumeration](keys.json) covered 59,489,752 eligible five-piece positions
with Black to move against two white pawns on one file. The previous
corpora used different material or different pawn files. Strict order
on material and square placement rejects duplicates. Mirror images
with different placements count as separate positions. The generator
kept only unconditional positions with at least three legal moves and
exactly one win or exactly one draw with all other moves losing.

The [complete move comparison](masks.json) matched the origin, destination
and outcome of all 95,593,902 legal moves in the retained positions.
Crownforge and Fathom generated moves separately using the same WDL
data. Python independently read the tablebases for 28,867 moves on a
stratified sample of 2,048 positions. Both emergency selectors agreed
with their native drivers on that sample. The [final build](compare.json)
also reproduced its selected answers.

| Emergency decisions | Positions | Previous correct | Trial correct | Gained | Lost |
| --- | ---: | ---: | ---: | ---: | ---: |
| Only win | 1,655,828 | 800,702 | 813,397 | 34,237 | 21,542 |
| Only draw | 5,189,540 | 1,844,720 | 2,482,206 | 699,050 | 61,564 |
| All new | 6,845,368 | 2,645,422 | 3,295,603 | 733,287 | 83,106 |
| Older exercises retested | 9,116,750 | 4,500,832 | 5,263,784 | 973,734 | 210,782 |

The [new set](answers.json) rose from 38.65% to 48.14%. Only draws
account for 637,486 of the 650,181 additional correct answers. One
regression has a rook on a1 under attack. The older move Rc1 holds
the win, but the trial's Kd2 allows Kxa1 and a draw. All four
[previous groups](legacy.json) improved overall. The total is
**32,629,816 distinct verified synthetic puzzles** after adding
6,845,368 to the [previous 25,784,448](../rookrace/keys.json).
The transfer test, replayed games, probes and search nodes add zero.

## Reliability

On the 15 [historical stalls](expired.json) the emergency move changed
five times. [Reference searches](stalls.json) at 600,000 nodes per
alternative scored four higher. In the remaining case both alternatives
were forced losses by mate and the new choice shortened the defense.

[Eight alternating rounds](times.json) on CPU 6 compared 120 pairs of
12,000-node requests with complete histories. Moves, lines, depths,
scores and node counts matched. [Medians](latency.json) in milliseconds
are measured inside the native driver from request submission, with
the table column isolating its own setup.

| Scope | Measurement | Parent | Trial |
| --- | --- | ---: | ---: |
| Subsequent 112 | Table reset | 0.12603 | 0.00004 |
| Subsequent 112 | Ready to search | 0.18966 | 0.06066 |
| Subsequent 112 | End | 11.454 | 9.927 |
| All 120 including initial allocation | End | 11.662 | 9.993 |

These small timings are machine-dependent. The tagged reset did not
remove the first allocation. The change in total wall time exceeds the
direct reduction in table time, so this pilot cannot attribute the
whole difference to the reset.

## Match

[Commit 35e8355](https://github.com/eqqorin/grandmaster-academy/commit/35e83555cab1288a3ed7f52cc692e287da6c5cf0)
froze the [schedule](MATCH.md), native binary hashes, book and
measurement code. Both engines used one search thread on CPU 6 with
150 ms requested per move. Stockfish used Skill Level 20, strength
limiting off, pondering off and nn-1a298aa575a0.nnue. Each opening
at offsets 12–23 was played with reversed colors. The [manifest](matches.json)
records the [PGN](firstpass-external.pgn) and [move log](firstpass-external.jsonl)
digests. [Python](verified.json) and [JavaScript](replay.json) verified
the complete series of 2,486 plies, including the opening moves.

All 1,045 Crownforge turns and 1,057 Stockfish turns had positive
depth and nodes. The median [time to a first iteration](stages.json)
was about 0.166 ms, with a maximum of 107.945 ms. This metric combines
time to native entry with the interval from search start to the first
completed depth. Median external turn time was 145.41 ms for Crownforge
and 152.81 ms for Stockfish. Respectively 20 and 13 turns took at
least 300 ms. On those 20 Crownforge turns the median time outside
the measured native interval was 243.85 ms. That includes protocol
and scheduling delays. Their individual contributions are unknown.

[Search records](turns.json) contain 164,194,152 Crownforge nodes and
80,614,627 Stockfish nodes. Over the first ten decisions each side
made after the opening, reported median depths were 9 and 15 plies
respectively. Engine-specific depth and node counts are descriptive.

## Where the searches disagreed

[All 48 early decisions](starts.json) were resampled at 12,000,
150,000 and 600,000 nodes. Separate reference searches of 300,000
nodes selected a move, then evaluated each candidate as a forced
first move with a fresh search. We kept signed differences, including
seven negative gaps for the played moves. Search scores are estimates.

Two of the actual choices were at least 75 cp below the preferred
move, with a gap still that large at 600,000 nodes. The [follow-up](deep.json)
used 2.4 million nodes per request on both positions.

| Position | Played | At 600,000 | At 2,400,000 | Reference | Deep gap for deepest choice |
| --- | --- | --- | --- | --- | ---: |
| Round 14, Black, move 9 | Na6 | Bg4 | Nbd7 | h5 | 100 cp |
| Round 18, White, move 10 | Qb3 | Qb3 | Qb3 | Qa4 | 29 cp |

For Black, the deeper forced scores were +21 for h5, −86 for Na6,
−79 for Nbd7 and −162 for Bg4. Investigate the kingside pawn advance
and the threats after Ng3. For White, the gap shrank from 89 to 29 cp
on confirmation. Only the first case remained above the threshold.
Neither is a new, independent test position.

A [short mate scan](tactics.json) found no Crownforge mate in one or
two. On round 24, 45...Kh8 allowed mate in two. Four knight moves
postponed it. [Rechecks](last.json) found 45...Ne3 at 600,000 nodes
but the reference still reported mate after every legal move in all
four positions examined. A longer defense does not establish a draw.

[Repeat the checks](REPRODUCE.md) from the repository root. To
audit the additional analyses, run the following after setting the
same paths.

```bash
python3 "$FE/turns.py" | cmp - "$FE/turns.json"
python3 "$FE/last.py" --audit | cmp - "$FE/last.json"
python3 "$FE/deep.py" --audit | cmp - "$FE/deep.json"
```

## Development record

The [full recount](all-external.json) includes 35 series, 292 distinct
paired openings and 584 unique games across experimental builds and
two Stockfish 19 binaries. Crownforge has **0 wins, 2 draws and 582
losses**. Requested move times were 150 ms for 564 games, 250 ms for
12 and 350 ms for eight. Of 18,308 Crownforge turns across 420 games
with detailed logs, 15 had no search. No authorized standalone Torch
binary was available.

Next unused offset in the [development book](../rookrace/development.pgn)
is 24. Keep development data separate from any future preregistered
strength trial and independent replication. No rating claim, promotion
or deployment. [Reproduction and failures](REPRODUCE.md).
