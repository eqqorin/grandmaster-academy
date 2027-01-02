# Paired match for faster sliding attacks

Stockfish 19 won all 24 games by checkmate. One Crownforge move failed
the timing check. [Lower CPU time](../throughput.json) on an identical
search workload did not translate into a point in this series.

## Method and evidence

The [schedule](MATCH.md) and [binary hashes](screen.json) were frozen
in [commit 1c2c6b6](https://github.com/eqqorin/grandmaster-academy/commit/1c2c6b643b2d6a2d613072ce7cb2b3fd1f6f0c2a)
before play. The trial changes the sliding attack calculation of the
defensive parent. It has the same search and evaluation as that parent.
The rook evaluation is a separate experiment.

Each engine received one search thread on CPU 6 with 150 ms requested
per move. The [native reference](verified.json) used Skill Level 20,
strength limiting off, no pondering and nn-1a298aa575a0.nnue. Both
colors played from offsets 0–11 of the [new development book](../development.pgn).
The next available offset is 12.

The [PGN](lanes-external.pgn) and [per-move log](lanes-external.jsonl)
match the digests in the [manifest](matches.json). Each of 12 pairs
scored 0/2. The JavaScript [independent replay](replay.json) verified
all 2,422 plies against the logs, starting positions and final results.

The [recount](all-external.json) covers 34 series, 280 distinct paired
positions and 560 unique games. The development score is **0 wins,
2 draws and 558 losses**. Requests were 150 ms for 540 games, 250 ms
for 12 and 350 ms for eight. Two Stockfish 19 binaries and multiple
Crownforge builds are represented. No single rating follows from this
record. No authorized standalone offline Torch was available. The
[earlier puzzle total](../keys.json) stays at 25,784,448. No deployment.

## Search reliability

Crownforge's median response was 145.58 ms. Stockfish's was 152.87 ms.
Respectively, 20 of 1,013 and 35 of 1,025 responses took at least
300 ms. Crownforge returned 19.f3 after 480.92 ms with zero nodes
and depth as White in the first game. The result stayed in the ledger.

The [reconstructed position](delay.json) gave 19.h4 at all four larger
Crownforge budgets from 12,000 to 2.4 million nodes. At 2.4 million
nodes Stockfish also preferred h4. Forcing each choice at that budget
gave −432 cp for f3, −231 cp for [Nd2](knight.json) and −128 cp for
h4 from White's perspective. Returning f3 may have cost a substantial
amount of the position's value. Even after h4, White was worse in the
reference search. These scores cannot establish a different outcome.

We also ran [eleven smaller node limits](small.json) in fresh sessions
on each of the 15 historical stalls, retaining the exact game history.
The [depth records](budgets.json) show the current build finished at least
one iteration on 9 of 15 at 64 nodes, 14 at 256 and all 15 at 512.
For this game the emergency choice f3 persisted at 1 and 32 nodes.
From 64 through 8,192 nodes the sampled answers were Nd2. The next
sample at 16,384 returned h4. These tests measure work needed to
produce a searched answer. They do not guarantee enough time to perform
that work, or justify exceeding the clock.

Across [all 1,013 Crownforge turns](tactics.json), the short search
found no mate in one or two for Crownforge. None of the moves allowing
a mate within two had an alternative that avoided that horizon. Looking
at the last six plies, two alternatives avoided a mate within three.
They were 55.Kg4 in round 6 and 68.Kg3 in round 12. The [separate
reference searches](last.json) reported mate in four against both.
This last estimate is from a finite search, without an exhaustive
four-move proof.

The [logged history](clusters.json) covers 20 series, 396 games and
17,263 Crownforge decisions, including 15 with no reported search.
Stockfish had none on 17,461 decisions. The 20 first games contained three failures in
802 Crownforge decisions. The remaining games had 12 in 16,461 decisions.

The two latest failures both occurred on ply 37 in the first game
of their respective series, on different boards. There were 197
logged Crownforge decisions on that ply. This grouping was chosen
after inspecting the results. It suggests tracking time from receipt
of the search command through worker dispatch, position setup, table
preparation and first completed iteration. It does not identify a cause.

## Reproduction

From the repository root, follow the [parent study](../README.md)
through the speed pilot. Keep its variables and point `REF` at the
pinned native Stockfish 19 binary. The audit must return status 2 on
these logs because of the failed timing check.

```bash
set -euo pipefail
export PYTHONDONTWRITEBYTECODE=1
S="$P/lanes"
R="$D/lanes"
python3 "$S/run.py" --check "$REF"
status=0
python3 "$S/run.py" --audit "$S" "$REF" "$R/ledger" || status=$?
test "$status" = 2
for name in matches paired verified series cumulative; do
  cmp "$S/$name.json" "$R/ledger/$name.json"
done
node "$P/../races/replay.mjs" --lanes | cmp - "$S/replay.json"
node "$P/../races/tactics.mjs" --lanes | cmp - "$S/tactics.json"
python3 "$S/recount.py" "$REF" | cmp - "$S/all-external.json"
python3 "$S/clusters.py" | cmp - "$S/clusters.json"
python3 "$S/small.py" --audit | cmp - "$S/budgets.json"
python3 "$S/small.py" "$R/trial/target/release/uci" | cmp - "$S/small.json"
python3 "$S/last.py" --audit | cmp - "$S/last.json"
python3 "$S/last.py" "$R/trial/target/release/uci" "$REF" | cmp - "$S/last.json"
python3 "$S/knight.py" --audit | cmp - "$S/knight.json"
python3 "$S/knight.py" "$REF" | cmp - "$S/knight.json"
python3 "$S/delay.py" "$S" --audit | cmp - "$S/delay.json"
python3 "$S/delay.py" "$S" "$R/trial/target/release/uci" "$REF" | cmp - "$S/delay.json"
```

The original play command was
`python3 "$S/run.py" --play "$R/games" "$REF" "$R/trial/target/release/uci"`.
Timing will vary. Replays and reruns do not add independent games.
