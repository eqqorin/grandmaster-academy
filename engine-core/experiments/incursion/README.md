# Rook and queen near the king

**No win.** In this development trial, full native Stockfish 19 won all 16 games by checkmate. The trial scored 14 wins, 18 draws and 16 losses against default Crownforge, for 23/48. The [screen](PLAN.md) and [paired match plan](MATCH.md) were fixed locally before their respective phases. Keep the ordinary engine and live website unchanged.

## What is available

This checkpoint includes the isolated experiment, both plans and a [verifiable mating strategy](STRATEGY.md) from round 45. The full 64-game reports, logs and PGNs passed verification on their original host. That host disconnected before the records were uploaded. Until those files are available here, the [previous complete archive](../scouts/summary.json) remains the source for 304 games. Including the 16 newly replayed reference games, the documented development series has 0 wins, 1 draw and 319 losses across builds. The 64 older games without complete manifests are separate. No superior-strength or release claim.

## Evidence from the original host

* The private search evaluation added a penalty of 48 cp for exposure to a nearby enemy rook and queen in positions with at least 12 pieces. This was a standalone change to the default at 37430a45a6af3b0a1eb293660ab2ad6ee739dce0. It did not include the scout reduction.
* 63 Rust tests passed. The native and browser builds agreed on 1,279 positions at 10,000 nodes. Perft passed at depth four. At 10,000 and 20,000 nodes ordinary first-move agreement rose from 1,149 to 1,152 and from 1,163 to 1,166 respectively. Forcing the twelve choices across the six different puzzles with the full native reference at 900,000 requested nodes confirmed the direction of each change.
* On 78 previously selected positions the new guard changed four decisions. Two tied and two got worse. Static scores matched the expected adjustments on all 78 diagrams and their color and rank reflections. The [discovery position](../scouts/bishop.json) was excluded. At 600,000 and 2.4 million nodes the trial chose 19.Qd1 there, while default chose 19.Bxh7. No new synthetic exercises were counted.
* The games used fresh opening offsets 40–71 of the [continuation book](../continuation/development.pgn). In the 24 internal pairs the trial finished ahead once, level 21 times and behind twice. In the eight timed pairs both sides used the same logical CPU, one thread each, 150 ms per move, no limiting and no pondering. No zero-depth moves. The two independent replays covered 8,761 plies including the opening moves. The original games must be preserved. Do not refill this gap by replaying the schedule. Offsets 72–255 remain available.

## Independent build

From the repository root with Rust 1.101.0, an offline Cargo cache, wasm32-unknown-unknown, wasm-bindgen 0.2.100, Python chess 1.11.2 and Node. Format the scratch source with rustfmt as on the original host. The build uses the pinned Git revision. CONTROL and REFERENCE are absolute paths to the original verified binaries. The final match driver requires the exact source, build and preflight hashes.

```bash
set -euo pipefail
E=engine-core/experiments/incursion
D=$(mktemp -d)
mkdir "$D/research"
cp "$E"/{PLAN.md,MATCH.md,incursion.rs,eval.patch} "$D/research/"
rustfmt "$D/research/incursion.rs"
bash "$E/build.sh" "$D"
python3 "$E/screen.py" "$D" "$CONTROL" "$REFERENCE" > "$D/research/screen.json"
python3 "$E/rook.py" "$D" "$REFERENCE" > "$D/research/rook.json"
for n in 10000 20000; do
    python3 "$E/../center/retest.py" "$CONTROL" "$D/trial-uci" --nodes "$n" > "$D/research/test-$n.json"
done
python3 "$E/options.py" "$D/research" "$REFERENCE" > "$D/research/options.json"
```
