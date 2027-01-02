# Continuation history, follow-up and combined builds

**No win against full native Stockfish 19.** There was one draw in these 64 timed games. All 128 opening pairs including 96 internal pairs finished. The larger internal test did not reproduce the size of the initial lead. Keep the experimental code out of the default engine and website.

| Build | Opponent | Offsets | Wins | Draws | Losses | Points | Pairs ahead / tied / behind |
| --- | --- | --- | ---: | ---: | ---: | ---: | --- |
| Continuation, Intel | [Stockfish 19](context-external.pgn) | 0–7 | 0 | 1 | 15 | 0.5/16 | 0 / 0 / 8 |
| Continuation, Intel | [Default](context-default.pgn) | 8–31 | 24 | 13 | 11 | 30.5/48 | 13 / 6 / 5 |
| Continuation, AMD | [Stockfish 19](second/return-external.pgn) | 32–47 | 0 | 0 | 32 | 0/32 | 0 / 0 / 16 |
| Continuation, AMD | [Default](second/return-default.pgn) | 48–95 | 35 | 30 | 31 | 50/96 | 15 / 21 / 12 |
| Both changes, AMD | [Stockfish 19](combined/both-external.pgn) | 96–103 | 0 | 0 | 16 | 0/16 | 0 / 0 / 8 |
| Both changes, AMD | [Continuation alone](combined/both-continuation.pgn) | 104–127 | 18 | 15 | 15 | 25.5/48 | 4 / 19 / 1 |

The [first plan](PLAN.md), [local follow-up plan](FOLLOWUP.md) and [combination plan](COMBINE.md) used different zero-based offsets in the [same opening book](../quiescence/development.pgn). The first result motivated the second sample. The third experiment measured adding the previous [connected-passer evaluation](../passers/README.md) to continuation history. No retuning or learning from game results. All external games used one logical CPU for both players, one thread per side, 150 ms per move, skill 20, strength limiting and pondering off. Internal games used 12,000 nodes per move and ran two at a time. These development runs used shared machines. Other research ran concurrently on separate logical CPUs.

An [independent replay](combined/replay.json) checked all 256 games and 34,991 plies including book moves with the site's JavaScript chess library. It verifies the opening, both colors, move agreement with the per-ply logs, hashes, player IDs and terminal results. The [second native audit](second/original-host.json) rechecked all 208 earlier games with the original executable plus the follow-up 32. The [combined trial audit](combined/verified.json) adds 16 with that same opponent, separately from the [Intel match](verified.json). [Totals by reference digest](combined/summary.json) cover 272 games with complete verification records across multiple Crownforge builds and budgets. **0 wins, 1 draw, 271 losses.** Treat this as an inventory of development tests.

[Six earlier PGNs](legacy.json) fall outside that series. They lack the full match manifests. Replaying those 64 games confirmed 63 losses and a different threefold draw as White in [round 184](../focused.pgn), on plies 31, 35 and 39. The PGNs identify the reference by a 12-character binary hash prefix only. The latest round 8 draw was the first draw in the fully documented series. The project recorded round 184 earlier.

## How much did the changes help?

* The first trial scored 63.5% against the default. The [larger sample](second/summary.json) scored 52.1%. A descriptive two-sided exact sign test, excluding pairs with tied scores, gives p = 0.096 and 0.701 respectively. For the combination it gives p = 0.375 on just five non-tied pairs. None shows a reliable advantage. No confirmatory match or independent replication against the reference has been attempted here.
* On the AMD EPYC 9V74 the external games ran one at a time on CPU 6. [Follow-up logs](second/matches.json) show median response times including communication of 145.87 and 153.06 ms, respectively. Nine Crownforge moves and 22 reference moves took at least 300 ms. [Combination logs](combined/matches.json) show 146.19 and 153.685 ms, with nine and eight such moves. The internal games ran on CPUs 0 and 1. All these moves reported positive depth and node counts. Every loss to Stockfish in these trials ended by checkmate.
* The combined build passed 67 Rust tests and browser parity at 10,000 nodes on 1,279 positions with perft at depth four. It solved [1,151 versus 1,149](combined/both-10000.json) with 12 gains and 10 losses. At [20,000 nodes](combined/both-20000.json) both solved 1,163, with 12 gains and 12 losses. Both budgets repeated the errors on 01wyO, 0232z, 0AaTE and 0QU25.
* The [defensive screen](second/slips.json) found 20 potential improvements through ply 72 of the 32 follow-up losses. At most one was selected per game. All 20 alternatives still scored better in [forced searches](second/flags.json) with full histories and 440,000 reference nodes per option. At 120,000 nodes for each local build, the combination changed three decisions, improving two and worsening one. These cases are selected after play.

[The deeper check](second/deep.json) used 1,920,000 nodes per build and two million reference nodes per forced choice. Scores are estimated centipawns for the side to move.

| Position | Continuation at 120k | Both at 120k | Continuation at 1.92M | Both at 1.92M |
| --- | --- | --- | --- | --- |
| Round 35, Black move 13 | cxb5 (−335) | Nd7 (−51) | cxb5 (−330) | Nd7 (−91) |
| Round 37, Black move 30 | Qe8 (−128) | Qh4 (−253) | f5 (−94) | Qe8 (−129) |
| Round 45, White move 23 | Rac1 (−282) | dxe5 (−61) | Rac1 (−288) | Rac1 (−288) |

The gain in round 35 persisted. The gain in round 45 disappeared. At the larger budget, 23.dxe5 still scored −46 cp when forced. A higher node budget alone did not resolve this tactical error.

## What changed in the draw

The [logged move budgets](turns.json) allow a controlled replay of all 65 White decisions after the book. On a separate machine, each local engine saw the exact actual history and the number of nodes used by Crownforge on that turn. Each engine used a single UCI session for the game. The continuation build reproduced all 65 played moves, depths and node counts. The default selected 47 of those moves. This exercise constrains the history, so it cannot show what the default would have scored in a different game.

Forced searches at 440,000 nodes compared all 18 differences. The largest apparent improvement came at 32.Qc2 and the largest apparent deterioration at 47.Rb7. With two million nodes per forced move the first advantage increased to 34 cp (Qc2 −3, Bb7 −37) and the second difference fell to two cp (Rb7 −2, Rd7 0). This does not show that any one move caused the draw.

## When promotion loses a win

The [exact endgame check](outcomes.json) uses the 11,812 five-piece positions previously identified in which the unique promotion exercise key draws but a different move wins. Discard file reflections, remove the original sample and its reflections, then exclude the previously tested 1,024 cases. The remaining 4,867 are part of the existing synthetic total. Each retained board and every legal move were verified against Syzygy WDL. Each engine made one independent choice with at most 4,000 nodes. The tablebase judged that choice after search. Players had no access to the labels. W means the move preserves a win, D allows a draw and L loses. Each letter in a triple represents one of the first three engines below in order.

| Build | Preserved a win | Allowed a draw | Lost |
| --- | ---: | ---: | ---: |
| Default | 4,573 | 294 | 0 |
| Connected passed pawns | 4,690 | 177 | 0 |
| Continuation history | 4,578 | 289 | 0 |
| [Both changes](combined/combined-endings.json) | 4,689 | 178 | 0 |

Compared with the default, continuation history alone gained 32 wins and lost 27 on these positions. The pawn term alone gained 158 and lost 41. After seeing those scores the [combination trial](COMBINE.md) used exactly the same two patches and no retuning. Its test on the same cases is exploratory. It also found the sole winning move on all 1,024 [separate positions](../passers/only.json), a score the default had already achieved. None of these are engine match victories.

## Reproduction

Use the [first study's environment](README.md#reproduction). The original AMD host used Rust 1.101.0. Required native binaries CONTROL, TRIAL and LOCAL_REF are identified in [FOLLOWUP.md](FOLLOWUP.md). PASSER_DATA contains the earlier [tablebase records, control and passer binaries](../passers/README.md). The browser and command-line checks operate locally. Sixteen Python tests passed across the gauntlet, verification, tactical and release test modules. JavaScript replay and the [new 256-opening book](development.pgn) checks can run independently of timed play.

```bash
set -euo pipefail
F=engine-core/experiments
S=engine-core/scripts
E="$F/continuation"
D=$(mktemp -d)
(cd "$S" && python3 -m unittest test_reference test_gauntlet test_tactics test_release)
node "$E/replay.mjs" all | cmp - "$E/combined/replay.json"
mkdir "$D/second" "$D/combined"
python3 "$E/followup.py" "$E/second" "$D/second" "$LOCAL_REF"
python3 "$E/combined.py" "$E/combined" "$D/combined" "$LOCAL_REF"
for f in matches.json original-host.json summary.json; do
    cmp "$D/second/$f" "$E/second/$f"
done
for f in matches.json verified.json summary.json; do
    cmp "$D/combined/$f" "$E/combined/$f"
done
python3 "$E/legacy.py" "$LOCAL_REF" | cmp - "$E/legacy.json"
python3 "$E/openings.py" "$E/development.pgn" "$LOCAL_REF"
```

To reproduce the local comparison and diagnostic positions, retain full command output and use a separate scratch directory. The build script prints the combined executable hash. Playing the same games again may produce different results. The verification steps above only replay the original games.

```bash
C=$(mktemp -d)
bash "$E/combine.sh" "$C" "$CONTROL"
BOTH="$C/both-uci"
python3 "$E/turns.py" "$CONTROL" "$TRIAL" "$LOCAL_REF" > "$C/turns.json"
python3 "$E/outcomes.py" "$PASSER_DATA" "$TRIAL" > "$C/outcomes.json"
python3 "$E/combined_endings.py" "$PASSER_DATA" "$BOTH" > "$C/combined-endings.json"
python3 "$S/defensive_decisions.py" --teacher "$LOCAL_REF" "$E/second/return-external.pgn" > "$C/slips.json"
cmp "$C/slips.json" "$E/second/slips.json"
python3 "$E/flags.py" "$E/second" "$LOCAL_REF" "$TRIAL" "$BOTH" > "$C/flags.json"
python3 "$E/deep.py" "$TRIAL" "$BOTH" "$LOCAL_REF" > "$C/deep.json"
```

The original play commands are below. Only use these for an independent reproduction in empty log locations. The combined script checks the first three binary digests and both preflight reports.

```bash
BOOK="$F/quiescence/development.pgn"
G=$(mktemp -d)
taskset -c 6 python3 "$S/gauntlet.py" "$TRIAL" "$LOCAL_REF" --book "$BOOK" \
    --pairs 16 --offset 32 --jobs 1 --ms 150 --full-reference --out "$G/return-external.jsonl"
taskset -c 0,1 python3 "$S/gauntlet.py" "$TRIAL" "$CONTROL" --book "$BOOK" \
    --pairs 48 --offset 48 --jobs 2 --nodes 12000 --out "$G/return-default.jsonl"
python3 "$E/followup.py" "$G" "$G" "$LOCAL_REF"
bash "$E/play_combined.sh" "$C" "$TRIAL" "$LOCAL_REF"
python3 "$E/combined.py" "$C" "$C" "$LOCAL_REF"
```

For future development, [a new synthetic book](development.pgn) contains 256 openings from 658 attempts. The generator accepts a final position within 35 cp at 24,000 nodes. [Independent checks](openings.py) found 512 distinct placements with turn after plies 8 and 16, disjoint at those checkpoints from all five prior books. Its SHA-256 is `1e0b323f8f8a4588add99f9e5097b34052fb57ea7e3996d467d34a4ef92a52e0`. None of these openings were used in the above studies. Use different fresh openings for a preregistered superiority match and for independent replication.

```bash
python3 "$S/research_openings.py" --teacher "$LOCAL_REF" --avoid "$F/expansion/development.pgn" \
    --avoid "$F/forks/development.pgn" --avoid "$F/threats/development.pgn" \
    --avoid "$F/quiescence/development.pgn" --seed 864197 --count 256 --out "$D/development.pgn"
python3 "$E/openings.py" "$D/development.pgn" "$LOCAL_REF"
```
