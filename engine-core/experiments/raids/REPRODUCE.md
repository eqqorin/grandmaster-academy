# Reproduce the queen capture screen

Start from the firstpass build with native SHA-256
`cb3f694b75a9e115d4d54703e8099f19d4252f6bc2e4aac69fd85dc69225dbc5`.
This control and the [previous evidence](../priority/README.md) predate
the synchronization of the research branch with the website release.
Use the original scratch parent specified in the [earlier
protocol](../priority/REPRODUCE.md). Do not substitute the current
default or released engine. The files here affect scratch builds only.

Use a clean workspace with REF pointing at the native binary in
[the match manifest](screen.json). To verify the saved output without
playing any games, run from the repository root with the same Python,
Rust and Node toolchains as in the previous study.

```bash
set -euo pipefail
set -C
export PYTHONDONTWRITEBYTECODE=1 CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
E=engine-core/experiments/raids
D=engine-core/data/priority/raids
P=engine-core/data/firstpass/trial/target/release/uci
: "${REF:?set REF to the reference executable}"
python3 "$E/panel.py" --audit | cmp - "$E/summary.json"
python3 "$E/run.py" --check "$REF"
python3 "$E/replay.py" replay | cmp - "$E/replay.json"
python3 "$E/replay.py" tactics | cmp - "$E/tactics.json"
python3 "$E/stages.py" "$E" | cmp - "$E/stages.json"
python3 "$E/delay.py" "$E" --audit | cmp - "$E/delay.json"
python3 "$E/recount.py" "$REF" | cmp - "$E/all-external.json"
python3 "$E/exposure.py" --audit | cmp - "$E/impact.json"
python3 "$E/split.py" --audit | cmp - "$E/split.json"
```

## Independent rebuild

Use a fresh directory. The red test for eligibility must first fail.
build.py applies the rule only after it finds the expected assertion.
The tests preserve the original search conditions on interruption
and cover white and black. Running panel.py with REF repeats the
diagnostic at the same budgets. That step requires matching binaries.
Native hashes can change with the toolchain, machine or path.

```bash
mkdir -p "$(dirname "$D")"
mkdir "$D"
cp "$E"/{PLAN.md,build.py,tests.rs,raid.rs,panel.py} "$D/"
python3 "$D/build.py" setup
args=(--locked --manifest-path "$D/trial/Cargo.toml")
if cargo test "${args[@]}" --lib raid_tests > "$D/red.log" 2>&1; then exit 1; fi
python3 "$D/build.py" apply
{
  cargo clippy "${args[@]}" --all-targets -- -D warnings &&
  cargo test "${args[@]}" -- --test-threads=2 &&
  RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin uci &&
  bash engine-core/experiments/rookrace/parity.sh "$D" trial
} > "$D/build.log" 2>&1
python3 "$D/panel.py" "$REF" > "$D/lines.json"
python3 "$D/panel.py" --audit | cmp - "$E/summary.json"
python3 engine-core/experiments/firstpass/instrument.py "$D"
```

Before the original games, freeze.py wrote screen.json and MATCH.md
exclusively in the pregame tree. The manifest fixes the files present
then. The game driver checks the digests again before starting and
will only use a fresh directory. For independent replication use
the same CPU settings, one match at a time, and do not mix replays
of the same openings into the cumulative archive. Timing will vary.

```bash
T="$D/trial/target/release/uci"
python3 "$E/run.py" --play "$D/games" "$REF" "$T" "$P"
python3 "$E/run.py" --audit "$D/games" "$REF" "$D/ledger"
```

A failed search reliability check returns exit code 2 after saving
the evidence. For the postgame analysis of the original logs,
exposure.py takes the parent, the candidate and REF in that order.
Its audit mode replays the opportunities from both PGNs, verifies
the saved choices and checks the recorded lines for legality.
To re-evaluate the first differing move of the unique split pair,
run split.py with REF instead of --audit. This checks the complete
move history and scores each move independently.
