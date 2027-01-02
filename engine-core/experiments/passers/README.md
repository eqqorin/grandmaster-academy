# Connected passed pawns

## What was verified

The [Rust enumerator](queen.rs) and a [separate JavaScript solver](compose.mjs) each found **2,298,284 distinct promotion exercises**. They agree on all nine groups for legal positions, qualifying keys and defensive replies. After recovery of the original streams, a byte-for-byte comparison matched all 18,386,272 bytes. The [native totals](native.json) came from the completed process. [The independent report](audit.json) includes the JavaScript record checksums and the sample replay.

| Black unit | Legal diagrams screened | Unique exercises | Legal replies to the key |
| --- | ---: | ---: | ---: |
| Knight | 3,734,298 | 1,370,944 | 14,626,588 |
| Bishop | 3,544,848 | 921,312 | 12,586,938 |
| Rook | 3,248,016 | 6,028 | 43,018 |
| Total | 10,527,162 | 2,298,284 | 27,256,544 |

The [previous total](../coordination/README.md) was 9,476,654. Distinct material separates these diagrams from all the earlier families. The new total is **11,774,938**. This counts diagrams, including mirrored placements. It excludes discarded positions, alternate solutions, legal replies, nodes and repeat searches. These are related compositions. No historical reachability claim is made. The specialized solver checks every position against the defined goal. Ordinary move selection by the engine is a separate test.

## Exercise definition

White moves first with king and two pawns on adjacent files. The left and right pawn ranks are (5,6), (6,5) or (6,6). Black has a king and one other piece. No castling, en passant or initial checks. Each king, pawn pair and black unit occupies a different square. Enumerating file, layout, piece type and three square indices in canonical order visits each diagram once.

Require exactly one first move after which every legal reply allows an immediate queen promotion. The new queen must be safe from a legal capture on the next move and the promotion may not stalemate. A key without a legal reply fails. A successful capturing key disqualifies the diagram, even if a forward push succeeds too. The only possible first moves are pawn moves to rank seven because there is no pawn higher than rank six. On 810,934 accepted diagrams both pawns start on rank six. On the others only the leading pawn could possibly reach rank seven in time. This is a narrow task. An alternative can win a game without meeting the exercise goal.

Each eight-byte record gives piece type (1 knight, 2 bishop, 3 rook), layout (0, 1 or 2 in the order above), left file, white king square, black king square, black unit square, source of the key and reply count. Files start at zero and a1 is square zero. The key advances eight squares. The independent solver uses square geometry and obstruction tables. Its group checksums use FNV-1a for reproducibility. The native solver generates legal moves with the Rust engine.

The [sample verifier](verify.mjs) uses a deterministic reservoir of 256 keys from each group and the pinned chess library. It tested all 15,721 legal first moves in those 2,304 positions and verified 24,373 legal defenses to the keys. Exactly 2,232 had multiple defenses. Sampling weights each group equally and overrepresents the rare rook cases. The SHA-256 of the 18,432 sampled bytes in group order is `e52f88b0f35f9dd743b2af4d93c0c0a4ff59b4b9000f14b3b591f0169bc597a5`.

## Evaluation experiment

The [plan](PLAN.md) was recorded before any matches. Its SHA-256 is `f55b445dcc4441ecb848f7dd634bc2d2ed373937355b66275680d3458a67c179`. The [search-only change](passers.patch) uses cached passed-pawn masks and [checks the current board](passers.rs) for pairs up to two ranks apart. It tapers by phase, rewards rook support and distance from the defending king, discounts blocked paths and limits each side to the highest pair score, capped at 110 cp. All code is isolated from the website and default search. The initial native candidate compiled as `5869d18cd8f2dae6dc408d7ad17abbdf5249bf49e6ab977fc13b431faeb9b6f5`. The original Rust sources were recovered and the match binaries verified.

The previous [round 52](../threats/protected-external.pgn) motivated this term. A separate [square-array calculation](select.mjs) adds 31 cp to Black after 26…b5. It drops to zero once White takes the b-pawn. It is also zero immediately after 25…a4 while the pawns are three ranks apart. The feature alone does not account for the much larger discrepancy seen at depth. A static adjustment cannot predict the effect on a searched move.

[Archived test positions](selection.json) come from the first eligible turn in each of eight source files' games after the 16-ply opening. Selection skips repeated games and placements, checks, forced moves, pure pawn endings and positions where the adjustment is zero. A total of 232 distinct games yielded 121 cases, 56 with a positive and 65 with a negative White adjustment. File reflection and reversing colors with rank reflection passed on all 121 in JavaScript. The 12 round 52 snapshots are separate. These cases do not count as new puzzles.

## Search results

The restored build passed all 64 Rust tests. These include agreement with the [independent calculation](mailbox.rs) at 133 positions, side and color tests and changing blockades. Native and browser searches agreed on all 1,279 ordinary positions at 10,000 nodes and opening perft reached 197,281 at depth four.

| First move task | Positions | Nodes | Default | Trial | Gained | Lost |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [Ordinary puzzles](regular.json) | 1,279 | 10,000 | 1,149 | 1,151 | 7 | 5 |
| [Same suite, deeper](regular-deeper.json) | 1,279 | 20,000 | 1,163 | 1,166 | 9 | 6 |
| [Immediate promotion plan](promotions.json) | 2,304 | 500 | 2,163 | 2,167 | 7 | 3 |
| Same sample | 2,304 | 4,000 | 2,139 | 2,133 | 3 | 9 |
| [Only winning move](only.json) | 1,024 | 500 | 1,023 | 1,024 | 1 | 0 |
| Same sample | 1,024 | 4,000 | 1,024 | 1,024 | 0 | 0 |
| [Keep a win when the promotion key draws](exceptions.json) | 1,024 | 4,000 | 946 | 977 | 39 | 8 |

The first ordinary test and the two promotion tests were planned. The other tests are exploratory. The [five ordinary changes](recurrent.json) repeated at both budgets include three gains and **two serious regressions**. With each move separately forced at 440,000 requested reference nodes, puzzle `01wyO` changed from b4 (+635 cp) to a4 (−632), and `0AaTE` from Rb8 (+851) to Qxe6+ (−455). Scores depend on search depth. The gains on `02uIX`, `02vhe` and `0EnFX` were 774, 646 and 467 cp respectively.

Of the [121 archived positions](decisions.json), the move changed in 33. With 40,000 nodes per build and 110,000 requested reference nodes per forced choice, 13 improved, 17 deteriorated and three received equal scores. The [descriptive sum](summary.json) of all differences was −585 cp, or −142 cp when each change was capped at ±100. The sample favors positions with the feature, so these figures cannot estimate game strength.

In [round 52](round52.json) at 320,000 nodes both builds made the same choices at all 13 snapshots. Both played 21.b5 and expected …Bd5, missing …Bxa3. After 26…b5 White's score changed from −15 to −22 cp against the reference's −349. Before White's 28th move it changed from −2 to +37 against −307. This term failed to fix the motivating error.

## When promotion costs a win

After the matches, [Fathom](outcome.c) probed the root and **16,507,856 legal first moves** across all 2,298,284 exercises. Each result is from White's perspective. No conditional win or loss occurred. The tablebases were used for offline diagnosis only. They supplied no moves, labels or training input to either player.

| [Outcome](tablecheck.json) | Diagrams |
| --- | ---: |
| Key is the sole winning move | 391,264 |
| Key wins and at least one other move also wins | 1,889,674 |
| Key draws but another move wins | 11,812 |
| Position and key both draw | 5,534 |

A separate [python-chess check](tablecheck.py) matched the legal move count, root outcome, key outcome, number of winners and absence of conditional results on all 3,328 original and sole-win sample positions covering 22,532 legal moves. In the original sample, among changes in whether the key was chosen, one draw became a win at each budget. The other nine changes at 500 and eleven at 4,000 preserved the outcome. The archived search report only retained changes in key agreement. These are partial comparisons.

For example, with `8/3K4/6P1/5P2/5n2/3k4/8/8 w - - 0 1`, the default chose 1.g7, which meets the exercise goal and draws. The trial played 1.Kd6, which wins with best play. The [exception test](exceptions.py) independently checked a further 1,024 diagrams with python-chess. Its 31 additional winning choices come from a deliberately selected family, including 1,004 knight cases, 16 bishop cases and four rook cases. It compares first moves only.

Both extra samples exclude the original sample and its reflections. Keep the lexicographically first record in each mirror pair. Take the lowest SHA-256 values of the prefix followed by the eight bytes of each eligible record. The sole-win prefix is `passer-only-win-1` with quotas 384 knight, 384 bishop and 256 rook. The exception prefix is `passer-draw-1` without defender quotas. Codes in the files run from 0 for loss to 4 for win with 2 for draw. Neither sample adds new exercises to the total.

## Paired games

Every opening was played with both colors. [Game records](matches.json) include binary and PGN hashes, outcomes, timing and pair histograms. All games reached a board result without time forfeits, resignations or adjudication. All searched turns reported positive nodes and depth.

| Opponent | Book offsets | Per move | Wins | Draws | Losses |
| --- | --- | --- | ---: | ---: | ---: |
| [Full native Stockfish 19](passers-external.pgn) | 68–75 | 150 ms | 0 | 0 | 16 |
| [Default Crownforge](passers-default.pgn) | 76–95 | 12,000 nodes | 17 | 9 | 14 |

The [internal trial](passers-default.jsonl) scored 21.5/40 with four pairs ahead, fifteen tied and one behind. It ran two games at a time on CPUs 0 and 1. The [external trial](passers-external.jsonl) ran one game at a time on CPU 6 of a shared AMD EPYC 9V74, one thread per player. Other work ran concurrently. Stockfish ran at skill 20 with strength limiting and pondering off. Median response times including communication were 146.49 and 153.81 ms respectively. Six Crownforge and eight reference responses reached 300 ms or longer. All 16 games ended in checkmate. The [reference check](verified.json) uses the same native release and full network as [the prior study](../threats/README.md).

The pair pattern was present on [38 of 683](frequency.json) post-opening Crownforge turns in five of these games and [734 of 7,833](previous-frequency.json) turns in 66 of the previous 176. These are root positions. Search can also encounter the pattern below the root. The [cumulative audit](through-passers.json) replays 192 verified losses across multiple builds and budgets, including these 16. It excludes older and interrupted runs without matching records. There is no verified win or evidence of superiority. Keep the patch experimental and the published engine unchanged.

## Reproduction

From the repository root run `bash engine-core/experiments/passers/reproduce.sh audit` to repeat the JavaScript enumeration, sample and position selection. Use `build` to rebuild from 767feda, generate the shards, compare them byte for byte, run the tests and generate regular.json. This requires a full Git checkout, GNU patch and tar, cached Rust dependencies, Rust 1.101.0 with wasm32-unknown-unknown, wasm-bindgen 0.2.100, Node and Python with chess 1.11.2. Native digests can vary with toolchain, CPU and paths. Set D to the printed build directory and REFERENCE to the original native comparison executable.

```bash
set -eu
E=engine-core/experiments/passers
python3 "$E/../center/retest.py" "$D/clean-uci" "$D/trial-uci" --nodes 20000 > "$D/regular-deeper.json"
python3 "$E/score.py" "$D" > "$D/promotions.json"
python3 "$E/score.py" "$D" --reference "$REFERENCE" > "$D/decisions.json"
python3 "$E/diagnostic.py" "$D/clean-uci" "$D/trial-uci" "$REFERENCE" > "$D/round52.json"
python3 "$E/recurrent.py" "$D" "$REFERENCE" > "$D/recurrent.json"
python3 "$E/summarize.py" "$D" > "$D/summary.json"
```

The reports list the default first and the candidate second, except in game records where the candidate is player one. Sample bins are neither, default only, trial only and both. To replicate the optional tablebase section, use [Fathom at c9c6fef](https://github.com/jdart1/Fathom/tree/c9c6fef0dddc05d2e242c183acf5833149ab676d) in a separate checkout and put the [12 listed tables](syzygy.sha256) from the [public WDL collection](https://tablebase.lichess.ovh/tables/standard/3-4-5-wdl/) in `$D/syzygy`. Run `bash "$E/tables.sh" "$D" "$FATHOM"`, then `python3 "$E/exceptions.py" "$D"`. No table or external engine is included here.

[play.sh](play.sh) records the original invocations. To check the archive without scheduling new games use a fresh output directory and run the following commands.

```bash
T=$(mktemp -d)
python3 "$E/records.py" "$E" "$T" --reference "$REFERENCE"
cmp "$T/verified.json" "$E/verified.json"
cmp "$T/matches.json" "$E/matches.json"
python3 "$E/frequency.py" previous > "$T/previous-frequency.json"
python3 "$E/frequency.py" "$E" > "$T/frequency.json"
F=engine-core/experiments
python3 engine-core/scripts/verify_reference.py --teacher "$REFERENCE" \
    --book engine-core/book/balanced8.pgn --book "$F/expansion/development.pgn" \
    --book "$F/forks/development.pgn" --book "$F/threats/development.pgn" \
    "$F"/{expansion,perspectives,forks}/matches.json "$F/forks/longer.json" \
    "$F"/{center,coordination,threats,passers}/matches.json > "$T/through-passers.json"
cmp "$T/through-passers.json" "$E/through-passers.json"
```
