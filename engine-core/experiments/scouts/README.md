# Reducing depth on previously unexplored side branches

[The plan](PLAN.md) was frozen before the search comparisons and archived at [9af2bb9](https://github.com/eqqorin/grandmaster-academy/commit/9af2bb9be49aec45a43ac2161c9a99db3ae7db79) before play. The [sparse endgame change](../races/README.md) is absent. Only [the new guard](scouts.rs) and its [search patch](search.patch) change the private candidate. The ordinary engine and website remain unchanged.

In narrow searches outside the principal line, when there is no saved best move, the trial sometimes shortens the remaining search by one ply. The minimum remaining depth is four. It protects check evasions, active extensions, null subtrees, advanced pawns, en passant, low material and near-mate windows. All later pruning and the transposition table use the reduced depth.

## Paired games

The [external match](scout-external.pgn) used eight fresh openings with colors reversed, one thread each on the same logical CPU, 150 ms per move, skill 20, no strength limiting and no pondering. Full native Stockfish 19 won all 16 games by checkmate. [Against default](scout-default.pgn) at 12,000 nodes per move the trial scored 22 wins, 21 draws, 21 losses (32.5/64), finishing ahead in four pairs, tied in 25 and behind in three. With seven non-tied pairs and a one-point difference between the players, keep the default unchanged.

The [independent replay](replay.json) checked 11,548 plies including book moves, all color assignments, hashes, game histories and results. [The cumulative series](summary.json) is **0 wins, 1 draw, 303 losses in 304 fully documented games** against two builds of the same full opponent. The older 64 games with incomplete manifests remain separate. This is an inventory of development results. No positive decision on playing strength, independent replication or release.

* [Time measurements](matches.json) include engine communication. Median responses were 145.73 ms for Crownforge and 152.9 ms for the reference. Seven and eight responses respectively took at least 300 ms. These are measurements on a shared host with other tests on separate logical CPUs. There were no time forfeits.
* [The initial ten moves per side](opening.json) after the book give median reported depths of 9 and 14, with median visits of 121,888 and 46,176 respectively. This diagnostic includes the seven earlier 150 ms studies with per-turn logs, 140 games including these 16. Engine depth and node definitions differ. These numbers alone cannot quantify playing strength.
* [Round 7](interruption.json) as White included one response with zero reported nodes and depth. The engine took 381.61 ms to return 50.g3 despite 20 legal choices. The code initializes a first legal move before checking the deadline. The measurements do not identify the source of the delay. In full-history retests the candidate preferred 50.g5 at 12,000, 150,000 and 800,000 nodes. Forcing each move at 1.2 million requested reference nodes gave mate against White in seven after g3 and −994 cp after g5. The alternative also looked losing. The original game remains in all totals.
* [Short-mate analysis](tactics.json) checked all 668 post-book decisions. There was no missed mate in one or two for the trial. No alternative prevented a detected mate in one or two, or avoided a forced mate within three at the sampled point six plies from each loss. The test does not rule out earlier opportunities.

## Search quality

All 63 Rust tests passed including two new boundary checks. Starting-position perft at depth four passed. The native and browser builds agreed on 1,279 problems at 10,000 nodes. Both engines matched the expected first move on [1,149 positions](test-10000.json) at 10,000 nodes and [1,163](test-20000.json) at 20,000. No position changed between correct and incorrect. These are retests. The [previous tally](../races/WIDE.md) of 16,667,618 distinct synthetic diagrams stands.

[Fixed-depth results](depth.json) cover the same 128 positions used in the earlier quiescence work, with full history and alternating which engine went first. At depth seven, the default visited 3,615,662 nodes and the trial 3,587,927. This is a reduction of 27,735 (0.77%). Work fell on 40 positions, with a median node ratio of 1.0. The single timing pass took 8.15 and 7.72 seconds respectively. Other concurrent work on the shared host limits timing conclusions.

* [Instrumentation](counts.json) reproduced the uninstrumented trial's depth, node count, score and full principal variation on all 128 searches. Among 843,888 calls reaching the reduction decision, 34,034 had at least four plies left. Of these, 1,272 met the preliminary conditions without a saved move. The rule fired 382 times in 50 positions, 344 at depth four and 38 at depth five. This diagnostic binary never played a match.
* Scores changed on 11 positions and first moves on eight. [Forcing both choices](choices.json) with full native Stockfish 19 at 800,000 requested nodes per move favored the trial four times and default three times, with one tie. At sample index 59 the chosen move changed from Nb8 (−263) to e6 (−562). At index 122 it changed from Rd6 (−348) to a5 (−216). These evaluations are estimates from the mover's perspective. Mate scores are encoded relative to 5,000. The reference can slightly exceed the node request.

## Revisiting the earlier losses

[Postgame screening](focus.json) checked 664 Crownforge decisions in the previous 16 losses against a separately compiled native Stockfish 19 on the original host. At each decision the reference searched before and after the played move at 12,000 nodes. In each game select the largest apparent drop where at least 12 pieces remained, the initial estimate was within 100 cp of equal and the suggested move differed. At 150,000 nodes the new trial changed six of 16 replies compared to default. The reference examined 45 distinct forced choices across those positions at 800,000 nodes per choice. Among the six changes, only 22.Ne2 in round 4 as White improved (+75 cp). The other five deteriorated by 44–95 cp. These positions were selected after seeing mistakes. The estimates can change with more search.

### Why 19.Bxh7 was tempting

In [round 5 as White](../races/race-external.pgn), Crownforge captured a pawn. The game continued 19.Bxh7 f5 20.Bxf5 Bxf3 21.gxf3 Qg5+ 22.Bg4 Rxf3. Both builds still took the pawn at 150,000 nodes. This [follow-up](bishop.json) was chosen after the initial screen.

| Requested nodes | Default | Trial | Full reference |
| ---: | --- | --- | --- |
| 600,000 | Bxh7 (+2) | Qd1 (−5) | Qd1 (−59) |
| 2,400,000 | Bxh7 (−22) | Qd1 (−10) | Qd1 (−60) |
| 8,000,000 | Qd1 (−17) | Qd1 (−10) | Qd1 (−48) |

The forced reference evaluations at 2.4 million nodes were −493 for Bxh7, −55 for Qd1 and −94 for Nh4. After 19…f5 both builds and the reference agreed on the next six moves in separate 600,000-node searches at each position. Yet after 22…Rxf3, White's estimates were −78, −73 and −405 respectively. A useful next test is whether king danger remains underestimated after an exposed file opens and a rook reaches the third rank. This line cannot distinguish a search horizon problem from a static evaluation error.

[A separate Rust calculation](terms.json) summed the tapered linear features and checked each result against the evaluator at all eight positions. With the starter network used for root ordering, the search here uses classical leaf scores. After 22…Rxf3 it gave +74 cp to White before search, including +18 cp from the combined shield, pawn storm, king ring and danger terms. These are net differences between the two sides. The reference estimate for the whole position cannot be equated to an isolated feature.

In a [post hoc survey](pattern.json), omit the discovery game. Flag a Crownforge turn with at least 12 pieces, its king on its first two ranks, an opposing rook on the king's first three ranks within two files, and an opposing queen within four king steps. In 6,138 turns from the other 139 games, 78 distinct positions in 28 games matched. In 13 the king terms favored Crownforge. These positions need individual review before treating the feature sign as an error. The condition is only a diagnostic.

## Reproduction

Use Rust 1.101.0, cached Cargo dependencies, wasm-bindgen 0.2.100, Python chess 1.11.2 and Node. CONTROL and REFERENCE are absolute paths to the matching offline binaries. Use a fresh directory for each separate reproduction. The active plan uses the [continuation opening book](../continuation/development.pgn). Offsets 40–255 remain unplayed after this study. The timed data will vary by host. No engine binaries or tablebases are distributed.

```bash
set -euo pipefail
E=engine-core/experiments/scouts
D=$(mktemp -d)
python3 "$E/check.py" | cmp - "$E/check.json"
node "$E/../races/replay.mjs" --scouts | cmp - "$E/replay.json"
node "$E/../races/tactics.mjs" --scouts | cmp - "$E/tactics.json"
python3 "$E/opening.py" | cmp - "$E/opening.json"
mkdir "$D/audit"
python3 "$E/match.py" "$E" "$REFERENCE" --replay "$D/audit"
for f in matches verified summary; do cmp "$D/audit/$f.json" "$E/$f.json"; done
bash "$E/build.sh" "$D" "$CONTROL"
python3 "$E/counters.py" "$D" --build
python3 "$E/counters.py" "$D" > "$D/counts.json"
python3 "$E/choices.py" "$REFERENCE" > "$D/choices.json"
python3 "$E/focus.py" "$D" "$REFERENCE" > "$D/focus.json"
python3 "$E/bishop.py" "$D" "$REFERENCE" > "$D/bishop.json"
python3 "$E/interruption.py" "$D" "$REFERENCE" > "$D/interruption.json"
cp "$E/terms.rs" "$D/counter/src/bin/"
RUSTFLAGS='-C target-cpu=native' cargo build --manifest-path "$D/counter/Cargo.toml" --release --offline --locked --bin terms
for f in terms pattern; do
    python3 "$E/$f.py" "$D/counter/target/release/terms" | cmp - "$E/$f.json"
done
```

[The match driver](match.py) has a separate `--play` mode for a new reproduction. It checks the plan, book, builds, prior opening exclusions and position tests. Existing logs or PGNs prevent starting the schedule again. The diagnostic reports above use the archived source games and fixed-depth sample. The trial code is independent of all reviewer outputs.
