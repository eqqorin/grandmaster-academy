# Repeated quiescence searches

Crownforge reached the same conclusions with fewer visits on the fixed-depth sample. **There was no measured time or playing-strength improvement.** This remains an isolated experiment. The default engine, training data and website are unchanged.

## How the trial works

The [patch](horizon.patch) connects a [private cache](horizon.rs) to quiescence, the search for captures, promotions and forced check evasions at the normal depth limit. Only a completed request with the same full position hash, ply and one-centipawn window is eligible. Reusing the exact request preserves the returned score even when it falls outside the window. The code checks repetition and terminal conditions before the lookup. A hit still costs one node. It cannot overwrite the main transposition table.

Restrict reuse to positions with a reset halfmove clock, following a capture or pawn move. Skip null searches, repetitions, cancellation, optional quiet forks, correction history, external outcome hints and wide windows. The table holds 16,384 slots of 16 bytes each on this host, an extra 256 KiB per worker allocated once per search. New tests check aliasing, changed clocks, ply, windows and context, cancellation, repetition and rebuilding the full line. There is no guarantee against a collision in the full 64-bit position hash.

## Results

The [plan](PLAN.md) was recorded before tests and matches with SHA-256 `fcd68f84d8f9cd42ae3ab21b7b0ebbe2c05c79f6cd9317224736b802521e0dcb`. The [fixed-depth comparison](fixed.py) took the first occurrence of each position including turn, castling and en passant, sorted by the SHA-256 of those four FEN fields. It used the first 128 from the 683 post-opening Crownforge decisions in the [previous match](../passers/passers-external.pgn). Both engines received the actual preceding moves. The engine going first alternated.

| [Depth six](fixed.json) | Default | Trial |
| --- | ---: | ---: |
| Total nodes | 1,541,407 | 1,484,629 |
| Total elapsed seconds | 3.851 | 3.854 |
| [Ordinary puzzles](regular.json) at 10,000 nodes | 1,149/1,279 | 1,149/1,279 |

The completed depth, score and whole principal variation matched on all 128 searches. The trial saved work in 125 positions, with 56,778 fewer visits overall (3.68%). The median ratio of default to trial time was 0.965. These single timings include engine communication and concurrent work on a shared host. The ordinary test found no changes between correct and incorrect first moves. It does not establish that all wrong choices stayed the same. All 64 Rust tests passed. Native and browser scores, moves, lines, depths and node counts matched across the full 1,279-position parity test at 10,000 nodes. Starting-position perft at depth four was 197,281.

## Complete paired matches

| Opponent | Zero-based offsets | Per move | Wins | Draws | Losses |
| --- | --- | --- | ---: | ---: | ---: |
| [Full native Stockfish 19](horizon-external.pgn) | 96–103 | 150 ms | 0 | 0 | 16 |
| [Default Crownforge](horizon-default.pgn) | 104–127 | 12,000 nodes | 16 | 15 | 17 |

Both colors of each [development opening](../threats/development.pgn) finished with board results. The [internal trial](horizon-default.jsonl) scored 23.5/48 across 24 pairs, ahead on three, tied on sixteen and behind on five. Fixed-node play ran two games at a time on CPUs 0 and 1. The [timed trial](horizon-external.jsonl) used the same full native opponent and network as [the previous study](../passers/verified.json), one game at a time on CPU 6 of a shared AMD EPYC 9V74. One thread each, maximum skill 20, strength limiting and pondering off. Other processes ran on the host during the test.

The [game records](matches.json) include both binary hashes, clocks, per-side depth and terminations. Median response times including communication were 146.89 ms for Crownforge and 154.545 ms for Stockfish. Nine and ten responses respectively took at least 300 ms. All 16 games ended in checkmate. These are short development games, unsuitable for an Elo estimate or superiority claim.

**Two zero-node responses.** In round 103 as Black, Crownforge returned 35…h5 after 158.36 ms and 44…d4 after 323.97 ms without completing a node. Both losses in this pair remain in the archive. A [full-history retry](interruption.json) reproduced both choices at one and 32 nodes. At 120,000 nodes it selected 35…b6 and 44…Qa6. Independent forced analyses at 440,000 requested reference nodes scored b6 149 cp better than h5 and Qa6 437 cp worse than d4. The reference already assessed Black at −578 and −1,263 cp before the moves. The record cannot isolate why no search completed on the timed turns.

The [independent JavaScript replay](replay.json) compared the moves against the logs and verified all results and both colors on 60 different openings across the last two studies. It checked 16,323 plies including the openings in 120 games. The totals arrays are losses, draws, wins. The [native opponent audit](verified.json) and [cumulative replay](through-horizon.json) cover all 16 new losses and 208 verified losses in total across different builds and time budgets. The cumulative set excludes older studies without matching manifests. These games and all repeated position tests add zero new synthetic puzzles. The distinct exercise count remains 11,774,938.

## Missed chances and early mistakes

This follow-up was chosen after the games. Scores are estimates from the mover's perspective. They are sensitive to search budget and candidate selection. Neither a positive estimate nor a better alternative proves a game win.

* The [prior screen](passers-opportunities.json) and [current screen](horizon-opportunities.json) examined 667 and 786 turns after each engine had made a move beyond the opening. They used a fresh 12,000-node reference search on each position and 240,000 on each game's two most promising estimates. A [full-history follow-up](review.py) took the largest reviewed score in each match and compared individual moves. The last [independent searches](peak.py) requested two million nodes per option. The reference can slightly exceed the requested count.
* In [round 69](passers-peak.json), the initial +64 cp for 10.Nb5 did not hold. The final unrestricted search chose the actual 10.h3. Separate forced searches gave h3 +22 and Nb5 +9. In [round 104](horizon-peak.json), 10…Na6 retained +46 against −2 for 10…a5. The evaluation difference was below half a pawn.
* The [first](passers-slips.json) and [second](horizon-slips.json) early-error screens flagged at most one decision per lost game through ply 72. After 6,000 and 110,000-node searches, [five earlier cases](passers-review.json) and [ten new cases](horizon-review.json) were checked using full game histories. At 440,000 requested nodes for each forced choice, all fifteen alternatives still scored better. On all fifteen positions the two Crownforge builds agreed with each other at 120,000 nodes. The three largest gaps occurred on move 15.

For the [three gaps of at least 300 cp](depth.json), both builds were retested with the full moves at four and sixteen times the 120,000-node analysis budget. Each forced choice below was independently assessed at two million requested reference nodes. Both builds picked the same moves at each limit.

| Round and side | Played | At 480,000 | At 1,920,000 | Earlier suggestion |
| --- | --- | --- | --- | --- |
| 100 Black | a6 (−357) | exd4 (−140) | Nf5 (−24) | e4 (+12) |
| 102 Black | e5 (−430) | Nh4 (−273) | Nh4 (−273) | Be6 (+6) |
| 102 White | Qg4 (−529) | Bc3 (−124) | Bc3 (−124) | Bd2 (−131) |

The largest unresolved difference is 279 cp after 15…Nh4 in round 102. At depth eleven Crownforge assessed this position at +62 cp. The gap merits tracing how each side handles the defense after 15…Be6 and the reply to 15…Nh4. These are selected failures. Use other positions to test any change motivated by them.

## Reproduction and next openings

Use a full checkout with 69d4e24, cached Rust dependencies, Rust 1.101.0 and its wasm32-unknown-unknown target, wasm-bindgen 0.2.100, GNU patch and tar, Node and Python with chess 1.11.2. The study used Linux with taskset. Executable hashes can depend on paths, CPU and toolchain. The archived reference must match the original SHA-256 in [the reference manifest](verified.json).

* From the repository root set `E=engine-core/experiments/quiescence` and set R to the full native comparison binary. Run `bash "$E/audit.sh" "$R"` to repeat both replays and check the cumulative result without scheduling games.
* For a fresh build use `bash "$E/rebuild.sh"` and set D to the printed private output directory. The original trial used the unchanged control from the passer study. [study.py](study.py) documents the exact game invocations through its optional `--play external` and `--play default` modes. Repeated games are excluded from these results.
* To reproduce the post-match checks on the original logs and builds use the commands below. Keep the archived results in place.

```bash
S=engine-core/scripts
for tag in passers horizon; do
    source="$E"
    if [ "$tag" = passers ]; then source="$E/../passers"; fi
    cp "$source/$tag-external.pgn" "$D/"
    python3 "$S/opportunities.py" --teacher "$R" --verified "$source/verified.json" \
        --workers 1 "$source" > "$D/$tag-opportunities.json"
    python3 "$S/defensive_decisions.py" --teacher "$R" "$source/$tag-external.pgn" > "$D/$tag-slips.json"
    python3 "$E/review.py" "$D" "$tag" "$R" > "$D/$tag-review.json"
    python3 "$E/peak.py" "$D" "$tag" "$R" > "$D/$tag-peak.json"
done
python3 "$E/depth.py" "$D" "$R" > "$D/depth.json"
python3 "$E/interruption.py" "$D" "$R" > "$D/interruption.json"
```

The prior development book has now been used or reserved in full. For future development only, the [new book](development.pgn) was generated with offline engine play, seed 864091. It accepted 128 of 327 attempts. [Validation](openings.py) confirmed 256 distinct positions after plies eight and sixteen, with no overlap at those checkpoints with the four prior suites. The generator accepts endpoints assessed within 35 cp at 24,000 reference nodes. No games in this report used the new book. Reserve separate fresh openings for any confirmatory match and independent replication.

```bash
F=engine-core/experiments
python3 "$S/research_openings.py" --teacher "$R" --avoid "$F/expansion/development.pgn" \
    --avoid "$F/forks/development.pgn" --avoid "$F/threats/development.pgn" \
    --seed 864091 --count 128 --out "$D/development.pgn"
python3 "$E/openings.py" "$D/development.pgn" "$R"
```

Book SHA-256 `3c2be4624c3a2c21da293e524eb452400493ee84afd5f7e109e2b0bfea753e17`.
