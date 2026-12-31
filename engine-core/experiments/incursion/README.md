# Rook and queen near the king

The [previous review](../scouts/README.md) flagged a position after 22…Rxf3 in which the classical terms for king safety favored the attacked side. This [screen](PLAN.md) and [subsequent development match](MATCH.md) use an isolated copy of the default Rust engine at 37430a45a6af3b0a1eb293660ab2ad6ee739dce0. Both plans were recorded locally before their respective runs. No edits to the default evaluator, networks or live website.

The [trial](incursion.rs) gives a 48 cp penalty when the king is on one of its first two ranks, an enemy rook is on one of the defender's first three ranks within two files of the king and the opposing queen is at most four king steps away. It requires twelve or more pieces, counts each side only once and cancels if both kings meet the condition. The [patch](eval.patch) only affects static search scores. No new trained weights. No access to reference evaluations from either engine.

## Tests before play

* The Rust test profile passed 63 tests including the new mask and position checks. The native and browser builds agreed on 1,279 positions at 10,000 nodes and starting position perft passed at depth four. The scratch build used Rust 1.101.0, native CPU optimizations for play and wasm-bindgen 0.2.100.
* [At 10,000 nodes](test-10000.json) the trial solved 1,152 versus 1,149, with four gains and one loss. [At 20,000](test-20000.json) it solved 1,166 versus 1,163 with three gains and no losses. [Forced reference searches](options.json) at 900,000 requested nodes per choice agreed with the direction of all changes on six distinct puzzles. Ten choices were evaluated afresh and two reused identical settings from the earlier study. The missed answer on 0VkoT at the lower budget was Bxf6. The trial chose Rg3.
* [In the 78 selected positions](screen.json) both unassisted engines searched 120,000 nodes with full game history. Separate static probes confirmed the predicted adjustments on all 78 and their rank and color reflections. The engines agreed on 74 first moves. Of the four changes two had identical mate evaluations and two were worse after forcing each choice for 600,000 requested reference nodes. These were already severely losing positions. At ply 55 in the previous race match, round 8 as White, Kxg2 allowed a reported mate in eight while Ke1 scored −1,117 cp. Mate values are encoded relative to 5,000. This is a small selected sample with multiple distinct positions from the same games.
* The discovery case after 18…exd5 in [round 5](../races/race-external.pgn) was excluded from those 78. The default played 19.Bxh7 at all three budgets. The trial played [19.Rfd1](rook.json) at 150,000 nodes and 19.Qd1 at 600,000 and 2.4 million. Forcing those choices at 2.4 million reference nodes gave −493, −301 and −55 cp respectively, including the [two earlier measurements](../scouts/bishop.json). The test case motivated the feature and cannot be considered independent evidence.
* All diagrams in this step were retests. The count remains [16,667,618 distinct synthetic exercises](../races/WIDE.md).

## Paired results

**Stockfish 19 won all 16 by checkmate.** The trial scored 23/48 against default, so the tactical improvement did not carry over to a positive match result. Keep this change out of the default engine. The [complete archive](summary.json) across development builds and budgets now contains 320 fully documented games, 0 wins, 1 draw and 319 losses. The separate older 64 PGNs lack full manifests. No superior strength or release decision.

| Opponent | Offsets | Won | Drew | Lost | Pairs ahead / tied / behind |
| --- | --- | ---: | ---: | ---: | --- |
| [Native Stockfish 19](incursion-external.pgn) | 40–47 | 0 | 0 | 16 | 0 / 0 / 8 |
| [Default Crownforge](incursion-default.pgn) | 48–71 | 14 | 18 | 16 | 1 / 21 / 2 |

The [match records](matches.json) use fresh offsets from the [continuation book](../continuation/development.pgn), with reversed colors. Offsets 72–255 remain available. One thread each on logical CPU 6, 150 ms per move, full official network, strength limiting and pondering off, maximum skill. Median external response times including communication were 145.7 and 152.88 ms, with eight and three turns taking at least 300 ms respectively. The shared host also ran independent validation tasks on separate logical CPUs. No zero-depth or zero-node moves. Internal games ran two at a time at 12,000 nodes per move on CPUs 0 and 1.

[Independent replay](replay.json) verified all 64 games and 8,761 plies including book moves. [Short-mate screening](tactics.json) recorded 0 moves with a possible mate in one or two and 0 moves allowing avoidable mate within two among 657 post-opening decisions. The check six plies before each loss found one case where another move could postpone a forced mate beyond three moves. In round 45, 58.Kd1 allowed mate within three. The [full-history retest](delay.json) at 173,888 nodes repeated the move. Both builds chose Nb1 at 600,000. An [independent certificate](STRATEGY.md) checked against the game history shows every legal defense allows mate within six Black moves. These limited searches cannot exclude earlier opportunities.

[Checking the geometry](exposure.json) found a nonzero adjustment at the start of 20 of the 657 external decisions spanning eight games and 10 of the 3,207 internal decisions spanning four games. This does not measure how often the rule changed a leaf score deeper in the tree.

## Reproduction

The first five checks need only Python chess 1.11.2 and Node. Run from the repository root. REFERENCE and CONTROL must be the matching absolute paths for the native binaries. The match audit requires the original executable with its pinned SHA-256. Rebuilding requires an offline Cargo cache, wasm32-unknown-unknown, wasm-bindgen 0.2.100 and a fresh working directory. Fresh binary hashes can differ by toolchain.

```bash
set -euo pipefail
E=engine-core/experiments/incursion
D=$(mktemp -d)
python3 "$E/check.py" | cmp - "$E/check.json"
python3 "$E/exposure.py" | cmp - "$E/exposure.json"
node "$E/../races/replay.mjs" --incursion | cmp - "$E/replay.json"
node "$E/../races/tactics.mjs" --incursion | cmp - "$E/tactics.json"
node "$E/strategy.mjs" --game | cmp - "$E/strategy-check.json"
mkdir "$D/audit" "$D/research"
python3 "$E/match.py" "$E" "$REFERENCE" --replay "$D/audit"
for f in matches verified summary; do cmp "$D/audit/$f.json" "$E/$f.json"; done
cp "$E"/{PLAN.md,MATCH.md,incursion.rs,eval.patch} "$D/research/"
bash "$E/build.sh" "$D"
python3 "$E/screen.py" "$D" "$CONTROL" "$REFERENCE" > "$D/research/screen.json"
python3 "$E/rook.py" "$D" "$REFERENCE" > "$D/research/rook.json"
for n in 10000 20000; do
    python3 "$E/../center/retest.py" "$CONTROL" "$D/trial-uci" --nodes "$n" > "$D/research/test-$n.json"
done
python3 "$E/options.py" "$D/research" "$REFERENCE" > "$D/research/options.json"
python3 "$E/delay.py" "$D" "$CONTROL" "$REFERENCE" > "$D/research/delay.json"
```

The [match driver](match.py) accepts a separate `--play CONTROL CANDIDATE` option on a new scratch data directory with the exact preflight files. It rejects changed inputs and duplicate schedules. Each real-time match is a new observation. Raw builds, training files and third-party binaries stay off the site and out of the repository.
