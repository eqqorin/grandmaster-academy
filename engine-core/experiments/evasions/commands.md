# Replaying Crownforge checks

Run from the research checkout root with Python, python-chess,
Node 24, Rust and wasm-bindgen as in the [previous study](../initiative/README.md).
Use the native builds of the website before (daf8765, OLD) and
after (7469a0c, NEW) the changes in PR 282. Build each from inside its
repository with the original toolchain. OLD and NEW are checkout
directories. Set P to the [firstpass trial crate](../firstpass/REPRODUCE.md),
W to a fresh scratch directory, SF to the offline executable matching
[builds.json](builds.json) and TB to the local KPvK table directory.
Native hashes can depend on compiler, host CPU and build paths.
Do not overwrite the records to make rebuilt binaries match.

```sh
R=engine-core/experiments/evasions
E=engine-core/experiments/initiative
BOOK=engine-core/experiments/rookrace/development.pgn
for tree in "$OLD" "$NEW"; do
  (
    cd "$tree/engine-core" || exit 1
    RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --bin uci
    cargo clippy --locked --all-targets -- -D warnings
    cargo test --locked
  )
done
LIVE="$OLD/engine-core/target/release/uci"
C="$NEW/engine-core/target/release/uci"
BASE="$P/target/release/uci"
python3 "$R/pins.py" "$P" "$W/pins"
RUSTFLAGS='-C target-cpu=native' cargo build --manifest-path "$W/pins/Cargo.toml" --locked --release --bin uci
PIN="$W/pins/target/release/uci"
python3 "$R/signatures.py" "$LIVE" "$C"
python3 "$R/probe.py" "$BASE" "$PIN"
node engine-core/scripts/browser_parity.mjs "$C" "$NEW/src/engine/wasm" 10000
python3 "$E/pawns.py" "$TB" > "$W/wdl.json"
node "$E/longer/depth.mjs" "$W/wdl.json" "$NEW/src/engine/wasm"
python3 "$R/upgrade.py" "$NEW"
python3 "$R/chromium.py" "$OLD/src/engine" "$NEW/src/engine"
for n in 1000 12000; do
  node "$R/speed.mjs" "$n" "$OLD/src/engine/wasm" "$NEW/src/engine/wasm"
  CPU_TIME=1 node "$R/speed.mjs" "$n" "$OLD/src/engine/wasm" "$NEW/src/engine/wasm"
done
```

The browser checks use Playwright and CHROMIUM_PATH. The upgrade
test reads the prior commit through Git. To verify existing logs use
the original reference executable. The two replay engines check
positions, moves, colors, outcomes, and game counts.

```sh
python3 "$R/smoke.py" "$NEW/engine-core/tests/openings.txt"
python3 "$R/verify.py" "$SF"
node "$R/replay.mjs"
python3 "$R/standard.py"
node "$R/standard.mjs"
python3 "$R/followup.py" "$SF"
node "$R/replay.mjs" --followup
python3 "$R/draw.py" "$PIN" "$BASE" "$C" "$SF"
python3 "$R/confirm.py" "$SF"
python3 "$R/diagnose.py" "$SF" "$C" "$BASE"
python3 "$R/budget.py" "$C" "$SF"
python3 "$R/openings.py" "$SF" "$C" "$BASE"
```

To rerun games write into a fresh directory. Use one thread each
with both timed opponents pinned to the same core, as in these
commands for a host with CPU 6 available. Use the original
executables for checks that validate identities. Timing and results
of repeated games will vary.

```sh
G=engine-core/scripts/gauntlet.py
node "$NEW/tools/uci-pairs.mjs" --baseline "$LIVE" --candidate "$C" --pairs 5 --ms 100 --smoke --replay "$NEW/engine-core/tests/openings.txt" > "$W/smoke.log"
python3 "$G" "$C" "$BASE" --book "$BOOK" --offset 145 --pairs 24 --nodes 12000 --jobs 4 --out "$W/evasions-parent.jsonl"
taskset -c 6 python3 "$G" "$C" "$SF" --book "$BOOK" --offset 169 --pairs 8 --ms 150 --jobs 1 --full-reference --out "$W/evasions-external.jsonl"
python3 "$G" "$PIN" "$BASE" --book "$BOOK" --offset 177 --pairs 32 --nodes 12000 --jobs 4 --out "$W/pins-parent.jsonl"
taskset -c 6 python3 "$G" "$PIN" "$SF" --book "$BOOK" --offset 209 --pairs 4 --ms 150 --jobs 1 --full-reference --out "$W/pins-external.jsonl"
taskset -c 6 python3 "$R/start.py" "$C" "$SF" > "$W/start.jsonl"
taskset -c 6 python3 "$G" "$C" "$SF" --book "$BOOK" --offset 209 --pairs 1 --ms 150 --jobs 1 --full-reference --out "$W/evasions-retest.jsonl"
```
