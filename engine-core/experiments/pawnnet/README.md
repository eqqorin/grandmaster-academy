# A learned correction for pawn structure and king placement

**Research only.** The model scored 22½/40 against its immediate parent
and lost all 24 games to full-strength native Stockfish 19. The move and
game comparisons are inconclusive against the parent. The timing check
failed once. Keep the public build and live site unchanged.

## Paired games

Both colors were played for every opening in the [schedule](MATCH.md).
The [match records](matches.json) include binary and file hashes,
termination reasons, node counts, depths and measured times.

| Opponent and PGN | Wins | Draws | Losses | Score | Pairs won / tied / lost | Pair sign test |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Native Stockfish 19](pawnnet-external.pgn) | 0 | 0 | 24 | 0/24 | 0 / 0 / 12 | 0.00049 |
| [Standard Crownforge](pawnnet-default.pgn) | 21 | 10 | 9 | 26/40 | 11 / 5 / 4 | 0.118 |
| [Defensive parent](pawnnet-parent.pgn) | 17 | 11 | 12 | 22½/40 | 8 / 6 / 6 | 0.791 |

The [two-sided tests](paired.json) use the direction of each non-tied
opening pair. The two internal samples are small. Only the parent comparison
isolates this evaluation change. The [independent replay](replay.json)
covered all 13,790 plies in all 104 games. The [external verification](verified.json)
found 24 checkmates against Crownforge. The [combined ledger](series.json)
across research builds now contains 512 games on 256 paired openings
against two native Stockfish 19 binaries, with **0 wins, 2 draws and
510 losses**. It is a development history across experiments. It does
not estimate the strength of a single build. No authorized offline Torch
binary was available. The next unused book offset is 192.

### Timing and defense

Both engines had one thread on CPU 6 with 150 ms requested per move and
no pondering. [Actual medians](cumulative.json) were 146.03 ms for
Crownforge and 153.73 ms for the reference. Crownforge took at least
300 ms on 19 decisions and Stockfish on 17. One Crownforge move,
35.hxg4 in round 151, took 513.01 ms with zero reported depth and nodes.
That fails the reliability check. Retain the whole pair. [Three fresh
searches and the reference](stalls.json) agreed on hxg4. The position
was already evaluated at −876 cp. The log does not identify the cause
of the delay.

The [short mate audit](tactics.json) checked all 975 Crownforge turns in
the external games. It found no available mate in one or two and no case
where Crownforge allowed a mate in two or less while a move avoided that
horizon. Six plies before the end of round 143, 32.Kc3 avoided the mate
in three allowed by 32.Kc1. [Fresh searches](escape.json) reproduced the
played move. A [forcing tree](proof.json) covers every legal defense from
both king moves. [Python](certificate.py) and [JavaScript](certificate.mjs)
independently verified 19 checkmate leaves after Kc1 and 38 after Kc3.
Black can force mate within three and five moves respectively. These are
upper bounds. Neither king move saves the game.

## What changed

The [experiment plan](PLAN.md) predates the fit. A [32-unit network](network.rs)
learns a bounded correction to the [defensive parent's](../dispatch/README.md)
search evaluation. Each point of view maps the two kings and the pawns to
224 possible inputs. Normalize Black vertically, reflect by the friendly king's
file and share the [integer weights](weights.rs) between views. Subtracting
outputs enforces color symmetry. A cached entry tracks each king separately
alongside the existing pawn key. A king move refreshes the correction even
when the pawn key is unchanged. The search skips this term below six pawns
or six phase units. The public diagnostic scores remain classical.

This follows a known pawn-and-king network design. An earlier
[description by the Ethereal developer](https://talkchess.com/viewtopic.php?p=861688)
also discusses 224 inputs and caching. Crownforge's training code, learned
parameters and inference are its own. No other engine runs inside Crownforge.

## Sample and error

All 1,904 archived games from [56 self-play PGNs](inputs.json) passed replay
and terminal-result checks. Removing duplicate sequences left 1,729 games.
Sampling produced 28,490 distinct king and pawn structures across 768
opening groups. The split keeps the position after eight plies together.
There are no reflected or color-reversed duplicate structures across splits.
The seven earlier diagnostic structures were excluded, and the 52 reserved
game openings shared no eight-ply group with the sample.

Only the offline labeler uses the reference for training. Its 34,210,720
search nodes are work spent labeling positions. They add **zero** puzzles to
the [21,335,448 distinct synthetic exercises](../levers/README.md).
The [filter](fit.py) dropped 5,656 mates or scores outside the range, 5,825
tactical choices and 2,405 large residuals. Of the 14,604 retained rows, 11,560
went to training. Epoch 7 at half scale minimized validation squared error
among all 96 options. The original version and the chosen model were then
compared on the test group.

| Split | Positions | Parent MAE | Trial MAE | Parent RMSE | Trial RMSE |
| --- | ---: | ---: | ---: | ---: | ---: |
| Validation | 1,479 | 67.13 | 65.93 | 84.10 | 82.82 |
| Held out | 1,565 | 68.66 | 67.78 | 86.01 | 85.51 |

Errors are in centipawns relative to the 1,200-node teacher after the fixed
tempo adjustment. The [test change in mean squared error](fit.json) was
−86.00 cp². Resampling the 82 test opening groups 10,000 times gave a 95%
interval of −276.24 to +98.02 cp². The data are compatible with a small
benefit or a regression. This experiment provides no Elo estimate.

## Checks and tactical outcomes

All [75 Rust tests](checks.json) and Clippy passed. The cached Rust correction
matched NumPy exactly on the 28,490 sampled inputs. The [WebAssembly check](parity.txt)
matched the native engine on 1,279 positions and passed depth-four perft.

| Screen | Parent | Network |
| --- | ---: | ---: |
| Ordinary, 10,000 nodes | 1,154 / 1,279 | 1,152 / 1,279 |
| Ordinary, 20,000 nodes | 1,167 / 1,279 | 1,165 / 1,279 |
| Rook drills, 500 nodes | 12 / 80 | 12 / 80 |
| Rook drills, 4,000 nodes | 80 / 80 | 80 / 80 |

The [solution changes](changes.json) include both gains and losses. On
[seven known difficult defenses](evaluation.json), exact matches with the
reference fell from 1 to 0 at 150,000 nodes, from 3 to 1 at 600,000 and
stayed at 3 at 2.4 million. At the largest budget the trial still chose
...Bf6 instead of ...b5 in game 19 and Nf5 instead of Bf1 in game 21.
These are repeated diagnostic probes.

## Do the evaluation changes affect actual moves?

For [one position in each test opening group](moves.json) the two builds
chose the same move 50 times at 12,000 nodes. Among the 32 disagreements,
[forced reference searches](move-results.json) at 120,000 nodes per move
favored the new move 16 times, the parent's move 13 times and tied three.
The two-sided sign test gives p = 0.711. These positions also appeared
in the evaluation test, so this is a follow-up on that sample.

A [post hoc sensitivity check](sensitivity.json) repeated every difference
of at least 100 cp at ten times the budget. The sign held on all six,
including the two regressions. Positive numbers favor the network and
the indices refer to the fixed holdout sample, starting at zero.

| Index | Parent | Trial | 120,000 nodes | 1,200,000 nodes |
| ---: | --- | --- | ---: | ---: |
| 5 | Qb5 | Rc1 | −107 | −158 |
| 18 | Rxh6 | Rd7 | +507 | +549 |
| 42 | Qh2 | Ra8 | −116 | −156 |
| 69 | Qd6 | Qb1 | +159 | +162 |
| 73 | Kf3 | h4 | +294 | +403 |
| 76 | Be5 | Nd5 | +152 | +188 |

The four large gains account for more than the full net change. These
scores are estimates from forcing individual choices. They do not prove
a winning continuation against an opponent.

## Additional distinct synthetic tactics

[Enumeration](spaced.py) screened 58,390,940 legal five-piece diagrams.
Black to move has a king and an unattacked knight, bishop or rook. White
has a king and two pawns on files two to four apart, with a rank difference
of at most one and at least one pawn on ranks two through four. No initial
check, en passant or castling. Retain at least three legal choices and
one unique win or one unique draw when all alternatives lose. Exclude
conditional table outcomes. These are legal diagrams without a claim
that their complete game histories were reconstructed.

| Black piece | Puzzles | Legal moves verified |
| --- | ---: | ---: |
| Knight | 648,842 | 6,290,066 |
| Bishop | 398,390 | 4,741,184 |
| Rook | 472,464 | 8,011,470 |
| **Total** | **1,519,696** | **19,042,720** |

The [manifest](keys.json) has 473,342 only wins and 1,046,354 only draws.
Each stream is strictly ordered by the piece and square tuple. These
positions exclude the attacked pieces in [Escapes](../escapes/README.md)
and the adjacent files in [Levers](../levers/README.md). Previous sets
differ by material, side or ranks. As before, distinct reflected boards
count separately. The cumulative count is **22,855,144**. One diagram
counts once, regardless of legal moves tested or repeated searches.

The [full move check](masks.json) matches origins, destinations and outcomes
between Fathom's root moves and Crownforge's legal generator with child
probes of the same tables. An additional Python Syzygy reader checked
20,282 choices on 1,618 diagrams selected by smallest hash within each
piece, outcome and move class, up to 128 per class.

The [blind engine attempts](answers.json) use the trial binary without
tablebase access. This is a separate search diagnostic because the learned
term is inactive in five-piece endings. The [scoring pass](drills.json)
probed each chosen move independently. The sample is stratified, so these
scores cannot be extrapolated to the full set.

| Nodes requested | Solved | Wins turned into draws | Draws turned into losses |
| ---: | ---: | ---: | ---: |
| 4,000 | 1,013 | 309 | 296 |
| 20,000 | 1,083 | 244 | 291 |

The larger budget recovered 157 solutions, regressed on 87 and missed
448 at both budgets. In the rook class, 20,000 nodes solved 127/128
positions requiring a rook capture but only 29/128 requiring a king move.
This is a useful target for a fresh experiment in endgame search.

## Reproduction

Run at the repository root in an offline development environment. Follow
[Dispatch](../dispatch/README.md) through the defending build. Set `W` to its
scratch directory, `REF` to the native reference and `CONTROL` to the
unchanged default UCI build. See [the pinned hashes](MATCH.md). Use an
empty scratch directory for the new trial. Python 3.12, chess 1.11.2 and
NumPy 2.3.5 were used. The host has Rust, Clippy, wasm32-unknown-unknown,
wasm-bindgen 0.2.100, Node and a populated Cargo cache. Bit-for-bit
reproduction also depends on the toolchain, CPU and numerical libraries.

```bash
set -euo pipefail
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2 PYTHONDONTWRITEBYTECODE=1
export OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 OMP_NUM_THREADS=1
unset CARGO_TARGET_DIR GMA_RESIDUAL_FILE GMA_NNUE_FILE RUSTFLAGS
P=engine-core/experiments/pawnnet
D=engine-core/data/pawnnet
mkdir "$D"
parent="$W/defending"
RUSTFLAGS='-C target-cpu=native' cargo build --locked --release \
  --manifest-path "$parent/Cargo.toml" --bin eval_probe
python3 "$P/corpus.py" "$D" "$parent/target/release/eval_probe"
cmp "$D/sampling.json" "$P/sampling.json"
for shard in 0 1 2 3 4; do
  python3 "$P/label.py" "$D" "$REF" "$shard"
done
python3 "$P/fit.py" "$D"
cmp "$D/weights.rs" "$P/weights.rs"
cmp "$D/fit.json" "$P/fit.json"
bash "$P/build.sh" "$parent" "$D" > "$D/build.log" 2>&1
python3 "$P/consistency.py" "$D" | cmp - "$P/checks.json"
bash "$P/parity.sh" "$D" trial
exe="$D/trial/target/release/uci"
python3 "$P/../lifts/screen.py" "$exe" | cmp - "$P/bench.json"
python3 "$P/../levers/branches_cf.py" "$exe" | cmp - "$P/network.json"
python3 "$P/compare.py" "$P" "$REF" | cmp - "$P/extra.json"
python3 "$P/compare.py" "$P" --audit | cmp - "$P/evaluation.json"
python3 "$P/freeze.py" "$D/trial/wasmcheck/wasm/gma_engine_bg.wasm" | cmp - "$P/screen.json"
python3 "$P/run.py" --check "$REF"
```

The five shards originally ran concurrently, each with its own process.
Two labels at indices 8,541 and 9,360 hit the reference's maximum depth
after 980 and 979 nodes. The initial minimum-node assertion stopped these
shards. The corrected [labeler](label.py) verified that the lines ended
in checkmate and resumed at the first unwritten row. Both were excluded
by the ordinary mate filter. No positions were double-counted.

The [frozen sample](sampling.json) and [file hashes](inputs.json) identify
the exact inputs. Use the following commands to replay the stored matches
without scheduling any games. The Python audit writes its reports before
returning 2 for a failed search reliability check. The JavaScript replay
uses the site's independent chess library.

```bash
status=0
python3 "$P/run.py" --audit "$P" "$REF" "$D/replay" || status=$?
test "$status" = 0 || test "$status" = 2
for f in matches paired verified series cumulative; do
  cmp "$D/replay/$f.json" "$P/$f.json"
done
node "$P/../races/replay.mjs" --pawnnet | cmp - "$P/replay.json"
node "$P/../races/tactics.mjs" --pawnnet | cmp - "$P/tactics.json"
```

The original match invocation was
`python3 "$P/run.py" --play "$D/games" "$REF" "$CONTROL" "$exe" "$parent/target/release/uci"`.
Wall times and games can vary with scheduling. Do not pool new games with
this record or treat the same openings as fresh.

To reproduce the move checks with the same scratch data and binaries,
run the following after the build. The certificate replays need only
the repository and the respective chess libraries.

```bash
python3 "$P/holdout.py" "$D" "$parent/target/release/uci" "$exe" "$REF" | cmp - "$P/moves.json"
python3 "$P/holdout.py" "$D" --audit | cmp - "$P/move-results.json"
python3 "$P/sensitivity.py" "$D" "$REF" | cmp - "$P/sensitivity.json"
python3 "$P/expired.py" "$exe" "$REF" | cmp - "$P/expired.json"
python3 "$P/expired.py" --audit | cmp - "$P/stalls.json"
python3 "$P/escape.py" "$exe" "$REF" | cmp - "$P/escape.json"
python3 "$P/certificate.py" "$REF" | cmp - "$P/proof.json"
python3 "$P/certificate.py" --audit
node "$P/certificate.mjs"
```

For the separate synthetic exercise study, `F` is the Fathom checkout
and `TB` the local Syzygy files used in the [previous experiment](../levers/README.md).
The build verifies the table hashes and Fathom revision. The generator
compiles the independent Crownforge checker from the historical source
revision pinned in the checker script. It requires local Git history.

```bash
for step in --build --generate; do
  python3 "$P/spaced.py" "$D/spaced" "$F" "$TB" "$step"
done
python3 "$P/spaced.py" "$D/spaced" "$F" "$TB" --audit | cmp - "$P/keys.json"
python3 "$P/../levers/legals.py" "$D/spaced" "$F" "$TB" "$D/masks" "$P/keys.json" | cmp - "$P/masks.json"
python3 "$P/drills.py" "$exe" | cmp - "$P/answers.json"
python3 "$P/drills.py" --audit "$TB" | cmp - "$P/drills.json"
```
