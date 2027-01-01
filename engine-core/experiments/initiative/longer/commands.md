# Replaying the checks

Use the [parent setup](../README.md) and a copy of the website tree
at 0f3908a. Set NEW to that checkout, UCI to its native executable
and BASE to the native firstpass executable. Use the compiler and
target flags from the parent setup. Timed runs will vary. Run these
commands from the research repository root in a clean scratch environment.

```sh
L="$E/longer"
BOOK=engine-core/experiments/rookrace/development.pgn
python3 "$L/verify.py" "$SF"
node "$L/replay.mjs"
python3 "$L/compare.py"
node "$E/replay.mjs" --comparison
python3 "$L/opening.py" "$SF" "$UCI" "$BASE"
python3 "$L/exhaustive.py" "$NEW"/engine-core/target/release/build/gma-engine/*/out/kpk.bin "$TB"
node "$L/depth.mjs" "$W/wdl.json" "$NEW/src/engine/wasm"
python3 "$L/upgrade.py" "$NEW"
```

The local upgrade test needs Playwright, a Chromium executable
(CHROMIUM_PATH) and the preceding website commit 854bdeb available
to Git. Run these optional matches with new output files.

```sh
python3 "$L/start.py" "$UCI" "$SF" > "$W/new-start.jsonl"
python3 engine-core/scripts/gauntlet.py "$UCI" "$SF" --full-reference --book "$BOOK" --offset 112 --pairs 1 --jobs 1 --ms 500 --out "$W/new-longer.jsonl"
python3 engine-core/scripts/gauntlet.py "$BASE" "$UCI" --book "$BOOK" --offset 113 --pairs 32 --jobs 5 --nodes 12000 --out "$W/new-compare.jsonl"
```

To repeat the two unshipped pilots, copy the release Rust crate into
two new directories. Run direct.py from one crate root and frontier.py
from the other, each exactly once. Rebuild both UCI executables using
the same release flags. Pass the website, direct and frontier executables
in that order to pilots.py.

For the five-opening release smoke test use the pre-release site
executable as OLD_UCI. Set L to an absolute path before changing directory.

```sh
cd "$NEW"
python3 engine-core/scripts/tactics.py "$OLD_UCI" "$UCI"
node tools/uci-pairs.mjs --baseline "$OLD_UCI" --candidate "$UCI" --pairs 5 --ms 100 --smoke --replay engine-core/tests/openings.txt
python3 "$L/smoke.py" engine-core/tests/openings.txt
```
