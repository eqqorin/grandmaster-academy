# Reproducing the first iteration trial

Run from the repository root. Use the locked toolchain for the
[sliding attack build](../rookrace/lanes/README.md) and make that
scratch crate available as `BB`. Keep all binaries, tablebases,
generated records and moves outside the web package.

Set `F` to Fathom at c9c6fef0dddc05d2e242c183acf5833149ab676d,
`TB` to a local directory containing the 16 listed Syzygy WDL files,
and `REF` to the native reference whose SHA-256 is in [MATCH.md](MATCH.md).
The generator uses Fathom as a research dependency only. The Crownforge
binaries have no tablebase or opponent dependency for this trial.

```bash
set -euo pipefail
export PYTHONDONTWRITEBYTECODE=1 CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
FE=$PWD/engine-core/experiments/firstpass
FW=$PWD/engine-core/data/firstpass
BB=$PWD/engine-core/data/rookrace/lanes/trial
mkdir "$FW"
(cd "$TB" && sha256sum -c "$FE/../passers/syzygy.sha256" && sha256sum -c "$FE/promotions.sha256")
python3 "$FE/prepare.py" "$BB" "$FW/trial"
args=(--locked --manifest-path "$FW/trial/Cargo.toml")
if cargo test "${args[@]}" --lib firstpass > "$FW/red.log" 2>&1
then
    exit 1
fi
grep 'cleared all physical slots' "$FW/red.log"
python3 "$FE/apply.py" "$BB" "$FW"
bash "$FE/scanner.sh" "$BB" "$FW"
bin="$FW/scanner/target/release"
python3 "$FE/expired.py" "$bin/budget" > "$FW/expired.json"
cmp "$FE/expired.json" "$FW/expired.json"
python3 "$FE/stalls.py" --audit | cmp - "$FE/stalls.json"
for mode in --build --generate
do
    python3 "$FE/doubled.py" "$FW/doubled" "$F" "$TB" "$mode"
done
python3 "$FE/doubled.py" "$FW/doubled" "$F" "$TB" --audit > "$FW/keys.json"
cmp "$FE/keys.json" "$FW/keys.json"
python3 "$FE/../levers/legals.py" "$FW/doubled" "$F" "$TB" "$FW/masks" "$FW/keys.json" > "$FW/masks.json"
cmp "$FE/masks.json" "$FW/masks.json"
python3 "$FE/answers.py" "$FW/doubled" "$FW/responses" "$bin/scan" "$bin/budget" > "$FW/answers.json"
cmp "$FE/answers.json" "$FW/answers.json"
python3 "$FE/apply.py" --select "$FW" > "$FW/keep.txt"
{
cargo clippy "${args[@]}" --all-targets -- -D warnings
cargo test "${args[@]}" -- --test-threads=2
RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin uci --bin budget
bash "$FE/../rookrace/parity.sh" "$FW" trial
} > "$FW/build.log" 2>&1
python3 "$FE/tests.py" "$FW" | cmp - "$FE/tests.json"
trial="$FW/trial/target/release/uci"
python3 "$FE/compare.py" "$FW" | cmp - "$FE/compare.json"
python3 "$FE/measure.py" --smoke "$trial" trial
taskset -c 6 python3 "$FE/measure.py" "$BB/target/release/uci" "$trial" > "$FW/times.json"
python3 "$FE/instrument.py" "$FW"
python3 "$FE/run.py" --check "$REF"
```

The first generation run stopped at a missing table probe with exit
code 4. An isolated test with white king a1, pawns a2 and a7, and
each of the three black material classes reproduced it. The 12-file
set omitted the four promoted-piece and pawn versus king tables.
All four files came from the [standard WDL collection](https://tablebase.lichess.ovh/tables/standard/3-4-5-wdl/).
The incomplete streams are excluded. A clean rebuild with all 16
tables succeeded. The earlier failing Rust test asserted that the
slot survives a logical reset but no longer probes as a hit.

The [legacy check](legacy.py) also needs the four previous raw sets
in the relative locations in its OLD list. Run `python3 "$FE/legacy.py" "$FW"`
to reproduce that separate comparison. The first attempt used the
attacked-piece validator on the adjacent-pawn population, where the
defending piece must be unattacked. It failed before scoring that
population. Resume checked the three completed stream digests for
the attacked-piece set and used the original generator's validator
for each subsequent set. To regenerate the five historical
diagnostics, give [stalls.py](stalls.py) the path to the reference in
place of `--audit`. These comparisons do not control selection.

## Audit the recorded series

```bash
python3 "$FE/measure.py" --audit | cmp - "$FE/latency.json"
python3 "$FE/run.py" --audit "$FE" "$REF" "$FW/replay-ledger" || test "$?" = 2
python3 "$FE/stages.py" "$FE" | cmp - "$FE/stages.json"
python3 "$FE/delay.py" "$FE" --audit | cmp - "$FE/delay.json"
python3 "$FE/starts.py" --audit | cmp - "$FE/opening.json"
python3 "$FE/recount.py" "$REF" | cmp - "$FE/all-external.json"
node "$FE/../races/replay.mjs" --firstpass | cmp - "$FE/replay.json"
node "$FE/../races/tactics.mjs" --firstpass | cmp - "$FE/tactics.json"
```

The replay driver returns 2 after saving a complete ledger if a depth
or node count is zero. Inspect the failures in the ledger. Use
`--play "$FW/games" "$REF" "$trial"` on [run.py](run.py) only to
make an independent repeat with the frozen binaries and an unused
destination. Store repeats separately. Times and moves can vary.
They are excluded from the count of new openings and puzzles.
