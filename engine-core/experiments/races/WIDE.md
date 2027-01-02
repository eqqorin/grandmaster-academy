# Two advanced pawns at greater distances

**2,747,944 additional exact exercises bring the running total to 16,667,618 synthetic diagrams.** The new endgame search gained four correct choices in a 4,114-position sample at 4,000 nodes. On the selected shared failures at 32,000 nodes, it recovered six more winning moves but 17 fewer drawing moves. Keep the default unchanged.

## Counting and verification

[The previous audit](audit.json) counted 13,919,674 diagrams including a sample with two intervening files. [This enumeration](wide.py) holds the ranks and material constant and uses three to six intervening files. White has two pawns on ranks five or six, Black has a knight, bishop or rook. Both kings are safe. White to move, no special rights, at least three legal moves, no conditional labels and exactly one move that wins or exactly one move to draw when all others lose. Legality is checked on the diagram. Reachability from a game is not asserted. Reflections count as different arrangements. The exercises are related and cannot be treated as independent rating tests.

| Intervening files | Legal diagrams | Only win | Only draw | Successors rechecked |
| ---: | ---: | ---: | ---: | ---: |
| 3 | 7,965,676 | 1,042,558 | 140,504 | 8,210,696 |
| 4 | 5,976,842 | 724,890 | 101,090 | 5,717,108 |
| 5 | 3,991,740 | 434,126 | 72,278 | 3,477,444 |
| 6 | 2,020,886 | 190,736 | 41,762 | 1,592,088 |
| Total | 19,955,144 | 2,392,310 | 355,634 | 18,997,336 |

The [earlier solver and record layout](../continuation/SEPARATED.md) are reused in scratch directories. The parameter `gap` measures the difference in pawn files, one more than the intervening file count. The adapter checks source digests, adjusts each pawn placement independently in the generator, verifier and sampler, and preserves the WDL and move checks. For each of the 12 sorted binary streams, Fathom enumerated legal moves and Crownforge independently regenerated them and probed every successor. Both used the same Fathom decoder and verified Syzygy WDL tables. All 48 group counts and checksums are in [wide.json](wide.json). No discarded diagrams, moves searched, replayed answers or sampled retests enter the distinct count.

## Decisions without tablebases

For each gap, piece, rank pattern and target outcome, use the first 64 rows in SHA-256 order or all available rows if fewer. The prefix is `wide-{gap}-01`. This oversamples rare classes. Python-chess independently decoded all 27,943 legal successor outcomes across 4,114 sampled positions. Neither engine had access to the five-piece tables. Both builds used Rust 1.101.0 on the original host. Their executable hashes differ from the hosted match builds.

| Unique key at 4,000 nodes | Sample | Default | Trial | Both missed |
| --- | ---: | ---: | ---: | ---: |
| Win | 3,072 | 2,919 | 2,923 | 105 |
| Draw | 1,042 | 730 | 730 | 257 |
| Total | 4,114 | 3,649 | 3,653 | 362 |

The trial fixed 103 choices and lost 99. [At 32,000 nodes](recover.json) the [recheck](recover.py) reconstructed each shared failure, verified the key and all outcomes again, and tested both engines. This selected sample cannot be used to estimate overall accuracy.

| Key type | Shared failures | Default recovered | Trial recovered | Both still missed |
| --- | ---: | ---: | ---: | ---: |
| Winning king move | 46 | 21 | 22 | 21 |
| Winning pawn move | 59 | 32 | 37 | 18 |
| Drawing king move | 152 | 62 | 53 | 80 |
| Drawing pawn move | 105 | 42 | 34 | 59 |
| Total | 362 | 157 | 146 | 178 |

## Reproduction

Use a fresh directory and the pinned Fathom commit and Syzygy tables from the [original instructions](../continuation/SEPARATED.md). Use absolute paths for FATHOM and TABLES. The private [build](build.sh) generates the clean and trial UCI programs, runs release tests and retests ordinary positions. Binary or toolchain differences can change engine hashes and sample signatures. Raw streams and all executables stay outside the repository.

```bash
set -euo pipefail
E=engine-core/experiments/races
D=$(mktemp -d)
ln -s "$TABLES" "$D/syzygy"
bash "$E/build.sh" "$D"
for gap in 4 5 6 7; do
    python3 "$E/wide.py" generate "$gap" "$D" "$FATHOM" "$TABLES"
    python3 "$E/wide.py" assess "$gap" "$D" "$TABLES" "$D/clean-uci" "$D/trial-uci"
done
python3 "$E/collect.py" "$D" | cmp - "$E/wide.json"
python3 "$E/collect.py"
python3 "$E/recover.py" "$D" | cmp - "$E/recover.json"
```
