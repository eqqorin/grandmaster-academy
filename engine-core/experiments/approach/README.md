# Quiet king moves near the attacking queen

## Why round 79 ended quickly

White's 37.Bc1 in the [previous trial](../repetitions/visit-external.pgn) allowed 37…Kg7 38.h5 Qd8#. Crownforge had considered the quiet king move. The search still predicted a pawn capture.

* In the [move trace](ordering.txt), Kg7 is at index 14 in a depth-six search after Bc1. The usual reduction shortens the reply search from five plies to three. The narrow probe returns 1,578, tying the current score and avoiding a full-depth retry.
* The [child trace](pruning.txt) at visit 55,767 shows reverse futility pruning on the resulting position. The static score of −1,215 was above the −1,578 cutoff by more than the three-ply margin of 270. Search returned the bound before resolving the mating attack. This explains the missed threat on this path. The same traces reproduced 37.Bc1 at depth seven and 222,272 nodes.
* The [trial](prepare.py) leaves the depth intact for quiet king moves within two king steps of the opposing king when the moving side also has a queen. All other conditions for reductions and pruning stay as before. The final variant applies this change only below the root. The diagnostic output is separate from all playing builds.

At the original budget the [initial change](sample.json) and the [reply-only variant](second.json) chose Kxg6 and saw a forced loss in four. The [reference review](../repetitions/followup.json) reported mate against every defense. This change delays mate in the discovery position. In round 78 the standalone reply change went the other way at 30,912 nodes, choosing e5 instead of Rfe8 and allowing a faster mate. At 150,000 nodes it found Rfe8 again.

## Screening and failures

The [initial plan](PLAN.md) covers two comparisons. The standalone build adds the guard to default. The combined build adds it to the threefold experiment. The initial standalone build failed the exact move assertion in `mate_in_two_and_signed_distance_for_defender`. After 1.Kf7 the only reply is 1…Kh7 and both 2.Qh1# and 2.Qh3# win. The test requires 1.Qg1 Kh7 2.Qg7#. The [amendment](AMENDMENT.md) preserves root behavior by applying the guard below the root. All 61 unchanged Rust tests passed on that variant.

| Comparison | Correct at 10,000 nodes | Correct at 20,000 nodes |
| --- | ---: | ---: |
| Default and standalone | 1,149 each | 1,163 each |
| Threefold and combined | 1,146 each | 1,165 each |
| Default and reply-only | 1,149 each | 1,163 each |

No answers changed from correct to incorrect or the reverse in these [first-move comparisons](check.json). Neither these 1,279 retests nor the postgame diagrams add to the 16,667,618 synthetic exercises. The standalone and reply-only native builds each matched their WebAssembly build on all 1,279 at 10,000 nodes and passed starting position perft at depth four.

In the previous 16 reference games the kings were close enough for the side with a queen to move its king within two steps on 19 post-opening turns. Just one such turn was Crownforge's. This is a broad count of possible king moves at the board, including moves that already receive full depth. The change can also affect replies deeper in search.

## Forced-mate certificate for round 79

[The verifier](defense.mjs) replays the [original game](../repetitions/visit-external.pgn) through 36…hxg6. A strategy for Black, found with the earlier reference variations as search hints, covers 132 distinct positions and 96 terminal paths. Each branch uses ordinary legal moves and ends in checkmate. For every legal White choice the verifier also searches for a faster forced mate without using hints. It finds none. The [certificate](defense.json) and [results](defense-check.json) require no playing engine, network or tablebase.

| White move 37 | Black moves to force mate with best defense |
| --- | ---: |
| Bc1, Bd2, Bf2, Bg1, gxf5 | 2 |
| Kf6, h5 | 3 |
| Bf4, Kh6, Kxg6 | 4 |

The original game used Bc1. The trial chose Kxg6. That defends as long as possible from this position, yet the game was already lost. No extra games or synthetic exercises are counted.

From the repository root run `node engine-core/experiments/approach/defense.mjs` and compare the result with defense-check.json.

## Paired development results

**The trial scored 24½/48 against default and lost all 16 reference games.** The [pre-match commit](https://github.com/eqqorin/grandmaster-academy/commit/51ec4250cc179bc6daf02f0252dc05d582e916a9) fixes the inputs, schedule and comparison method. Each opening was played twice with colors reversed. The [independent replay](replay.json) covers all 8,889 plies including book moves. Keep the default as it is. The result provides no evidence of superiority or grounds for deployment.

| Opponent | Opening offsets | Won | Drawn | Lost | Pairs ahead / level / behind |
| --- | --- | ---: | ---: | ---: | --- |
| [Full native Stockfish 19](approach-external.pgn) | 104–111 | 0 | 0 | 16 | 0 / 0 / 8 |
| [Default Crownforge](approach-default.pgn) | 112–135 | 17 | 15 | 16 | 1 / 23 / 0 |

The [match records](matches.json) show one thread per side on the same logical CPU at 150 ms per move against Stockfish, with the full network, maximum skill and no strength limiting or pondering. Measured median responses including overhead were 145.56 ms for Crownforge and 152.73 ms for Stockfish. Respectively 18 and 31 turns took at least 300 ms. No time forfeits or zero-depth moves. The internal games used 12,000 nodes per move.

The [tactical audit](tactics.json) found no available mate in one or two among 641 Crownforge decisions after the openings and no moves allowing avoidable mate within two. On one occasion an alternative at the six-ply checkpoint could have delayed a mate past three moves. Among the external games, all 11 [nearby-king opportunities](report.json) belonged to the reference side. In the internal games 72 of 138 belonged to the trial. These counts describe actual board positions. They do not count internal search nodes.

### The only scoring difference

Seventeen of the 24 internal pairs had identical move lists in both colors. In the remaining seven, the first differing move came at ply 103 or later. The [review](differences.json) tests both options at each first divergence. Only round 126 changed the score. Crownforge with the change drew as Black and won as White. The trial played 74…Ne5, where the unchanged engine played 74…Nh6. At 1.2 million requested nodes the reference gave the two choices −633 and −630 cp from Black's perspective. The three-point difference does not explain the result. White converted the ending after Nh6, while after Ne5 the unchanged White engine could not convert a queen against a knight and pawn before the fifty-move draw. This is one development pair.

The [updated series](series.json) has 352 fully documented games across builds and budgets against full native Stockfish 19, with 0 wins, 2 draws and 350 losses. The older 64 games with incomplete manifests remain separate. Offsets 136–255 remain available. These games and the probes above add no new synthetic exercises.

## Reproduction

Use the repository root, Python with chess 1.11.2 and Node. The first checks need no playing binaries. The source verification rebuilds scratch source trees from 41c5b8e. Only the individual replays or fresh builds require the corresponding native tools.

```bash
set -euo pipefail
A=engine-core/experiments/approach
D=$(mktemp -d)
node "$A/defense.mjs" | cmp - "$A/defense-check.json"
python3 "$A/verify.py" | cmp - "$A/check.json"
node "$A/../races/replay.mjs" --approach | cmp - "$A/replay.json"
node "$A/../races/tactics.mjs" --approach | cmp - "$A/tactics.json"
python3 "$A/report.py" | cmp - "$A/report.json"

# With the original reference binary, check the PGNs and manifests again.
python3 "$A/differences.py" "$REFERENCE" > "$D/differences.json"
python3 "$A/match.py" "$A" "$REFERENCE" --audit "$D/audit"
for f in matches series verified; do cmp "$A/$f.json" "$D/audit/$f.json"; done

# Offline builds and benchmark screens. No new matches.
bash "$A/build.sh" "$D"
cmp "$A/ordering.txt" "$D/trace.log"
cmp "$A/pruning.txt" "$D/detail.log"
```

The [build script](build.sh) requires an offline Cargo cache, the wasm32-unknown-unknown target and wasm-bindgen 0.2.100. The original machine used Rust 1.101.0 and native CPU optimization. Fresh binary hashes can vary. The script checks the exact earlier test failure separately. Only the [reply-only build](screen.json) entered the paired test. The default engine, original regression expectations and live site stay unchanged.
