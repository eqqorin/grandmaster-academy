# Defending an overloaded piece and challenging a pawn chain

[Decision recorded before testing](https://github.com/eqqorin/grandmaster-academy/blob/5320d1e0984254a8f89ddb4cf460a775a64c04b1/engine-core/experiments/levers/PLAN.md) · [Frozen builds and match](https://github.com/eqqorin/grandmaster-academy/blob/86a70b673bec82704324be27ff0664bd26e32b02/engine-core/experiments/levers/MATCH.md) · [Inputs](preflight.json)

## The search problem

At move 18 in two earlier games, Crownforge missed ...b5 and Bf1 even at 2.4 million nodes. In the second position a pawn guards the bishop on d3, but a knight and a rook attack that bishop. The existing rescue rule sees one defender and no cheaper attacker. It gives the safe retreat no special priority.

I ran [fresh searches from each child](parent.json) with the original histories. Each branch received 2.4 million nodes of its own. Even with the entire budget, the parent preferred ...Nf6 (−54) to ...b5 (−77), and Nf5 (−28) to Bf1 (−78), in centipawns from the original mover's perspective. The comparisons after a forced move add a ply and change the search tree. They suggest that early pruning alone cannot explain these decisions.

The [trace](path.json) follows 34 positions on five archived variations at 150,000 nodes per engine, with each row showing move, Crownforge score, reference score, Crownforge reply and reference reply. After ...Nf6 the two searches gave −5 and −240 for Black respectively. White's f5 threatens to open the shelter in front of the black king. The engines still differed after 22.h5, at −42 and −245. Scores from different engines have different scales.

## Ordering trials

All three [scratch builds](construct.py) start from the [previous experimental defense](../dispatch/README.md). The rescue rule counts squares attacked at least twice by each color. A knight, bishop, rook or queen with multiple attackers and at most one defender can now trigger the existing escape test. It checks the destination again for sliding attacks after vacating the source. Break recognizes a quiet pawn advance attacking a pawn that supports another enemy pawn. Each signal affects ordering, late move reduction and quiet pruning, with no change to legality. The counts include geometric attacks by pinned units.

The [two mirrored controls failed first](failures.json). One extra negative test initially put a pawn on e2 in the bishop's path to f1. The corrected test checks the legal retreat to b5 with the same defenders. Release hashes matched before and after this correction. Clippy with warnings denied and [all Rust tests](checks.json) passed, including start perft through depth 5, Kiwipete through depth 4 and the earlier short mate defense.

| Build | Rust tests | 10k solved | Gains / losses | 20k solved | Gains / losses |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Parent](../dispatch/defending-bench.json) | 72 | 1,154 | — | 1,167 | — |
| [Rescue](bench-rescue.json) | 74 | 1,153 | 1 / 2 | 1,167 | 1 / 1 |
| [Break](bench-break.json) | 74 | 1,152 | 1 / 3 | 1,166 | 1 / 2 |
| [Both](bench-both.json) | 76 | 1,151 | 2 / 5 | 1,167 | 3 / 3 |

The [screen](screen.json) selects Rescue as the highest scoring new trial under the preregistered limits. Every trial fell below the parent on the combined ordinary count. All four solved 12/80 and 80/80 rook problems at 500 and 4,000 nodes. [Rescue matched WebAssembly](parity.txt) on all 1,279 ordinary positions at 10k. These are first-move comparisons on repeated exercises.

On the [seven earlier misses](evaluation.json), the sum of gaps to the reference choice for Rescue rose from 791 to 942 cp at 150k and from 307 to 410 cp at 600k. It fell from 262 to 244 cp at 2.4M. The low-budget reversal matters. At 150k every trial switched from Qd8 to Qg3 in game 14, a 486 cp drop on the reference's forced search. At 2.4M all found Qe7. Rescue found Nf3 in game 4 and improved ...Nf6 to ...Bg7 in game 19, but still missed both ...b5 and Bf1. These deliberately selected cases have no role in ranking.

## New connected-pawn exercises

[Enumeration](connected.py) screened 27,568,448 legal diagrams. Black moves with a king and an unattacked knight, bishop or rook against a king and two white pawns on neighboring files. Their ranks differ by at most one and at least one pawn is on ranks two through four. No initial check, castling or en passant. Require at least three legal choices, a single winning move or a single drawing move when all alternatives lose, and no conditional table outcomes.

| Black piece | New diagrams with a unique solution | Legal moves rechecked |
| --- | ---: | ---: |
| Knight | 307,244 | 2,987,760 |
| Bishop | 194,036 | 2,376,296 |
| Rook | 216,088 | 3,659,056 |
| **Total** | **717,368** | **9,023,112** |

The [complete comparison](masks.json) checks origins, destinations and outcomes using Fathom root results and Crownforge move generation with individual child probes of the same tables. The [stream manifest](keys.json) records 208,802 unique wins and 508,566 unique draws. The Python Syzygy reader also verifies every choice on a deterministic sample of 1,788 positions, up to 128 per piece, result and move category. The playing engines receive no tablebase values.

The prior [20,618,080 exercises](../escapes/keys.json) plus this set give **21,335,448 distinct synthetic exercises**. The [earlier defender set](../escapes/README.md) required an attacked black unit. The other two-pawn groups use different pawn geometry, ranks or side to move. Every stream is strictly ordered by piece and square tuple and checked for duplicates. Reflections count separately. Legality here does not imply a proven game history. Search nodes, repeated tests, opening positions and sampled exercises add nothing to this count.

The [sample scores](quiz.json) compare the same 1,788 exercises repeatedly with no oracle. Rescue and its parent made the same choices and used the same nodes and depths on every sample. Neither side has a quiet escape from an overloaded piece at the root by construction. White has no non-pawn piece except the king, and Black's piece starts unattacked.

| Engine | 4,000 nodes | 20,000 nodes |
| --- | ---: | ---: |
| Default | 1,159 | 1,173 |
| Defensive parent | 1,143 | 1,185 |
| Rescue | 1,143 | 1,185 |

## Frozen games

[All 52 pairs](matches.json) used fresh positions from the balanced book. Both engines used one thread, one game at a time on CPU 6, and 150 ms requested per move for the external test. The opponent was native Stockfish 19, Skill Level 20, UCI_LimitStrength false, full network and no pondering. Internal tests used 12k nodes per move. Both colors were played to completion. The [independent replay](replay.json) confirmed all 14,485 plies including book moves. Wins, draws and losses below are from Rescue's side.

| Opponent | W | D | L | Score | Pairs won / tied / lost |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Stockfish 19](levers-external.pgn) | 0 | 0 | 24 | 0/24 | 0 / 0 / 12 |
| [Default](levers-default.pgn) | 18 | 12 | 10 | 24/40 | 10 / 3 / 7 |
| [Defensive parent](levers-parent.pgn) | 14 | 9 | 17 | 18½/40 | 3 / 12 / 5 |

The [two-sided sign comparisons](paired.json) exclude tied pairs. The exploratory p-values were 0.629 against default and 0.727 against the parent. Only the latter isolates Rescue. Neither demonstrates a strength improvement. All 24 external games ended in checkmate. The [combined ledger](cumulative.json) includes 232 pairs across builds and clocks, **0 wins, 2 draws and 462 losses**. No pooling for Elo. The next unused development offset is 88. No standalone authorized Torch executable was available. The published site and default build are unchanged.

### Search reliability failed

The [move log](levers-external.jsonl) shows three zero-node moves out of 1,063 Crownforge turns. Every one took at least twice the requested time. This also occurred on 16 other Crownforge moves and 27 reference moves that did return a search. Median times were 145.66 and 153.17 ms. The logs alone cannot distinguish process scheduling from an internal stall. All nine pairs without a missed search also ended in two losses.

[Replaying the expired entry point](stalls.json) reproduced all three moves. I then repeated each search with its history at 12k, 150k and 600k nodes. The last column compares separate 240k node Stockfish searches forced to consider each move. No moves or results in the game records were changed.

| Round | Black's move | Elapsed | 600k alternative | Reference cp for Black, played / alternative |
| --- | --- | ---: | --- | ---: |
| 37 | 56...Bc1 | 606 ms | Bd4 | −722 / −705 |
| 38 | 26...Bxe1 | 514 ms | Be5 | −956 / −550 |
| 44 | 12...a5 | 328 ms | Qd7 | −191 / −36 |

### Could a previous line help?

The ledger contains move, depth and node count. It does not contain the engine's original principal variation. [Reconstruction](forecast.json) at the recorded node limits reproduced the previous move and depth on 1,036 turns. Three other prior turns had no search. On 498 turns the actual opponent reply matched and a legal third ply was available. Of those, 496 had a new search and 361 chose that same continuation.

Two of three [stalls had possible backups](backup.json). The reconstructed lines offered 26...Qa3 and 12...Qc8. In separate forced reference searches they scored 330 cp and 134 cp above the actual emergency moves. The round 37 reply differed from prediction. This uses retrospective reconstructions only. No backup was applied to these games. A future trial should validate the exact game history and legal move, clear state on game boundaries, retain zero node counts, and test all regressions.

## Separate evaluation trial

The [follow-up](CONTACT.md) uses the defensive parent without Rescue or Break. The previous positional code already penalizes enemy pawns near the king. [Contact](contact.rs) adds a term when a supported pawn directly attacks a pawn in the king's shelter. It requires an attacking queen and rook, scales down with exchanges, and caps at 80 cp. The [Little Chess Evaluation Compendium](https://www.chessprogramming.org/images/7/70/LittleChessEvaluationCompendium.pdf) discusses king shelter and pawn storms. The conditions and experimental weights here were chosen for this engine.

Both tests failed with the term disabled. With it enabled, all 74 Rust tests and Clippy passed. At 150k after ...Nf6, Crownforge chose **19.f5** and scored Black at −70 instead of −5. In the position before ...Nf6, it switched to ...Bg7 at 600k and 2.4M. The forced 2.4M child searches still preferred ...Nf6 (−85) to ...b5 (−92). Bf1 was also still missed.

The [seven-case gap sums](contact-results.json) were 791, 248 and 203 cp at 150k, 600k and 2.4M, compared with 791, 307 and 262 for the parent. The sum of absolute score differences across 34 related positions fell from 3,316 to 3,087 cp. The positions are correlated and the example motivating the change is included. This is descriptive evidence only.

At 10k, Contact gained puzzle 01A5W and lost 00hCU for an unchanged 1,154/1,279. At 20k it gained 04F9F without a loss, giving 1,168/1,279. Rook results were unchanged. The [native and WebAssembly checks](storm/parity.txt) agreed. The [follow-up games](storm/MATCH.md) use separate offsets 88 through 139 and have their own records.

## Reproduction

Start at the repository root with the local toolchain, balanced book and binaries from [the prior run](../dispatch/README.md). Set `W` to its scratch folder, `CONTROL` and `REF` to the default Crownforge and full native Stockfish binaries, `F` to the pinned Fathom source and `TB` to the verified WDL folder. Keep generated files outside the tracked tree. All engine probes use a local UCI process and a fresh game boundary per position. Any new time-based run creates a new record. It cannot recreate wall-clock results byte for byte.

```bash
set -euo pipefail
set -C
P=engine-core/experiments/levers
L=engine-core/experiments/lifts
Z=$(mktemp -d engine-core/data/levers-work.XXXXXXXX)
D="$W/defending"
PARENT="$D/target/release/uci"
export CARGO_NET_OFFLINE=true
unset GMA_RESIDUAL_FILE GMA_NNUE_FILE CARGO_TARGET_DIR RUSTFLAGS

# The inert controls must fail both recognition tests.
if bash "$P/build.sh" "$D" "$Z" red >"$Z/red.log" 2>&1; then exit 1; fi
grep -F '0 passed; 2 failed' "$Z/red.log"
python3 "$P/branches_cf.py" "$PARENT" >"$Z/parent.json"
for label in rescue break both; do
  bash "$P/build.sh" "$D" "$Z" "$label" >"$Z/$label.log" 2>&1
  exe="$Z/$label/target/release/uci"
  python3 "$P/branches_cf.py" "$exe" >"$Z/$label.json"
  python3 "$L/screen.py" "$exe" >"$Z/bench-$label.json"
done
python3 "$P/selection.py" --checks "$Z" >"$Z/checks.json"
python3 "$P/selection.py" "$P" | cmp - "$P/screen.json"
bash "$P/parity.sh" "$Z" rescue
python3 "$P/rescore.py" "$P" --audit | cmp - "$P/evaluation.json"
python3 "$P/contrast.py" --audit "$P/contrast.json" | cmp - "$P/path.json"
```

To regenerate the tablebase work or run new probes, use the scratch folder. Absolute paths and compiler versions can affect executable hashes. The original [check list](checks.json) records the tested builds.

```bash
for step in --build --generate; do
  python3 "$P/connected.py" "$Z/connected" "$F" "$TB" "$step"
done
python3 "$P/connected.py" "$Z/connected" "$F" "$TB" --audit >"$Z/keys.json"
cmp "$Z/keys.json" "$P/keys.json"
python3 "$P/legals.py" "$Z/connected" "$F" "$TB" "$Z/masks" "$Z/keys.json" | cmp - "$P/masks.json"
python3 "$P/quiz.py" "$P" --audit | cmp - "$P/quiz.json"
python3 "$P/quiz.py" "$P" "$Z/rescue/target/release/uci" >"$Z/quiz-selected.json"
python3 "$P/quiz.py" "$P" "$PARENT" >"$Z/quiz-parent.json"
python3 "$P/quiz.py" "$P" "$CONTROL" >"$Z/quiz-default.json"
python3 "$P/contrast.py" "$PARENT" "$REF" >"$Z/contrast.json"
python3 "$P/rescore.py" "$Z" "$REF" >"$Z/extra.json"
```

Use the following commands to replay the completed schedule. The first audit deliberately returns 2 after saving the complete board results because three searches failed. The `--play` entry point is reserved for an explicitly scheduled new study and refuses an existing output directory.

```bash
rc=0
python3 "$P/match.py" --audit "$P" "$REF" "$Z/ledger" || rc=$?
test "$rc" = 2
for f in matches series verified; do cmp "$Z/ledger/$f.json" "$P/$f.json"; done
node engine-core/experiments/races/replay.mjs --levers | cmp - "$P/replay.json"
node engine-core/experiments/races/tactics.mjs --levers | cmp - "$P/tactics.json"
python3 "$P/paired_results.py" | cmp - "$P/paired.json"
python3 "$P/census.py" "$REF" | cmp - "$P/cumulative.json"
python3 "$P/forecast.py" --audit | cmp - "$P/forecast.json"
python3 "$P/forecast.py" "$Z/rescue/target/release/uci" >"$Z/prior.json"
python3 "$P/backup.py" "$REF" >"$Z/backup.json"
python3 "$P/timeout.py" --audit | cmp - "$P/stalls.json"
RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --manifest-path "$Z/rescue/Cargo.toml" --bin budget
python3 "$P/timeout.py" "$Z/rescue/target/release/budget" "$Z/rescue/target/release/uci" "$REF" >"$Z/expired.json"
bash "$P/contact.sh" "$D" "$Z" >"$Z/contact.log" 2>&1
python3 "$P/contact.py" "$Z" "$Z/contact/target/release/uci" "$REF" >"$Z/contact.json"
python3 "$L/screen.py" "$Z/contact/target/release/uci" >"$Z/bench-contact.json"
python3 "$P/contact.py" "$P" --audit | cmp - "$P/contact-results.json"
```
