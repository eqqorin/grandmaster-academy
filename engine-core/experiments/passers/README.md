# Connected passed pawns

## What was verified

The [Rust enumerator](queen.rs) and a [separate JavaScript solver](compose.mjs) each found **2,298,284 distinct promotion exercises**. They agree on all nine groups for legal positions, qualifying keys and defensive replies. The Rust host disconnected after enumeration. The original per-position streams could not be recovered for a byte comparison. The [native totals](native.json) came from the completed process. [The independent report](audit.json) includes the JavaScript record checksums and the sample replay.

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

The [plan](PLAN.md) was recorded before any matches. Its SHA-256 is `f55b445dcc4441ecb848f7dd634bc2d2ed373937355b66275680d3458a67c179`. The [search-only change](passers.patch) uses cached passed-pawn masks and [checks the current board](passers.rs) for pairs up to two ranks apart. It tapers by phase, rewards rook support and distance from the defending king, discounts blocked paths and limits each side to the highest pair score, capped at 110 cp. All code is isolated from the website and default search. The initial native candidate compiled as `5869d18cd8f2dae6dc408d7ad17abbdf5249bf49e6ab977fc13b431faeb9b6f5`. Sources have been reconstructed from the recorded edits after the disconnect. Confirm the rebuilt binaries and tests before using them.

The previous [round 52](../threats/protected-external.pgn) motivated this term. A separate [square-array calculation](select.mjs) adds 31 cp to Black after 26…b5. It drops to zero once White takes the b-pawn. It is also zero immediately after 25…a4 while the pawns are three ranks apart. The feature alone does not account for the much larger discrepancy seen at depth. A static adjustment cannot predict the effect on a searched move.

[Archived test positions](selection.json) come from the first eligible turn in each of eight source files' games after the 16-ply opening. Selection skips repeated games and placements, checks, forced moves, pure pawn endings and positions where the adjustment is zero. A total of 232 distinct games yielded 121 cases, 56 with a positive and 65 with a negative White adjustment. File reflection and reversing colors with rank reflection passed on all 121 in JavaScript. The 12 round 52 snapshots are separate. The Rust comparison against these mailbox calculations still needs to run. These cases do not count as new puzzles.

## Status and reproduction

No new game results are claimed. The host went offline before native unit-test, browser parity and ordinary-puzzle results could be collected. No planned matches were started. Keep the [reserved offsets](PLAN.md) and finish those comparisons only once. No strength gain, Elo estimate, promotion or deployment follows from this audit.

From the repository root run `bash engine-core/experiments/passers/reproduce.sh audit` to repeat the independent enumeration, chess library sample and position selection. The scripts write outside the checkout. Use `build` for a fresh attempt at the native reproduction and search tests. It also compares both implementations byte for byte. This requires a full checkout with 767feda, GNU patch and tar, cached Rust dependencies, Rust 1.101.0 with wasm32-unknown-unknown, wasm-bindgen 0.2.100, Node and Python with chess 1.11.2.

The build prints its temporary directory. With that path in `D`, run `python3 engine-core/experiments/passers/score.py "$D"` for the promotion sample and `python3 engine-core/experiments/passers/score.py "$D" --reference "$REFERENCE"` for the archived games. The latter requires the original full native binary identified in [the previous audit](../threats/verified.json). It uses 40,000 nodes for each candidate with full history and 110,000 requested nodes per reference choice. The sample totals are ordered as neither, clean only, trial only and both. The shell and Python follow-up have not been run end to end on a recovered host.
