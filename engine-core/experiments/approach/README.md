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

## Completed matches awaiting original file transfer

The [match plan](MATCH.md) fixed 32 opening pairs on offsets 104–135 before play. The reply build scored 0 wins, 0 draws and 16 losses against native Stockfish 19 at 150 ms per move, one thread each on the same logical CPU with full skill and no limiting. Against the default at 12,000 nodes it scored 17 wins, 15 draws and 16 losses. That gives 24½/48, with one pair ahead and 23 pairs level. Seventeen pairs had identical move lists with colors reversed. Only round 126 changed the score. The two knight choices in that pair were assessed at −633 and −630 cp for Black. The result does not establish a playing-strength improvement.

The independent replay on the original host checked 8,889 plies including book moves. The reference match had no zero-depth moves. The short mate audit found no available mate in one or two or avoidable mate within two across 641 Crownforge decisions. The original host disconnected after completing the audits and before transferring these game files.

| PGN on original host | Games | Plies | SHA-256 |
| --- | ---: | ---: | --- |
| approach-external.pgn | 16 | 1,546 | dcafa0973885f894cde39b88cd6ef5cf0231bdf24f1f8f2c144cc26670ab907c |
| approach-default.pgn | 48 | 7,343 | 7f1373b9216465f2d548d3799cb5041e51f0ff9274fa986b2e08de849f3fa449 |

The [complete attached series](../repetitions/series.json) currently covers 336 games, 0 wins, 2 draws and 334 losses. Including the 16 newly replayed reference games brings the total to 352 with 0 wins, 2 draws and 350 losses. Keep older games without full manifests separate. The count remains 16,667,618 distinct synthetic exercises. Do not repeat this schedule in place of recovering the original files. Next development offsets 136–255.

The [screen verifier](verify.py) recreates and checks each scratch source and the tactical results. With offline Rust 1.101.0, the locked dependencies, wasm32-unknown-unknown, wasm-bindgen 0.2.100, Python chess 1.11.2 and Node, use `bash engine-core/experiments/approach/build.sh "$(mktemp -d)"` from the repository root to reproduce the screen. [The paired runner](match.py) uses separate play and audit modes. Keep the draft and live site unchanged.
