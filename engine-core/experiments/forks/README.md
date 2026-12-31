# Knight forks and rook skewers

This offline study starts from the default at `5c308ff`. Two switches default to off. The first, `fork-ordering`, gives quiet knight checks that also attack an enemy queen or rook higher priority than killer moves. Promotions, profitable or equal captures and transposition moves retain priority. The second, `fork-frontier`, adds at most one such extra checking move per quiescence line after the normal noisy moves. All check evasions still get searched. The search verifies legality after every move, awards no material by assumption, and restores the extension budget even on interruption.

## Development plan

Finish all pairs without stopping after a favorable result. Use [128 development openings](development.pgn) generated from engine play with seed 927416, excluding the original and previous development positions at plies eight and sixteen. Run both optional builds against the same default at 8,000 nodes per move on offsets 0–15. Test the combined build against full native Stockfish 19, one thread each, 150 ms per move, offsets 16–21, and against the default at 45 ms per move on offsets 22–29. Use both colors and one timed game at a time on CPU 6. No time or score adjudication. These development matches on shared hardware cannot establish an Elo or superiority. Keep the earlier pawn-root experiment separate. Its six pairs use offsets 90–95 of the [previous book](../expansion/development.pgn) at 250 ms per move.

Compare the same 2,048 fork exercises at 500 and 4,000 nodes and the 1,279 ordinary tactical positions at 10,000 nodes. A match to the exercise key records the requested tactic. Other moves can also win. The five-piece positions allow selection of a promotion or a faster mate. Treat the exercise set as a test of one motif. Keep it out of the training partitions and any strength match.

## Exhaustive exercise check

White has king, knight and pawn. Black has king and one queen or rook. White must give a knight check and then safely take the heavy piece with that knight after every legal reply. The position starts with neither king in check and the target unattacked. Exclude immediate mate, a possible immediate recapture, and ambiguous answers. Keep Black's king on files a–d to avoid counting file reflections twice. This is a constructed family of legal board positions. There is no claim that every composition occurred in a game, that the fork is the only winning move or that the exercises are statistically independent.

The [generator](../../scripts/tactical_sweep.rs) finds a knight landing square by intersecting three attack masks. It excludes pins along a slider ray and checks all legal king escapes after the jump. The checked king has to move because a knight check cannot be blocked and the attacked slider cannot capture a knight one knight jump away. The file stores Black's king, the target, the attacking piece, White's king, the pawn, and the solution. The last byte packs the solution square in bits zero through five and a material code in bits six and seven. Codes zero and one denote knight versus rook and knight versus queen. Code two is rook versus queen. Each record occupies six bytes.

The separate [verifier](../../examples/verify_tactics.rs) checks strict ordering and uniqueness of position keys. It reconstructs each position, generates all legal moves with Crownforge, searches knight checks, tests every reply, requires the intended capture and rules out an immediate recapture. Only then does it compare the unique answer with the saved key. The [counts](sweep.json) are independently reproduced by the generator and verifier. The binary exercise stream stays outside Git.

| Target | Candidate positions examined | Distinct verified exercises | Replies to the solution |
| --- | ---: | ---: | ---: |
| Rook | 6,472,372 | 4,247,278 | 23,701,252 |
| Queen | 5,782,024 | 3,741,310 | 20,944,808 |
| Total | 12,254,396 | 7,988,588 | 44,646,060 |

## Normal playing search

The complete exercise check is a specialized solver. A separate [sample](../../scripts/check_tactics.py) uses python-chess to verify each exercise again and asks ordinary UCI search to select a move. A fixed seed selects 2,048 different combinations of knight, target square, target type and defending king. Each combination contributes one exercise. There are 1,105 rook targets and 943 queen targets. Repeating an exercise with different search budgets or builds does not increase the count of unique positions.

| Build | Key at 500 nodes | Key at 4,000 nodes |
| --- | ---: | ---: |
| [Default](default-sample.json) | 1,941 | 1,994 |
| [Ordering only](ordering-sample.json) | 1,940 | 1,996 |
| [Ordering and quiescence](frontier-sample.json) | 1,939 | 1,996 |

The two extra matches at 4,000 nodes were both against rook targets in aggregate. Neither trial improved queen-target totals at that budget. The recorded mismatches include advancing a pawn to promote immediately. A missed key is not automatically a chess mistake.

## Defense follow-up

The [25 positions from earlier losses](defenses.json) used 120,000 candidate nodes. All estimates use one forced 400,000-node review per distinct choice. [The scoring script](defenses.py) reuses the exact control outputs and earlier forced reviews with matching binary hashes. Only two newly observed moves required additional reference analysis. Build order is default, ordering only, combined. Their respective totals are 2,846, 2,583 and 2,967 cp below the best reviewed proposals. The count of shortfalls of 100 cp or greater was 10, 8 and 10.

Move ordering alone found d4 in round 74 and Ne2 in round 81, while changing a good Nc3 to Nd6+ in round 90. The combined trial returned to the default move on each of those cases and lost ground on three others. These are development cases from selected losses. After seeing this difference, reserve offsets 30–35 for a separate full-reference trial of ordering alone. Play all 12 games at 150 ms per move under the same settings after the planned timed matches. This additional trial is exploratory.

## Second motif and limits of the results

The second family gives White a rook in place of the knight. The opposing king is between the checking rook and an enemy queen. Require a clear skewer, with the checking square at least two king steps and the queen at least three king steps from the defending king. The rook starts off this line. The file-reflection rule still applies. The [generator](../../scripts/tactical_sweep.rs) examines 1,382,572 candidate positions and accepts 1,371,089. The independent legal solver confirms every one, covering 6,461,279 replies. The [ordinary search sample](skewer-sample.json) chose the skewer 1,019 times at 500 nodes and 1,014 times at 4,000 nodes out of 1,024 distinct combinations of rook, queen and defending king. Neither fork switch can affect these five-piece positions before a promotion and no switch is used for this baseline.

Together the two material families contain **9,359,677 distinct exercises**, with **51,107,339 legal replies** to the unique solutions. This is a specialized three-ply calculation with a prescribed goal. The open-ended UCI tests cover only the samples. Similar exercises can share most pieces and the same tactical idea. They are not millions of unrelated games or training examples.

## Other tactical tests

The [full puzzle comparison](puzzles.json) used 1,279 first moves at 10,000 nodes. Default, ordering only and combined scored 1,149, 1,148 and 1,146. Every returned continuation replayed legally. The ordering trial changed only one first move, missing f6+ on 0BNSS. The combined trial also missed Qxg6+ on 06O8q and Nf6+ on 01gep. Neither variant gained any new answers in this suite.

The [pawn-root losses](pawnroot-cases.json) and [combined search losses](frontier-cases.json) yielded 15 further positions under the earlier decision criteria. The [retries](retries.json) used the first qualifying defensive mistake per game at most. Each proposal and the reference move received a 240,000-node forced search. These cases were selected after losses, so counts are diagnostic only. Compare with the best observed forced score for each position.

| Build | Misses of 100 cp or more at 120,000 nodes | At 480,000 nodes |
| --- | ---: | ---: |
| Default | 5 | 2 |
| Ordering only | 9 | 4 |
| Ordering and quiescence | 7 | 3 |

For example, in round 94 White took the pawn on a4. All builds found Kc1 at the larger budget, within 11 cp of the best reviewed option. In round 93 the default avoided a large loss at 480,000 nodes by switching from Qd6 to Qd8. Both variants continued with Qc5. The results on these new cases weaken the argument for enabling the ordering adjustment from the earlier 25 decisions.

## Longer reference control

Following the regressions above, use the unmodified default on four more pairs at a requested 350 ms per move. Reserve offsets 36–39 in the new development book before the first game. Use CPU 6 with the same full-strength reference options and no other timed trial in progress. Complete all eight games regardless of interim scores. These fresh openings also differ from the shorter matches, so this is a diagnostic under a longer clock and cannot isolate a time effect. This additional test does not supersede any of the previous results.

## Match results

Scores are from the first engine's perspective. The [six primary game logs](matches.json) cover 116 games and 15,156 plies. The earlier [network study](../perspectives/README.md) is separate. Every pair includes both colors. None of the reference games below ended by resignation, timeout or evaluation adjudication.

| Game record | Budget per move | Wins | Draws | Losses |
| --- | ---: | ---: | ---: | ---: |
| [Classical pawn roots vs Stockfish](pawnroot-external.pgn) | 250 ms | 0 | 0 | 12 |
| [Ordering vs default](ordering-quick.pgn) | 8,000 nodes | 15 | 6 | 11 |
| [Combined vs default](frontier-quick.pgn) | 8,000 nodes | 10 | 9 | 13 |
| [Combined vs default](frontier-time.pgn) | 45 ms | 5 | 4 | 7 |
| [Combined vs Stockfish](frontier-external.pgn) | 150 ms | 0 | 0 | 12 |
| [Ordering vs Stockfish](ordering-external.pgn) | 150 ms | 0 | 0 | 12 |
| [Default vs Stockfish](quick-long.pgn) | 350 ms | 0 | 0 | 8 |

The ordering trial's internal lead arose from three opening pairs ahead, one behind and twelve tied. The [selected mistakes from its follow-up](ordering-cases.json) are recorded separately from the 15 earlier examples. The lead does not justify promotion. Neither switch is enabled by default.

The [independent verifier](../../scripts/verify_reference.py) opens the specified native reference to check its configuration and executable hash, compares PGNs and opening files to their recorded digests, and independently replays both colors of every opening. It checks results, terminations, time-control metadata and counts. A candidate win must end with a legal checkmate. Verified wins include the final position, round, color and last move. A matching set of records alone cannot prove what hardware was used. Relevant host and timing information is in the trial descriptions and match summaries. The [combined replay before the longer control](verified-reference.json) found 72 losses across the two studies.

The [longer match](longer.json) added 766 plies in eight games. All ended in checkmate. Median measured times including communication were 342.47 ms for the default and 361.78 ms for Stockfish on this shared host. The [combined replay with this match](through-control.json) verified **0 wins, 0 draws and 80 losses** against full native Stockfish 19 across the two studies, with one thread each and the reference set to skill 20 with strength limiting off. The other 240 games compared different Crownforge builds. The result rules out any claim of parity from this evidence.

## Where the strongest opportunity was missed

The [postgame screen](../../scripts/opportunities.py) covers the initial 72 reference games, before the additional time control. Start after the first decision by each side following the 16-ply opening. Use the recorded reference binary and configuration and give every search a fresh position without the earlier repetition history. Screen all 3,214 Crownforge turns from there at 12,000 nodes. Review the two highest estimates per game at 240,000 nodes, breaking ties by earliest ply. Of the [144 reviewed positions](opportunities.json), 52 had positive estimates. Only two estimates were at least +100 cp, both in the same game. Crownforge played the recommended move in 51 of the 144. These are selected positions from losses, with a strong selection bias toward favorable estimates.

The [second pass](recheck.json) takes the six highest-rated distinct positions where the 240,000-node suggestion differed from the game. At each position Stockfish gets one million nodes to find a move. Then each distinct proposal, including the actual move, gets a separate one-million-node search. The evaluations are estimates from the side to move. Finite searches can change their rankings and even rate a forced line higher than an unrestricted search.

In [round 85 as Black](../perspectives/mono-external.pgn), the best estimate came after 18.Ne5. The unrestricted review gave Black +212 cp with **18…h6**. The separate searches gave +226 cp for 18…h6 and +86 cp for the played 18…exf3. Black still appeared to have chances after the capture. This does not establish a forced win.

The [Crownforge retries](retry-opportunity.json) cover the default, both neural perspectives, both fork variants and the search correction trial. All six chose 18…exf3 at each of 60,000, 240,000 and 960,000 nodes. At 3,840,000 nodes the default and ordering chose 18…exf3, the single-view and correction builds castled and the dual-view and combined builds chose 18…Be6. No build selected 18…h6 at any of the four budgets. Replaying a decision does not add another game to the match record.

The [next twelve plies](trace.json) show why the earlier evaluation alone is misleading. After 19.Nc4 the review for Black preferred **19…Bc5** (+135 cp) over the played **19…fxg2** (−77 cp with the move forced). The loss became much more serious at move 22. The reference preferred castling (−49 cp). Crownforge played **22…Rg8** (−484 cp with the move forced), losing the right to castle kingside, and White replied 23.Bd6. These are independent position estimates at one million nodes. The actual result remains checkmate for White. A trial focused on king exposure should be judged on fresh games, with this game used only for diagnosis.

## Reproduction

Follow the [environment and control build instructions](../perspectives/REPRODUCE.md). Set `CONTROL` to the same native default and `PAWNROOT` to the previous study's dual model built with `classical-pawn-roots`. Set `REFERENCE` to the full native Stockfish 19 binary and `CORE` to an available CPU. Run `bash engine-core/experiments/forks/reproduce.sh` from the repository root. The [script](reproduce.sh) keeps all raw exercise streams, rebuilt weights and fresh game logs in temporary storage. Use the recorded reference and control binaries for the hash-checked comparisons. Timing can vary on a shared host. For the six-build retry, also set `MONO`, `DUAL` and `CORRECT` to their archived single-view, dual-view and correction binaries. The historical reviews use archived moves so that new clock games cannot change the diagnostic positions.

The standard release check passed, including 61 Rust tests and 20 Node tests. The combined build passed 63 Rust tests and the all-features build passed 76. Default and combined browser modules each matched their respective native builds on 1,279 search results with full move sequences. Both passed perft depth four. The verifier has three tests covering the winning branch and rejection of incomplete matches, altered results, changed identity and incorrect settings.

Three additional [tactical data tests](../../scripts/test_tactics.py) cover all three material codes, rejection of bad records, and sampling distinct tactical configurations.
