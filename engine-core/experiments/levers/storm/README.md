# Pawn contact and the king's shelter

**Keep this change experimental.** Contact recognized the attacking move 19.f5, but scored 18½/40 against its immediate parent. It lost all 24 games to native Stockfish 19. The [screen and schedule](https://github.com/eqqorin/grandmaster-academy/blob/cc99bda1c3f17aa7dfb6abab3c7cd93ecc674db9/engine-core/experiments/levers/storm/MATCH.md) preceded all games. No changes to the site, default engine, network weights or production data.

## Match results

Use the defensive parent plus [contact evaluation](../contact.rs), with neither of the new move ordering rules. The [ordinary checks](../contact-results.json) gained one answer at 20k and [WebAssembly matched native](parity.txt) at 10k. On each fresh opening both engines played both colors. All results are for Contact.

| Opponent | Opening offsets | Wins | Draws | Losses | Points | Pairs won / tied / lost |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [Full native Stockfish 19](storm-external.pgn) | 88–99 | 0 | 0 | 24 | 0/24 | 0 / 0 / 12 |
| [Default Crownforge](storm-default.pgn) | 100–119 | 15 | 16 | 9 | 23/40 | 10 / 4 / 6 |
| [Defensive parent](storm-parent.pgn) | 120–139 | 12 | 13 | 15 | 18½/40 | 1 / 16 / 3 |

The external test requested 150 ms per move on logical CPU 6, single-threaded, serially, Skill Level 20, strength limiting off, full neural network and no pondering. Median elapsed times were 147.33 and 154.66 ms. Both sides ran over twice the request on some moves. All 24 external games ended in checkmate. Internal games used the same limit of 12,000 nodes per move for both sides. [Two-sided pair sign tests](paired.json) gave exploratory p-values of 0.454 against default and 0.625 against the parent. Only four pairs against the parent were decisive. This does not show a strength gain.

[Independent replay](replay.json) verified 14,301 plies including book moves. Together with the [earlier rescue trial](../README.md), this makes **208 games, 28,786 plies and 48 external losses**. No wins or draws were omitted. The [combined external archive](cumulative.json) has 488 games on 244 paired openings, **0 wins, 2 draws and 486 losses** across builds and time controls. The 21,335,448 distinct synthetic puzzle total is unchanged by these replays. The next unused offset in the [development book](../../escapes/development.pgn) is 140.

## Short tactics

The [first](../tactics.json) and [second](tactics.json) independent checks found no mate in one or two for Crownforge on any of its 2,131 turns. In the Rescue trial, round 40 as Black at ply 126, d4e5 allowed a forced mate in two. Only f7f6 and g7g6 avoided that short mate. Surviving two moves does not establish a draw. There were no corresponding short defensive misses for Contact.

## Reliability

Two of 1,068 Contact decisions returned with no search. The [postgame review](stalls.json) restores the game history and repeats each at 12k, 150k and 600k nodes. In round 92, 64...Ba1 took 429.68 ms. The deeper searches preferred ...Kg2. The forced reference search after ...Ba1 returned a mate score, encoded as −4991. In round 94, 41...gxf5 took 238.45 ms. At 600k, ...R4d7 improved the forced reference score from −1232 to −1167 cp. Both positions were already very poor for Black. Neither reconstructed prior line provided a usable backup.

The [frozen runner](run.py) wrote the individual results and failed while totaling the pairs because it expected the count at the top level of the verifier output. The [reporting correction](finish.py) uses the count inside the single verified match, checks all file digests and rechecks the totals. A second full replay reproduced the five output records. Both audits return status 2 because of the two zero-node moves. This is a failed reliability check, independent of the legal games.

## Separate emergency response experiment

The [native continuation trial](../continuation.rs) starts from Rescue, the engine used for the earlier [three stall positions](../stalls.json). It has **no match result**. It retains one legal line from a completed search at depth three or more and uses its third move only after matching the exact initial position and move history, including the opponent's response, on the next request. It checks legality again. A new game, cancellation, a differing history, an illegal or missing continuation, terminal positions, or a search that visited any nodes preclude substitution. A fallback still reports zero depth and nodes.

The two [tests](../continuation.tests) first failed with the backup disabled. The [trial](../driver.json) then passed 76 Rust tests and Clippy with warnings denied. Simulating expiration on all 1,039 eligible prior turns gave 498 legal backups. The driver reran the previous searches for each of the three actual stalls. It retained ...Bc1 on the unexpected reply and produced ...Qa3 and ...Qc8 on the matching sequences. The earlier [forced comparison](../backup.json) favored those two alternatives by 330 and 134 cp. These are retrospective observations. The two new Contact failures show the limits of prediction. A backup cannot recover the lost search time. Ordinary and rook benchmark choices [matched Rescue](../bench-driver.json) at both budgets.

## Reproduction

From the repository root, use the [preceding setup](../README.md) with `P` set to the levers directory and `Z` to disposable scratch storage. To repeat the parity check and replay without playing new games, use the following commands.

```bash
S="$P/storm"
d="$Z/contact"
cargo build --locked --release --lib --manifest-path "$d/Cargo.toml" --target wasm32-unknown-unknown
mkdir "$d/wasmcheck"
cp src/engine/sharedTable.js "$d/wasmcheck/"
echo '{"type":"module"}' > "$d/wasmcheck/package.json"
wasm-bindgen "$d/target/wasm32-unknown-unknown/release/gma_engine.wasm" --target web --out-dir "$d/wasmcheck/wasm"
node engine-core/scripts/browser_parity.mjs "$d/target/release/uci" "$d/wasmcheck/wasm" 10000 | cmp - "$S/parity.txt"
python3 -B "$S/run.py" --check "$REF"
python3 -B "$S/run.py" --prior "$REF"
rc=0
python3 -B "$S/finish.py" --audit "$S" "$REF" "$Z/storm-ledger" || rc=$?
test "$rc" = 2
for f in matches paired series verified cumulative; do cmp "$Z/storm-ledger/$f.json" "$S/$f.json"; done
node engine-core/experiments/races/replay.mjs --storm | cmp - "$S/replay.json"
node engine-core/experiments/races/tactics.mjs --storm | cmp - "$S/tactics.json"
python3 -B "$S/replies.py" --audit | cmp - "$S/stalls.json"
python3 -B "$S/replies.py" "$Z/contact/target/release/uci" "$REF" >"$Z/storm-expired.json"
bash "$P/driver.sh" "$Z" >"$Z/driver.log" 2>&1
python3 -B "$L/screen.py" "$Z/continuation/target/release/uci" >"$Z/bench-driver.json"
cmp "$Z/bench-driver.json" "$P/bench-driver.json"
python3 -B "$P/driver_check.py" "$Z" | cmp - "$P/driver.json"
```

Absolute paths and compiler versions can change executable hashes. The pinned builds remain authoritative for these results. The driver uses test fixtures generated only in scratch. No playing executable loads a puzzle solution, a match log or another engine.
