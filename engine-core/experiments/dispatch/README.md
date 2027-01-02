# Measuring native search startup

[Plan before measurements](https://github.com/eqqorin/grandmaster-academy/blob/12593fed3a7467b4f514e96dddc57ba37ce742b2/engine-core/experiments/dispatch/PLAN.md) · [Previous trial](../escapes/README.md)

The native driver returned six moves without searching in 252 logged offline development games. None of the six logs recorded when the search itself started. The goal of this study is to see how much work is avoidable before the first search iteration. The timing runs cannot reconstruct old scheduler delays.

## Changes

The [scratch builder](prepare.py) makes three copies of the previous emergency trial. Spawn starts a thread for every request. [Worker](worker.rs) uses a single search thread and a bounded channel. Only one request is outstanding. The input loop can acknowledge readiness, stop the active request and wait for completion before starting another one. Every job has a fresh cancellation flag. Buffer adds reuse of the native transposition table allocation within a game. The driver resets every slot before use. There is no cross-position evaluation or move reuse. All three use the same search deadline calculation, emergency policy and evaluation. None of this changes the shipped browser package.

Each build passed Clippy with warnings denied and 71 Rust tests. These include [repeated interruptions and EOF](protocol.rs) and [isolation of successive searches](isolation.rs).

## Startup measurements

All three engines returned identical scores, principal variations, depths and node counts at 10,000 nodes across [1,285 positions](native.json). Six came from the old deadline events with reversible history restored. The other 1,279 were the ordinary exercises. [WebAssembly and native](parity.txt) matched at 10,000 nodes and passed depth-four perft.

The [probe](probe.py) ran all processes on CPU 6, making one request at a time. It cycled build order and reset the game before each round. All 216 fixed-node and 72 timed probes returned positive nodes and depth. The 12,000-node answers were identical across builds and repetitions. The first position in each round is always the same one, so the first column mixes startup and position effects. The planned comparison uses the next five positions in each round.

| Fixed 12,000-node requests | First startup | Subsequent startup | Dispatch | Table | Subsequent startup p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Spawn | 407.908 | 339.466 | 116.225 | 149.125 | 6,923.733 |
| Worker | 356.476 | 312.724 | 9.129 | 216.786 | 3,137.797 |
| Buffer | 376.185 | 245.108 | 6.400 | 144.877 | 2,830.025 |

Values are microseconds. Each column except p95 is a median. Dispatch and table preparation are shown for subsequent requests. Component medians need not sum to the median of the total. Startup includes dispatch, history preparation, position parsing, the table and root initialization through static evaluation. It excludes the controller’s earlier parsing of the UCI position command. [Raw observations](times.json) use nanoseconds. Each row gives the limit, zero-based round and case, build, search result and six times. The times give elapsed dispatch, cumulative time at search entry, position work, table work, remaining initialization, then cumulative elapsed time through search return.

Buffer met the planned condition by cutting median subsequent startup by 94.358 μs (27.8%). That saving is only about 0.06% of a 150 ms budget. The [timed results](timing.json) give a caution. Across all 24 timed requests per build, the median startup fell from 419 μs to 266 μs, while the slowest startup rose from 13.72 ms to 48.39 ms. One Buffer response exceeded the requested 150 ms. These short tests do not establish a reduction in the risk of extreme stalls.

## Emergency decisions on all 3,950,382 earlier exercises

The [scanner](grid.rs) tested the original first-legal policy and the prior emergency trial on every [previously certified diagram](../escapes/keys.json). It verifies the legal move count and the legality of both choices and the unique solution. The [aggregation](scan.py) checks the original stream digests, strict key order and per-class counts. Both policies agreed with their respective zero-millisecond UCI results on all 1,810 previously sampled positions. The sample deliberately overrepresented rare solutions. The full set has a different mix.

| Target | Positions | First legal correct | Trial correct | Gained | Lost |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sole win | 600,090 | 108,348 | 285,458 | 180,015 | 2,905 |
| Sole draw | 3,350,292 | 613,302 | 1,797,815 | 1,250,834 | 66,321 |
| Total | 3,950,382 | 721,650 | 2,083,273 | 1,430,849 | 69,226 |

The [complete breakdown](grid.json) records solution types, changes, digests and the first example of each available gain or loss class. The trial found 1,243,916 of 1,322,060 required captures by a non-king piece and 803,409 of 2,522,596 required quiet piece moves. It found only 35,948 of 105,726 required king moves. Of the 69,226 regressions, 47,685 required a quiet piece move. The emergency policy needs better quiet defense. This diagnostic makes no fixed-time or Elo claim. The cumulative count stays at **20,618,080 distinct synthetic exercises**. These positions, startup probes, regular test repetitions, paired games and search nodes add no new exercises.

## All 72 games

The [schedule](https://github.com/eqqorin/grandmaster-academy/blob/ffeaf885c9435d52ef70a5d569e00d76eabddd82/engine-core/experiments/dispatch/MATCH.md) preceded play. All games used fresh synthetic openings from the [new book](../escapes/development.pgn) and both colors. The next unused offset is 36. [Independent replay](replay.json) covered 9,689 plies including openings. The [manifest](matches.json) identifies the exact builds, logs and PGNs. The table reports Crownforge Buffer’s results. The last column compares the trial’s total points per two-game pair to its opponent’s.

| Opponent and games | Wins | Draws | Losses | Points | Pairs ahead / even / behind |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Native Stockfish 19](dispatch-external.pgn) | 0 | 0 | 24 | 0/24 | 0 / 0 / 12 |
| [Default Crownforge](dispatch-default.pgn) | 21 | 13 | 14 | 27½/48 | 11 / 7 / 6 |

Stockfish checkmated Crownforge in all 24 games. The [external logs](dispatch-external.jsonl) cover 1,011 trial and 1,023 reference decisions. Both engines received 150 ms on one thread on the same logical CPU with no pondering. Skill Level was 20 with UCI_LimitStrength false. The [reference check](verified.json) confirms the native executable and network. Median response times measured externally were 146.71 ms and 153.88 ms. Respectively 23 and 26 responses took at least twice the request. No result came from a timeout.

The [internal games](dispatch-default.jsonl) used 12,000 nodes per move. The comparison with default includes previous evaluation and ordering changes. It cannot isolate the contribution of thread reuse. An exploratory two-sided sign test on the 17 non-tied pairs gives p = 0.332 (twice the probability of six or fewer successes in 17 fair trials). The score is inconclusive.

The [combined ledger](series.json) now covers **440 external games with 0 wins, 2 draws and 438 losses** across 220 paired openings. These separate development matches use different builds and budgets. No strength claim or release follows. An authorized standalone offline Torch was unavailable.

## Reliability failure

The [per-move recount](cumulative.json) covers 276 external games with authenticated logs across builds. Crownforge returned zero nodes and depth on seven of 12,220 moves. Six took at least twice the requested time. Stockfish had zero such responses on 12,358 moves. The other 164 games remain in the score without per-move timing claims.

The new failure came in round 1, ply 91, after 377.70 ms. Crownforge played 46.Rxa7. The [expired session](failures.json) reproduced that move. The former first-legal policy gave 46.g4. Buffer chose 46.Rd6 at each of 12,000, 150,000 and 600,000 nodes. Stockfish’s [initial forced searches](expired.json) at 240,000 nodes evaluated those three choices at −933, −1304 and −746 cp respectively for White. Its unrestricted search chose 46.Rxe6, which scored −861 cp under the forced test. These searches have different root constraints and can disagree.

At [2.4 million nodes](deep.json), the free Stockfish search switched to 46.Rd6. Its forced searches scored Rd6 at −821 cp, Rxa7 at −1,176 cp, Rxe6 at −1,008 cp and g4 at −1,941 cp. Both searched engines preferred Rd6. Every assessed defense still left White far behind. These scores are estimates. The archived move and outcome remain unchanged. The regular move logs lack the startup breakdown, so they cannot locate the stall within the worker.

## Where the decisions differed

We compared every [first difference](differences.json) in the 12 external pairs on the common board and game history. At 240,000 nodes per forced choice, Stockfish preferred its actual move nine times and Crownforge’s three times. The median gap was just 11 cp. Increasing Buffer’s limit from 150,000 to 600,000 nodes improved the reference assessment on three boards, worsened one and left eight equal. The [search lines](choices.json) include every comparison.

A second [postgame screen](early.json) covered the first ten Crownforge turns in each of 24 games. For each turn we compared Stockfish’s unrestricted move with the played move at 24,000 nodes. We retained the largest gap in each game, preferring the first on a tie. We then requested 240,000 nodes for a fresh reference choice and again for each distinct move under consideration. [Seven of the 24 selected positions](confirmation.json) had a gap of at least 100 cp between the two forced lines. In two the gap was nonpositive. Screening for mistakes makes these results unsuitable for estimating overall playing strength.

| Buffer node budget | Higher score than played | Equal | Lower | Matched unrestricted reference | At least 100 cp behind |
| --- | ---: | ---: | ---: | ---: | ---: |
| 150,000 | 7 | 16 | 1 | 3 | 5 |
| 600,000 | 13 | 9 | 2 | 8 | 2 |
| 2,400,000 | 17 | 4 | 3 | 9 | 2 |

In round 7, Black played 13…Qg3 after only 23,680 nodes in 208.04 ms. White used 14.Bd2 and 15.Be1 to trap the queen. The game continued 15…Nxe5 16.Qd1 Qxf3+ 17.gxf3. Buffer played 13…Qd8 at 150,000 nodes, then 13…Qe7 at both larger budgets. In round 10 Black persisted with 18…Nf6 instead of the reference’s 18…b5 at all three limits. In round 11 White played 18.Rad1. The 2.4 million node choice 18.Nf5 remained 107 cp behind the reference’s 18.Bf1 in the 240,000-node check.

## A missed mate threat

The [short-mate review](tactics.json) covered all 1,011 Crownforge decisions. No missed forced mate in one or two for Crownforge was found. In round 6, 51…Rh7 allowed 52.f5 followed by mate. Seven other moves avoided a forced mate in two. At 150,000 nodes the engine chose 51…Ra7, delaying the mate by a move. A separate check six plies before each checkmate found a second opportunity to delay mate in round 8.

After 59.Bf1 in round 8, the game ended 59…Bf5 60.Bd3 Bxd3 61.Kd1 Rb1#. The [original analysis](delays.json) expected mate in four and returned 59.Bf1 at every limit. Even with 2.4 million nodes available, it stopped at 27,535. Independent enumeration found five defenses that avoided forced mate in three. Stockfish chose 59.e6 and reported mate in four. The two encoded mate scores −4,997 and −4,996 stand for mate against the mover in three and four respectively. The diagnostic encodes them separately from ordinary centipawn scores.

The [new regression test](defensive_mate.rs) requires a move from the independently identified set at 600,000 nodes. It failed first on Buffer. The [follow-up patch](mate.sh) suppresses late move reductions when the current alpha bound is already in the mate range. This keeps quiet moves at full depth when they could disprove a mating line. No square or position is special-cased in the search. The follow-up was developed after the games and has no match result.

The [first change](guard-results.json) passed the regression and picked 59.Bg6 at the recorded 27,535-node limit. It correctly reported mate in four at 600,000 nodes, after using 442,127. At the lower limit, it had found the better defense but had yet to see the mate. In round 6 it still played 51…Rh7 at the original 43,840 nodes. Both changed and unchanged versions found a longer defense at 150,000 nodes.

The cost appeared on the [ordinary benchmarks](guard-bench.json). Results fell from 1,154 to 1,149 correct at 10,000 nodes and from 1,167 to 1,164 at 20,000. No new tactics were solved. All five lost exercises are recorded. This motivated a [second condition](defending.sh) that converts the current bound to the root player’s perspective and limits the exception to mate threats against that player.

Both [follow-up builds](followup.json) passed 72 Rust tests and Clippy with warnings denied. Native and WebAssembly agreed for each on 1,279 positions at 10,000 nodes and passed depth-four perft. The [narrower rule](defending-results.json) kept 59.Bg6 at every tested limit, including 27,535 nodes, while [restoring the original answers](defending-bench.json) on the ordinary benchmarks and rook exercises. The 43,840-node round 6 miss remained. The current evidence is a regression repair on a selected position. Neither follow-up has played a new match.

## Deeper review of the seven largest early mistakes

The [2.4 million node review](costly.json) revisited every case with a confirmed gap of 100 cp or more and any case that remained that far behind at the higher budget. These were seven positions. We tested the first follow-up build at the original node count and 2.4 million nodes. It repeated the played move in all seven at the original count. In these positions its deeper choices also matched Buffer’s earlier deeper choices. Stockfish evaluated all the distinct candidate moves with the same 2.4 million node request. Gaps below measure the difference between its preferred move and the named Crownforge choice using those forced searches, in centipawns from the mover’s perspective.

| Round | Played | Gap | Deeper Crownforge | Remaining gap | Reference |
| --- | --- | ---: | --- | ---: | --- |
| 2 | 18.Rfd1 | 166 | 18.h4 | 19 | 18.Nf3 |
| 3 | 10.Nf3 | 250 | 10.d4 | 12 | 10.Ne2 |
| 3 | 17…Rd8 | 149 | 17…g6 | 0 | 17…g6 |
| 7 | 13…Qg3 | 525 | 13…Qe7 | 0 | 13…Qe7 |
| 10 | 18…Nf6 | 117 | 18…Nf6 | 117 | 18…b5 |
| 11 | 18.Rad1 | 159 | 18.Nf5 | 114 | 18.Bf1 |
| 11 | 15…Rfd8 | 233 | 15…a6 | 0 | 15…a6 |

Five gaps fell below 20 cp. Two persisted at more than a pawn. The [full lines](large.json) and [positions](confirmation.json) can be reused as development cases. Fresh positions are needed to test generalization. The next experiment should compare evaluation and move ordering for the two persistent decisions and record setup timing inside real games.

## Reproduction

Run from the repository root. Follow the [previous study](../escapes/README.md) to prepare the emergency crate, verified composition streams and the offline toolchain. Set `Y` to that study’s scratch directory, `CONTROL` to the unmodified Crownforge UCI executable and `REF` to the pinned Stockfish 19 binary. Use Linux with logical CPU 6 available. Binary hashes depend on the toolchain and CPU. Finish fixed-node jobs before timing. Fresh measurements will vary.

```bash
set -eo pipefail
export PYTHONDONTWRITEBYTECODE=1
J=engine-core/experiments/dispatch
W=$(mktemp -d)
bash "$J/build.sh" "$Y/emergency" "$W"
bash "$J/grid.sh" "$Y/emergency" "$W"
python3 "$J/scan.py" "$Y" "$W" | cmp - "$J/grid.json"
python3 "$J/probe.py" --fixed "$W" > "$W/native.json"
cmp "$W/native.json" "$J/native.json"
bash "$J/browser.sh" "$W"
taskset -c 6 python3 "$J/probe.py" --measure "$W" > "$W/times.json"
python3 "$J/probe.py" --audit "$W" > "$W/timing.json"
python3 "$J/probe.py" --audit "$J" | cmp - "$J/timing.json"
```

Use the following to verify the archived games and analysis. Leave the original files in place. The audit writes the board results before deliberately returning exit code 2 for the recorded zero-search failure. The comparisons check that the failure is preserved.

```bash
python3 "$J/screen.py" "$W" "$CONTROL" "$REF" | cmp - "$J/screen.json"
rc=0
python3 "$J/match.py" --audit "$J" "$REF" "$W/ledger" || rc=$?
test "$rc" = 2
for f in matches series verified; do cmp "$J/$f.json" "$W/ledger/$f.json"; done
node "$J/../races/replay.mjs" --dispatch | cmp - "$J/replay.json"
node "$J/../races/tactics.mjs" --dispatch | cmp - "$J/tactics.json"
python3 "$J/recount.py" "$REF" | cmp - "$J/cumulative.json"
python3 "$J/failures.py" --audit | cmp - "$J/failures.json"
python3 "$J/confirm.py" --audit
python3 "$J/diverge.py" --audit | cmp - "$J/differences.json"
python3 "$J/early.py" --audit | cmp - "$J/confirmation.json"
```

To repeat postgame engine searches using the same archived games, run the following offline.

```bash
RUSTFLAGS='-C target-cpu=native' cargo build --offline --locked --release --manifest-path "$W/buffer/Cargo.toml" --bin budget
B="$W/buffer/target/release"
python3 "$J/failures.py" "$B/budget" "$B/uci" "$REF" | cmp - "$J/expired.json"
python3 "$J/confirm.py" "$REF" | cmp - "$J/deep.json"
python3 "$J/diverge.py" "$CONTROL" "$B/uci" "$REF" | cmp - "$J/choices.json"
python3 "$J/early.py" "$B/uci" "$REF" | cmp - "$J/early.json"
```

To regenerate the short mate analysis and its follow-up in the same scratch directory, use the commands below. The build intentionally tests the original mistake first and requires that failure before applying the change.

```bash
python3 "$J/defense.py" "$B/uci" "$REF" | cmp - "$J/delays.json"
python3 "$J/defense.py" --audit
bash "$J/mate.sh" "$W"
bash "$J/validate.sh" "$W"
bash "$J/parity.sh" "$W"
G="$W/mate/target/release/uci"
python3 "$J/../lifts/screen.py" "$G" | cmp - "$J/guard-bench.json"
python3 "$J/guard.py" "$G" "$REF" | cmp - "$J/guard.json"
python3 "$J/guard.py" --audit | cmp - "$J/guard-results.json"
python3 "$J/large.py" "$G" "$REF" | cmp - "$J/large.json"
python3 "$J/large.py" --audit | cmp - "$J/costly.json"
```

To repeat the narrower follow-up, start from that same first change. All game evidence still belongs to the original Buffer build.

```bash
bash "$J/defending.sh" "$W"
cargo test --offline --locked --manifest-path "$W/defending/Cargo.toml"
bash "$J/parity.sh" "$W" defending
D="$W/defending/target/release/uci"
python3 "$J/../lifts/screen.py" "$D" | cmp - "$J/defending-bench.json"
python3 "$J/narrow.py" "$D" "$REF" | cmp - "$J/defending.json"
python3 "$J/narrow.py" --audit | cmp - "$J/defending-results.json"
python3 "$J/followup.py" "$W" | cmp - "$J/followup.json"
```
