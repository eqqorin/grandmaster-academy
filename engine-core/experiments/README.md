# Crownforge strength experiments

## January 1, 2027 (UTC)

### [Testing capture history in games](caporder/README.md)

Reject capture history for release. It scored 6 wins, 10 draws and 16 losses against the control and lost all 16 games to native Stockfish 19. The [branch recount](caporder/all-external.json) covers **0 wins, 3 draws and 869 losses** across 436 pairs. Three versions missed [12...Nd5](caporder/bishop.json) at 18,688 nodes and found it at 37,376. The [synthetic count](lantern/ledger.json) remains 50,742,947. Start the [fresh book](caporder/development.pgn) at offset zero.

### [Quiescence, capture history and the best chances in 16 games](lantern/README.md)

The isolated quiescence change scored 9 wins, 5 draws and 10 losses internally. It lost all 16 games to full native Stockfish 19. The [branch archive](lantern/all-external.json) has **0 wins, 3 draws and 853 losses** across 428 pairs. Capture history gained three regular hits at 10,000 nodes and broke even at 60,000. The [ledger](lantern/ledger.json) adds 6,913 validated problems for **50,742,947 distinct synthetic exercises**. Keep the default. The next unused [opening](invasion/development.pgn) is offset 40.

### [Testing the mate search in games](rim/README.md)

The combined mate search scored eight wins, eight draws and eight losses against its control. It lost all 16 games to native Stockfish 19. The [branch archive](rim/all-external.json) has **0 wins, 3 draws and 837 losses** across 420 pairs. The [puzzle count](invasion/count.json) stays at 50,736,034. Keep the default and test the quiescence change separately. The next unused [opening](invasion/development.pgn) is offset 20.

### [Quiet attacks and forced finishes](invasion/README.md)

The ordering trial scored 12 wins, 15 draws and 13 losses internally and lost all 24 games against full native Stockfish 19. The [branch archive](invasion/all-external.json) covers **0 wins, 3 draws and 821 losses** from 412 pairs. A separate mate search gained 103 of 795 archived finishes at 1,024 nodes. The [ledger](invasion/count.json) adds 251 verified problems, for **50,736,034 distinct synthetic exercises**. Keep the default. Start the [next book](invasion/development.pgn) at offset zero.

### [Four-unit pressure model](pressure/README.md)

The quantized model scored 15 wins, 17 draws and 8 losses against the control at equal nodes. It lost 24/24 to full native Stockfish 19 and had one turn with no search. The [archive](pressure/all-external.json) covers **0 wins, 3 draws and 797 losses** across 400 pairs. We retested puzzles from the existing bank. The total remains **50,735,783 distinct synthetic exercises**. Keep the default. The next unused [development opening](pressure/development.pgn) is offset 32.

### [Pawn pushes that uncover an attack](rookwins/uncover/README.md)

The pilot found 20…f6 at 8 million nodes. It still played 18.Bxg7. On 96 previously selected decisions the average change was −2.35 cp at 150,000 nodes and +1.88 cp at 600,000. This trial adds no games or new puzzles. Keep the default and use fresh openings for the next match.

### [Testing winning captures in full games](rookwins/README.md)

The capture trial lost all 24 games against full native Stockfish 19. All 20 pairs against the default produced identical moves. The [archive](rookwins/all-external.json) covers 388 pairs with **0 wins, 3 draws and 773 losses**. [Seven drills](rookwins/winning-captures.pgn) revisit the **50,735,783 distinct synthetic exercises** already counted. The [round 37 analysis](rookwins/critical.json) identifies a costly pawn grab that persisted at 8 million nodes. Keep the default and use fresh openings for the next trial. The rookhold book is exhausted.

### [Rook endings and winning captures](rookhold/README.md)

The draw trial lost all 24 games against full native Stockfish 19 and scored 20/40 against the integrated control. [42 series](rookhold/all-external.json) now cover **0 wins, 3 draws and 749 losses** across 376 paired openings. The [new defenses](rookhold/keys.json) bring the total to **50,735,783 distinct synthetic puzzles**. A separate winning-capture rule recovered seven answers in cold search. Keep both prototypes offline. Next unused offset 32 in the [new book](rookhold/development.pgn).

### [Capture ordering and promotion defense](pawnfilter/README.md)

Crownforge drew [round 193](pawnfilter/pawnfilter-external.pgn#L289) against native Stockfish 19. The candidate scored 0.5/24 externally and 21.5/40 against firstpass. Keep the control. The [archive](pawnfilter/all-external.json) has **0 wins, 3 draws and 725 losses** across 364 pairs. The [new set](pawnfilter/keys.json) adds 9,417,686 verified defenses for **42,047,502 unique synthetic puzzles**. Next opening offset 216.

### [Revisiting a costly quiet move](rootcost/README.md)

Move ordering changed 26 of 96 development decisions. The candidate scored 19/40 against firstpass and lost all 24 games to native Stockfish 19. The [archive](rootcost/all-external.json) has **0 wins, 2 draws and 702 losses** across 352 pairs. Keep the current control. Still 32,629,816 distinct synthetic puzzles. Next opening offset 184.

### [Calibrating the ends of forcing lines](leaves/README.md)

The retuned evaluator reduced held-out scoring loss by 2.1%. It scored 18.5/40 against firstpass and lost all 24 games to native Stockfish 19. Keep the control. The [verified record](leaves/all-external.json) spans 340 pairs with **0 wins, 2 draws and 678 losses**. The count of 32,629,816 distinct synthetic puzzles is unchanged. Next opening offset 152.

### [Queen capture extension](raids/README.md)

The candidate scored 19/40 against firstpass. Only one opening pair produced different move sequences. Native Stockfish 19 won all 24 games by checkmate. The [full record](raids/all-external.json) has **0 wins, 2 draws and 654 losses** over 328 opening pairs. The verified puzzle count remains **32,629,816**. The next unused [opening offset](rookrace/development.pgn) is 120. Keep the original control. No deployment.

### [Learned quiet move order](priority/README.md)

The trial scored 21/40 against firstpass and lost all 24 games to native Stockfish 19. All 1,087 Crownforge turns completed a search. The [full record](priority/all-external.json) is **0 wins, 2 draws and 630 losses** over 316 paired openings. The verified puzzle count remains **32,629,816**. A [separate cache](priority/memo/README.md) was slower. Keep firstpass as the research baseline. The next unused [opening offset](rookrace/development.pgn) is 88. No deployment.

### [Quiet move evaluation](quietpairs/README.md)

Reject the fitted weights. Held-out scoring loss fell 11.76%, but the candidate scored 12.5/40 against its predecessor. Native Stockfish 19 won all 24 games by checkmate. The [full record](quietpairs/all-external.json) has **0 wins, 2 draws and 606 losses** over 304 paired openings. Training examples added no new puzzles. The verified total stays at **32,629,816**. The next unused [opening offset](rookrace/development.pgn) is 56. Keep firstpass as the research baseline. No deployment.

### [First completed search and emergency choices](firstpass/README.md)

The [new fallback](firstpass/answers.json) solved 650,181 more of 6,845,368 new positions. The total is **32,629,816 distinct verified synthetic puzzles**. All 1,045 Crownforge turns completed a search. Native Stockfish 19 won all 24 games. The [full development record](firstpass/all-external.json) has **0 wins, 2 draws and 582 losses** across 292 paired openings. The next unused [opening offset](rookrace/development.pgn) is 24. No promotion or deployment.

### [Sliding attack match](rookrace/lanes/README.md)

The isolated speed build lost all 24 games against native Stockfish 19. Both engines preferred 19.h4 in a [recheck](rookrace/lanes/delay.json) of one stalled 19.f3. The [latest full record](rookrace/lanes/all-external.json) has **0 wins, 2 draws and 558 losses** over 280 paired openings. There are **25,784,448 distinct synthetic puzzles**. The next unused offset in the [new book](rookrace/development.pgn) is 12. No promotion or deployment.

### [Rook against pawn](rookrace/README.md)

At 20,000 nodes the new evaluation found 33 of 128 winning king moves, up from 19. Captures regressed on the earlier [diagnostic set](rookrace/old.json). No game reached the target ending on the board. The trial scored 20/40 against the parent and lost all 24 games against native Stockfish 19. One zero-node move failed reliability. [The full record](rookrace/cumulative.json) has **0 wins, 2 draws and 534 losses** over 268 paired openings. The [new puzzles](rookrace/keys.json) bring the total to **25,784,448**. The [speed pilot](rookrace/throughput.json) used 9.4% less aggregate CPU time for equal work. The [next plan](rookrace/lanes/MATCH.md) reserves offsets 0–11 in the fresh book. No deployment.

### [King and pawn network](pawnnet/README.md)

The [trained network](pawnnet/fit.json) scored 22½/40 against the defensive parent and 26/40 against standard Crownforge. Neither paired result establishes an improvement. Native Stockfish 19 won all 24 games. The [development record](pawnnet/cumulative.json) stands at **0 wins, 2 draws and 510 losses** across 256 paired openings. One zero-node move failed the reliability check. [Separated pawns](pawnnet/keys.json) add 1,519,696 distinct exercises for a cumulative **22,855,144**. Next unused development offset 192. No release or live changes.

### [Quiet defenses and king safety](levers/README.md)

The [new endgames](levers/keys.json) bring the total to **21,335,448 distinct synthetic exercises**. A rescue rule and a separate [pawn contact evaluation](levers/storm/README.md) each scored 18½/40 against the immediate parent. Both lost all 24 games against full native Stockfish 19. The [combined record](levers/storm/cumulative.json) stands at **0 wins, 2 draws and 486 losses** across 244 paired openings. Five more zero-node decisions failed reliability. A [separate emergency response](levers/driver.json) supplied legal backups in two of the three original stalls. It has no match result. Next unused development offset 140. No promotion or deployment.

### [Native startup and short mate defense](dispatch/README.md)

Reusing the worker and cleared storage cut median startup by 27.8% in the planned comparison. One move still [failed the reliability check](dispatch/series.json). The trial scored 27½/48 against default and lost all 24 games against full native Stockfish 19. The [440 games across builds](dispatch/cumulative.json) include 0 wins, 2 draws and 438 losses. Two [early decisions](dispatch/costly.json) remained over a pawn behind at 2.4 million nodes. A [postgame change](dispatch/defending-results.json) found a longer mate defense and preserved the ordinary benchmark answers. No deployment. The [full emergency-move check](dispatch/grid.json) reused 3,950,382 positions. The distinct synthetic total remains 20,618,080. The next unused offset in [the current book](escapes/development.pgn) is 36.

### [Defending a threatened piece](escapes/README.md)

The combined trial scored 23/40 against default Crownforge and 22½/40 against the previous trial. It lost all 32 games to native Stockfish 19. Two moves with no search [failed the reliability check](escapes/reliability.json). Both [fallback choices](escapes/expired.json) were reproduced. A [follow-up trial](escapes/fallback-results.json) improved emergency decisions with zero time but did not resolve the missed searches. No deployment. The [416 games across builds](escapes/series.json) contain 0 wins, 2 draws and 414 losses. [3,950,382 new exercises](escapes/keys.json) bring the distinct synthetic total to 20,618,080. The continuation book is exhausted. The [new development book](escapes/development.pgn) started at offset 0 with 256 openings.

## December 31, 2026

### [Rook lifts and queen attacks](lifts/README.md)

The [combined change](lifts/comparison.json) recovered the queen sacrifice at both benchmark budgets but lost another tactic twice. It scored 26/48 against default and lost all 16 games to full native Stockfish 19. The [384 verified games](lifts/series.json) across builds include 0 wins, 2 draws and 382 losses. [80 additional compositions](lifts/certified.json) bring the total to 16,667,698 distinct synthetic exercises. The [first different move in each pair](lifts/gaps.json) gives a new set of early decisions to investigate. No deployment. The next unused offset then was 200.

### [Pawn cover for a king in the center](shelter/README.md)

The [shelter trial](shelter/matches.json) scored 26/48 against default and lost all 16 games to full native Stockfish 19. Across builds the [368 verified games](shelter/series.json) include 0 wins, 2 draws and 366 losses. A [quiet mate](shelter/mate.json) was gained but the change failed a new [queen sacrifice test](shelter/sacrifice.py). No deployment. The distinct synthetic total remains [16,667,618](races/WIDE.md). The next unused offset at that point was 168.

### [King approaches and late move reductions](approach/README.md)

The [latest 16 reference games](approach/approach-external.pgn) all ended in losses. [The cumulative record](approach/series.json) is 0 wins, 2 draws and 350 losses over 352 fully documented games against full native Stockfish 19. The trial scored 24½/48 against default, with just one pair changing the score. The guard found a defense to the short mating threat in round 79 but the position remained lost. No change to default or to the [16,667,618 distinct synthetic exercises](races/WIDE.md). At that checkpoint the next available offset was 136.

### [Two visits or three in search](repetitions/README.md)

The [threefold trial](repetitions/matches.json) drew round 74 as White and lost 15 games against full native Stockfish 19. The [series](repetitions/series.json) now covers 336 fully documented games across builds, two draws and no wins. The patch scored 22.5/48 against default. Keep the default unchanged. The next development offset at this point was 104.

An [audit](repetitions/summary.json) of 140 archived games identified 67 voluntary second visits in 38 games. [The screen](repetitions/analysis.json) confirms that the old search can score a forced mate as a draw on a second visit. The trial recognized the mate. It solved three fewer ordinary puzzles at 10,000 nodes and two more at 20,000. These are retests.

### [Rook and queen near the king](incursion/README.md)

The trial solved three more benchmarks at both budgets but scored 23/48 against default and lost all 16 games against full native Stockfish 19. The [complete series](incursion/summary.json) covers 320 games across builds, with one draw and no wins. [Round 45](incursion/STRATEGY.md) includes a replayable forced mate against every defense from move 58. At that stage the next continuation book offset was 72.

### [Middlegame search without a saved best move](scouts/README.md)

The trial used 0.77% fewer nodes across 128 depth-seven searches and scored 32.5/64 against default. It lost all 16 games to full native Stockfish 19. The [verified series](scouts/summary.json) has 304 games, one draw and no wins. [A review of 19.Bxh7](scouts/bishop.json) shows how the search can find the right continuation and still misjudge the attacking chances. At that checkpoint, offsets 40–255 were still available.

### [Selective pruning in pawn races](races/README.md)

The [endgame trial](races/README.md) lost 16 games to full native Stockfish 19 and scored 23.5/48 against the default. Only three of the 664 external decisions started in the target positions. [Two new samples](races/WIDE.md) add 1,024 and 2,747,944 distinct exercises, bringing the synthetic total to 16,667,618. The first 288 verified external games include one draw and no wins.

### [Continuation history](continuation/README.md)

The [three samples](continuation/FOLLOWUP-RESULTS.md) covered 256 games on 128 openings. Crownforge drew once and lost 63 times against full native Stockfish 19. Across the 272 games with full verification records there is one draw and no win. The [older PGNs](continuation/legacy.json) include a separate draw. The initial internal score of 30.5/48 fell to 50/96 in the follow-up. The combined trial scored 25.5/48 against continuation alone.

[Separated pawns](continuation/SEPARATED.md) add 2,143,712 distinct endgame exercises, bringing the total to 13,918,650. Both builds solved 994 of 1,178 sampled positions. A [new development book](continuation/development.pgn) contains 256 openings for further experiments. All new code is research only.

### [Repeated quiescence searches](quiescence/README.md)

The trial used 3.68% fewer nodes on 128 depth-six positions, with no elapsed-time improvement. It scored 23.5/48 against the default and lost 16/16 to full Stockfish 19. The cumulative archive now covers 208 losses. A deeper review flagged a persistent error in round 102. The new development book contains 128 unused openings.

### [Connected passed pawns](passers/README.md)

Two solvers independently found 2,298,284 new promotion exercises. A replay of 2,304 sampled keys confirmed every solution. The total reaches 11,774,938 distinct exercises. Tablebases find 391,264 positions where the key is the only win and 11,812 where the key gives away a win. The trial scored 21.5/40 against the default and lost 16/16 to full Stockfish 19. The cumulative reference archive now covers 192 losses.

### [Checking threats and interrupted search](threats/README.md)

An independent review of 3,549 decisions in 80 existing games finds three preventable short mates. The native defense trial lost 12 games to full Stockfish 19 and scored 15.5/32 against the default. A deeper review confirmed nine earlier errors. Three survived a sixteenfold increase in the search budget.

### [Quiet mates and central king safety](coordination/README.md)

This study verifies 116,977 additional synthetic mates in two and compares three experimental builds in 148 games. The corrected search finds every shortest mate in this family at 4,000 nodes. None of the 44 games against the full reference offered a winning opportunity within the scope of that search.

### [Central king exposure](center/README.md)

This isolated evaluation trial follows up on the strongest opportunity found in the earlier game reviews. It tests open central files and king safety at two puzzle budgets and in paired matches.

### [Checking knight forks and rook skewers](forks/README.md)

This study verifies 9,359,677 synthetic knight forks and rook skewers, tests move ordering and extra forcing moves in quiescence, and compares these builds on archived defensive mistakes and new paired openings.

### [Search memory and two neural perspectives](perspectives/README.md)

This study tests estimates learned within a search, move ordering across turns, and paired neural-network views on expanded self-play data.

### [Search cost, pressure and larger training sets](expansion/README.md)

This study isolates faster static exchange evaluation, adaptive late and null-move reductions, king safety, mobility and an expanded neural training corpus.

### [Residual learning and selective search](residual/README.md)

A separate, opt-in 32-unit network learns small corrections to the classical evaluation from archived engine games. The study also tests razoring and ProbCut. Its training and match commands run offline.

### [Search and evaluation trials](search/README.md)

The follow-up tests isolate move ordering, pruning, positional terms and neural scoring. These switches remain experimental. Each run records the exact binary used.

### Three-piece pawn endings

The control is the published Crownforge source at `bd98ed4`. The candidate keeps its search and starter weights and adds a table generated at build time from the rules of chess. It uses that table when a search starts with just two kings and one pawn. The website needs no external table files. All comparison engines and test data stay offline.

| Test | Candidate | Published build |
| --- | --- | --- |
| Best achievable outcome at depth 1, seed 317 | 200/200 | 165/200 |
| Best achievable outcome at depth 5, seed 8993 | 200/200 | 187/200 |
| Tactical first moves at 10,000 nodes | 272/300 | 272/300 |

The generated table matched the offline Syzygy reference in all 165,676 legal symmetry classes, including the distance to the next winning pawn move. There were 111,282 pawn wins and 54,394 draws. The two play samples test the moves chosen by the actual UCI engines. The 300 tactics had the same successes and misses in both builds.

An intermediate version also applied exact scores inside larger pawn races. It missed 52…Kd5 in `8/8/4kpp1/8/5PP1/6K1/8/8 b - - 2 52` at 10,000 nodes. Restricting the feature to searches starting in the solved ending recovered that move. The fair-play scanner again produces its published reference decisions with the same tests and thresholds.

[Full native Stockfish 19 match](focused.pgn) finished with **0 wins, 1 draw, 9 losses** for the candidate. We used five fresh openings with reversed colors at a requested 100 ms per move, one thread per side. Median elapsed times including process communication were 105 ms for Crownforge and 110 ms for the opponent on a shared machine. The draw was by threefold repetition with White in round 184. None of the ten games reached a three-piece pawn ending, so the draw provides no evidence for the new table. These short matches diagnose weaknesses. They cannot establish an Elo, an overall improvement or a release decision. Executable names in the PGNs include the first 12 characters of the binary SHA-256.

### Earlier combined experiment · rejected

Search candidate `be82683` was also based on `bd98ed4`. The following results describe that earlier combination of search, evaluation and pawn table changes.

| Test | Candidate result | Comparison |
| --- | --- | --- |
| King and pawn vs king | 165,676 legal symmetry classes verified | All win/draw outcomes and distances to a winning pawn push agreed with the independent reference |
| Depth-one play in pawn endings | 200/200 | Published build 165/200 |
| Tactical first moves at 10,000 nodes | 273/300 | Published build 272/300 |
| [Paired internal match](baseline.pgn) at 12,000 nodes per move | 23 wins, 17 draws, 24 losses | 32 openings, reversed colors |
| [Full native Stockfish 19](full19.pgn) at requested 100 ms per move | 0 wins, 0 draws, 10 losses | 5 openings, reversed colors, all checkmates |

The combined candidate scored 31.5 out of 64 against the published engine. With no demonstrated overall gain, the combined changes were removed from the current candidate. Each opening is one observation. The internal test holds node counts fixed and does not measure elapsed-time efficiency. The external match ran sequentially on a shared CPU with one thread per engine, no pondering, no strength limits and no opening book beyond the prescribed opening. Median elapsed time per move was 116 ms for Crownforge and 123 ms for the opponent including process communication. Small samples and scheduler variation make these diagnostic tests. All recorded games were replayed from the initial position through their terminal move.

### What the combined experiment tested

* The search remembers a root move across history-dependent draws, tracks useful replies by piece and destination and caches narrow-window quiescence bounds separately. It avoids pruning checks, promotions and advanced pawn moves in the new shallow capture filter.
* Evaluation scores attacks on loose pieces, coordinated pressure and king distances in passed-pawn races. The new table solves king-and-pawn endings from legal transitions at build time. No external table files ship with the engine.
* A move-ordering-only prototype scored 6 wins, 9 draws and 9 losses in a small internal screen. An intermediate search and evaluation prototype scored 31 wins, 18 draws and 15 losses over 32 different openings at 12,000 nodes. A regression test exposed excessive early pruning in sparse endings. The combined candidate limits that optimization and adds the pawn table.
* A pilot network trained on 16,000 quiet positions generated offline from 231 depth-five games. The trainer used 14,400 training and 1,599 validation positions after removing a duplicate. Validation loss was lowest at epoch 3 of 14. The experimental neural evaluator scored 1 win, 2 draws and 9 losses against the published engine at 6,000 nodes per move. It was rejected. This small, correlated sample is unsuitable for a release decision. Training files and the rejected model stay out of Git.

## Defensive positions for the next experiment

[Seven decisions from the earlier external match](defense.json) are debugging examples. Hold them out of future confirmatory matches. Each record identifies the PGN round, position and actual move. The retry is Crownforge at 120,000 nodes. The recommendation and reply are short lines from two separate full-opponent searches at 120,000 nodes, one unrestricted and one forced to play the game move. Scores are centipawns for the side to move before the decision. These are estimates, and the best move may change with deeper analysis.

In round 164 as White, the engine played 30.Rf2. After the trade the reference evaluated White at −393 cp, compared with −14 cp after 30.g5. Crownforge chose Rf2 at 12,000 and 240,000 nodes, g5 at 60,000 and b4 at one million. Investigate how the evaluation changes when a rook trade leads to a pawn race. Keep individual openings and moves out of the scoring rules. The exact table starts only when one pawn and two kings remain.

## Reproduction

Use Python 3.11 or newer with python-chess and a locked release build of the Rust UCI binary. Set `BASELINE` to a separately built executable from the baseline revision. Set `REFERENCE` to the offline native opponent and `TABLES` to a local directory of Syzygy three-piece tables. Run from the repository root. The runner refuses to overwrite a log.

```bash
cargo build --locked --release --manifest-path engine-core/Cargo.toml --bin uci
CANDIDATE="$PWD/engine-core/target/release/uci"
S=engine-core/scripts
D=engine-core/data
python3 "$S/test_gauntlet.py"
python3 "$S/tactics.py" "$BASELINE" "$CANDIDATE" --count 300 --nodes 10000
TABLE="$(find engine-core/target/release/build -name kpk.bin -print -quit)"
python3 "$S/check_kpk.py" "$TABLE" "$TABLES" --compare "$BASELINE" "$CANDIDATE" --depth 1 --seed 317
python3 "$S/check_kpk.py" "$TABLE" "$TABLES" --compare "$BASELINE" "$CANDIDATE" --depth 5 --seed 8993
python3 "$S/gauntlet.py" "$CANDIDATE" "$REFERENCE" --ms 100 --jobs 1 --offset 180 --pairs 5 --out "$D/focused.jsonl"
python3 "$S/archive_match.py" "$D/focused.jsonl" "$D/focused.pgn"
```

To repeat the earlier combined experiment with the same scripts, build the UCI executable from `be82683` in a separate checkout and set `COMBINED` to its path.

```bash
python3 "$S/gauntlet.py" "$COMBINED" "$BASELINE" --nodes 12000 --jobs 2 --offset 0 --pairs 32 --out "$D/candidate.jsonl"
python3 "$S/gauntlet.py" "$COMBINED" "$REFERENCE" --ms 100 --jobs 1 --offset 160 --pairs 5 --out "$D/full19.jsonl"
python3 "$S/archive_match.py" "$D/candidate.jsonl" "$D/candidate.pgn"
python3 "$S/archive_match.py" "$D/full19.jsonl" "$D/full19.pgn"
```

For each pawn test, legal moves must allow at least two different outcomes. Both engines get the same search depth plus their own quiescence search. Only moves retaining the best available outcome count. The independent reference is the regular Syzygy set in python-chess revision `19255be404dfd66c6d34e0b9a597104caba2991c`.

The full opponent was built from tag `sf_19` at `edb0d9db6731067ec50ce619ff372b463bc4dd5d` using the AVX2 target and its official `nn-1a298aa575a0.nnue` network. These components were installed only on the comparison host.

| Binary or input | SHA-256 |
| --- | --- |
| Published baseline | `c30f830d8bb11658e6d90ea9bed82879c56b835f45cad0a9e5bf7b8f4dc53122` |
| Three-piece candidate | `804137652fa6f8919412ba4fe52eaab4550cb43f3742e69756d386b03f4345ee` |
| Earlier combined candidate | `4f782dd9a9dd2ee63ad3ce77ac01f0189ba4b4931326bf0bffb1a26b7928ac72` |
| External opponent | `2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd` |
| Opening suite | `e70bfe9a9d8a2eae9c6069eec4d86dbd530e5907de778884a9d1c4f047db72c8` |
| Generated pawn table | `930b7bcf5f91ecb5be5de85cb5f36a6399b4b70706fed96f0d8ff2f5b46363db` |

## Promotion and comparison policy

Keep the published engine as the control. Separate the endgame, search and evaluation changes in further trials. Measure speed at equal time as well as strength at equal nodes. Use [the release procedure](../MILESTONE-9.md) for network candidates. Reserve fresh, balanced openings for a confirmatory match and a second independent replication. Freeze the engine revision and match settings before each test. Use the full current stable opponent, identical clocks, hardware and thread counts, with colors reversed for each opening. Require a positive paired statistical decision in both trials before making any superiority claim. Report inconclusive runs as such.
