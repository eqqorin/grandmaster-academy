# Defending against short mates

The [previous study](../coordination/README.md) found that a specialized endgame search was rarely relevant in actual play. This follow-up examines every position where Crownforge was to move after the opening, including full middlegames. It uses the 44 most recent games and 36 earlier games from two other studies. All were losses against the full native reference. Those replays add no games or new puzzles. The [native follow-up](#native-follow-up-and-new-games) adds 44 games on fresh openings. No default or website change was made.

## What the games show

Across 3,549 decisions, Crownforge never had a forced mate in one or two. Three moves allowed the opponent to force mate within two moves when at least one legal alternative could prevent it. The other short mating finishes were already forced at the relevant decision. This only resolves the immediate threat. A side can still be losing after it defends against mate.

| Source | Recorded move | Short refutation | Alternative from the prototype | Moves avoiding mate within two |
| --- | --- | --- | --- | ---: |
| [Combined, round 66](../coordination/coord-external.pgn) | 17…e5 | 18.Qxh7# | 17…f5 | 12 |
| [Ordering, round 34](../forks/ordering-external.pgn) | 94.Qf3 | 94…Qxf3# | 94.Qg3 | 1 |
| [Ordering, round 35](../forks/ordering-external.pgn) | 34.b4 | 34…Re8+ 35.Kf2 Re2# | 34.Bc1 | 13 |

The [report](report.json) contains the exact positions and all safe choices at that horizon. The replay tests every legal first move when a preventable threat is suspected. It checks all replies to a proposed mating move, requires a legal finish after each reply and rejects stalemate and draws. The round 66 mistake was also flagged by the earlier independent reference evaluation. The two earlier games were outside that screen.

## Emergency move selection

The [prototype](study.mjs) tests what happens if search has no completed iteration. It reconstructs Crownforge's first legal move by piece, source, destination and promotion order, with castling last. On the 44-game set this reproduces the native one-node aggregates of 1,897 turns, 255 agreements with recorded play, 43 unavoidable immediate mates and 59 avoidable immediate mates. The simulation forces a fallback **at every turn**, including turns where the real game had ample search time.

The first pass changes a move only after finding a mating reply and proving an alternative has none. The broad filter keeps captures, kings, promotions and possible direct or discovered checks. The refined filter traces unobstructed lines to the king and checks for a sliding piece behind a moving blocker. En passant, promotion and castling always receive a full test. Both filters include legal moves that do not give check.

| Prevented immediate mates | 8 visits | 32 visits | 128 visits |
| --- | ---: | ---: | ---: |
| Recent, broad filter | 0/59 | 22/59 | 53/59 |
| Recent, refined filter | 9/59 | 51/59 | 59/59 |
| Earlier, broad filter | 1/46 | 13/46 | 40/46 |
| Earlier, refined filter | 14/46 | 38/46 | 46/46 |

A visit means applying one candidate move or reply. Generating and sorting legal moves, testing attacks, and detecting checkmate also cost time. These budgets do not establish equivalent native search depth or elapsed time. On exhaustion the original choice stands. An independent unfiltered pass checked every certified choice. The 78 positions where every move allowed mate in one cannot be repaired by move selection.

We also applied all 87,368 legal root moves, then all 3,098,560 legal replies, to check the filters against the resulting boards. Both included all 116,218 checking replies. The broad filter kept 1,131,548 candidates and the refined filter kept 134,445. The enumeration included 424 en passant captures, 9,149 castles and 9,584 promotions. These are repeated branches of existing positions.

## What changes when starting from the actual moves

We repeated the test using each recorded move as the proposal. This separate experiment gives the immediate check 128 visits. A second pass gets up to another 128 visits to test each checking reply against every evasion and look for an immediate mating finish. It cannot establish safety against a quiet first move. Full three-ply verification then measures the resulting choices outside the selection budget.

The first pass changed the two moves allowing immediate mate. The second prevented the round 35 mate. Its check-only test did not clear a move on 120 turns. The three changes match the table above. The selector was developed with these archives in view.

An [earlier simulation](order-retry.json) processed evasions and finishes in the JavaScript library's order. It also selected 67.Kg5 instead of 67.Kg6 in [round 69](../coordination/coord-external.pgn). Both lose in two. Sorting both lists in native order brought all 3,549 selections into agreement with Rust. To reproduce the discrepancy remove the two `.sort(crownOrder)` calls for evasions and finishes inside `afterChecks` in a temporary copy.

## Reproduce

From the repository root run `node engine-core/experiments/threats/replay.mjs`. It checks the six PGN hashes, the paired openings, results, skill settings, basic perft counts, promotion choices, draw and interruption cases. It uses the repository's pinned chess library, including its internal move API. It compares the recomputed report with the stored JSON. No player data or external services are required.

## Separate interrupted-search pilot

The [native patch](partial.patch) only applies to a temporary copy of the core at `2009960`. It keeps the best fully searched root move if the first iteration stops early. It never publishes a partial score or increases the reported depth. With no completed child it retains the first legal move. This is a separate experiment from the defensive filters.

The rebuilt pilot reproduced 371 against 186 of 1,279 ordinary puzzles at [32 nodes](pilot-32.json) and tied 1,149 at [10,000 nodes](pilot-10000.json) with identical search signatures at the higher budget. At 32 nodes on the recent game positions, 11 immediate mate errors disappeared and six new ones appeared. Native and browser outputs agreed at both puzzle limits. The test host disconnected before the complete additional match archive could be retrieved. The pilot scores are observations only, excluded from verified match totals. The new games use disjoint offsets.

To rebuild the pilot on Linux with the Rust toolchain and dependencies available locally, use a full Git checkout. The original native executable had SHA-256 `8e76824fc9f3c884b4315e07639271f864ba2b331860f5f2f2ee757af7291456` on its build host. Toolchains and CPUs can change the digest.

```bash
set -eu
unset GMA_NNUE_FILE GMA_RESIDUAL_FILE CARGO_TARGET_DIR
D=$(mktemp -d)
mkdir -p "$D/control" "$D/trial"
for arm in control trial; do
  rev=dc69473
  if [ "$arm" = trial ]; then rev=2009960; fi
  git archive "$rev" -- engine-core/{build.rs,kpk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests} | tar -x -C "$D/$arm" --strip-components=1
done
patch --batch --fuzz=0 -d "$D/trial" -p1 < engine-core/experiments/threats/partial.patch
for arm in control trial; do
  RUSTFLAGS='-C target-cpu=native' cargo build --release --locked --manifest-path "$D/$arm/Cargo.toml" --bin uci
done
for n in 32 10000; do
  python3 engine-core/scripts/tactics.py "$D/control/target/release/uci" "$D/trial/target/release/uci" --profile --count 1279 --nodes "$n"
done
```

## Native follow-up and new games

The [plan](PLAN.md) was recorded locally before play, with SHA-256 `290c3915f10b46d6c1a47cd7cf945b83e80a28e97c5a1857d52ca49f401861eb`. Both trials finished every pair on the specified [synthetic openings](development.pgn). The new book has 128 distinct positions at each of plies 8 and 16, with no overlap at those checkpoints with the original book or the two prior development books. We reserved offsets 0–45 after the interrupted pilot. Offsets 68–127 remain unused in this trial.

| Opponent | Offsets | Per move | Wins | Draws | Losses |
| --- | --- | --- | ---: | ---: | ---: |
| [Full native Stockfish 19](protected-external.pgn) | 46–51 | 150 ms | 0 | 0 | 12 |
| [Crownforge default at 2009960](protected-default.pgn) | 52–67 | 12,000 nodes | 8 | 15 | 9 |

The [native patch](defense.patch) includes the partial root fallback and calls [two defensive passes](defense.rs). A main worker at full strength without shared search reserves 256 nodes if its starting limit is at least 4,096. Mate scores skip verification. A pass may visit at most 128 children. Both use the same node counter, cancellation flag and remaining time up to one millisecond before the original deadline. Timing is checked before each child. An incomplete pass keeps the previous move. A replacement clears the old continuation, resets depth to zero and reports the static evaluation. The filter cannot help once time runs out or guarantee safety against a quiet first move.

The [match records](matches.json) include hashes, pair histograms, terminations and timing. The [timed](protected-external.jsonl) and [fixed-node](protected-default.jsonl) logs include all moves, nodes and depths. Depth and nodes were positive on every turn. There was no indication of an emergency replacement during these games. The candidate scored 15.5/32 internally, ahead on four opening pairs, tied on seven and behind on five. There is no basis here to promote the patch.

Both engines used one thread on CPU 6 of an AMD EPYC 9V74 for the timed match, one game at a time, with unrelated work on the shared host. Skill 20, strength limiting off and pondering off. Median elapsed times including communication were 146.855 ms for Crownforge and 154.31 ms for the reference. One Crownforge response and five reference responses reached 300 ms. All 12 games ended in checkmate. There were no time forfeits, adjudications or resignations. These development games cannot establish relative Elo or superiority.

The [reference audit](verified.json) used the official native `sf_19` source at `edb0d9db6731067ec50ce619ff372b463bc4dd5d`, built with `make -j4 build ARCH=x86-64-avx2`, with full network SHA-256 `1a298aa575a085434d29027978dc36867fe9c5bcea9376654b7a8eba1e52dfc2`. The [combined audit](through-defense.json) replays 176 games with archived PGN hashes across 15 trials from expansion through this study. All were losses. This count includes the new 12 and the 80 examined above. It excludes earlier studies without matching manifests and the disconnected pilot. It pools different Crownforge builds and time controls.

## What earlier decisions cost

An [independent replay of the new games](new-games.json) found no missed forced mates in one or two in 518 decisions. No move could avoid mate within two once the opponent had it. With a fresh verification budget, the weaker check-only test switched 50.Kb2 to 50.Kxa1 in round 48. Both lose in two. The latter allows a quiet 50…Qxc2. The replay supplies a new budget even when the engine may have already found a forced loss.

The [early screen](slips.json) took at most one flag per lost game through ply 72, starting at 6,000 reference nodes and repeating at 110,000. It flagged nine games. [Full-history retries](deepen.json) forced both the played move and the suggested defense separately at 440,000 requested nodes each. All nine estimated gaps exceeded one pawn. Stockfish can slightly overshoot the requested node count. The estimates in centipawns are from the mover's perspective. They are neither proofs nor a sample of average error.

| Round | Move | Suggested | Estimated loss | Crownforge at 16× nodes | Estimated gain over played |
| --- | --- | --- | ---: | --- | ---: |
| 47 | 15.Qf4 | e4 | 368 | e4 | 368 |
| 47 | 10…c6 | Be7 | 144 | Ng6 | 94 |
| 48 | 19…Be3 | d6 | 267 | d6 | 267 |
| 49 | 18.Rb1 | Be2 | 198 | Qxd5 | 110 |
| 49 | 15…Nxe5 | Ng7 | 123 | Nxe5 | 0 |
| 50 | 27…Qg6 | Bf8 | 148 | Bc7 | 108 |
| 51 | 17.Rhe1 | Rd2 | 240 | Rhe1 | 0 |
| 51 | 11…Qg5 | Bd7 | 124 | Qxd1+ | 57 |
| 52 | 21.b5 | Qb1 | 240 | b5 | 0 |

At the original recorded node counts Crownforge reproduced all nine moves. With four times the budget it chose none of the suggested defenses. At 16 times the budget it found two, improved four more according to [separate checks of the other choices](alternatives.json), and repeated three mistakes. In round 52 it still expected a small advantage after 21.b5 at depth 15. The reference preferred 21.Qb1 and answered the pawn push with 21…Bxa3. These three persistent disagreements are useful regression cases. None of the deeper retries count as games.

## Validation

The [native tests](tests.rs) compared all 3,549 proposed moves and 3,098,560 replies against the JavaScript study, exercised interruption and checked draws. All 64 Rust tests passed. Native and browser results matched for 1,279 positions at 10,000 nodes and perft returned 197,281 at depth four. The candidate [matched one extra puzzle answer](ordinary.json), 1,150 against 1,149. On [retry](puzzle-retry.json) both returned Rxd6 for 00sKJ with 9,744 main-search nodes and Nc4 with 10,000. Reserving nodes for verification changed which iteration completed. There is no demonstrated tactical gain on this set.

The verified research total stays at [9,476,654 distinct exercises](../coordination/README.md). The analyses here reuse positions or inspect games. No additional puzzles are counted.

## Reproduce the new trial

Use a full checkout, Linux, Bash, GNU tools, Python with `chess==1.11.2`, Node, Rust 1.101.0 including wasm32-unknown-unknown, cached locked dependencies and wasm-bindgen 0.2.100. Set `REFERENCE` to the absolute path of the exact offline binary in the audit. From the repository root choose one mode.

* `bash engine-core/experiments/threats/reproduce.sh verify` checks the archived games and summaries, including the combined audit.
* `bash engine-core/experiments/threats/reproduce.sh build` also rebuilds and tests both versions and rechecks the tactical work. The native builds reproduced both executable hashes on this host. The exact 1×, 4× and 16× retries require the original trial hash.
* `bash engine-core/experiments/threats/reproduce.sh play` additionally rebuilds the opening book and repeats both matches in a fresh temporary directory. Use `CORE` and `INTERNAL_CORES` to specify available logical CPUs. Timing and results can differ. Repeated games on these openings do not qualify as independent replication.
