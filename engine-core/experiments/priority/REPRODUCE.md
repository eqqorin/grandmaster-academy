# Reproduce the move ordering study

Run from the repository root with Python, python-chess, NumPy, SciPy
and the [tools used for the preceding experiment](../quietpairs/REPRODUCE.md).
Use the original firstpass build and native Stockfish 19 identified by
[the manifest](screen.json). Set REF to its local executable. Never
send these positions to a service. Keep the scratch trees outside the
app. Do not run over an existing study.

## Input and fit

Reuse the full internal quietpairs scratch set or regenerate its
decisions and six score shards as described in its reproduction
notes. The sampling script verifies each input. The assignment to
opening groups is inherited, including all previous test exposure.
The new games start with distinct groups and positions.

```bash
set -euo pipefail
set -C
export PYTHONDONTWRITEBYTECODE=1 CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0
export CARGO_BUILD_JOBS=2 CARGO_NET_OFFLINE=true
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
E=engine-core/experiments/priority
P=engine-core/data/firstpass/trial
Q=engine-core/data/quietpairs
W=engine-core/data/priority
: "${REF:?set REF to the verified local engine}"
mkdir "$W"
python3 "$E/checks.py"
python3 "$E/sampling.py" "$Q" "$W" | cmp - "$E/sample.json"
python3 "$E/fit.py" "$W" --fit | cmp - "$E/selection.json"
cmp "$W/weights.rs" "$E/weights.rs"
python3 "$E/fit.py" "$W" --compare | cmp - "$E/comparison.json"
```

## Failures, guard and final build

The first run also raised a Clippy diagnostic for placing the impl
after the tests in escapes.rs. The copy script places it before
the tests. Keep the expected red test and initial alternate mate
failure. Preserve the search order inside the parent's existing
five-piece probe range. This guard was added after fitting and before
the match freeze. No weights changed. The original tests remain intact.

```bash
python3 "$E/design.py" --copy "$P" "$W"
args=(--locked --manifest-path "$W/trial/Cargo.toml")
if cargo test "${args[@]}" --lib prior_tests > "$W/red.log" 2>&1; then exit 1; fi
python3 "$E/design.py" --enable "$W"
if cargo test "${args[@]}" --test tactics > "$W/unguarded.log" 2>&1; then exit 1; fi
cmp "$P/tests/tactics.rs" "$W/trial/tests/tactics.rs"
python3 "$E/endings.py" "$W" | cmp - "$E/endings.json"
python3 "$E/design.py" --preserve-endings "$W"
python3 engine-core/experiments/firstpass/instrument.py "$W"
{
  cargo clippy "${args[@]}" --all-targets -- -D warnings
  cargo test "${args[@]}" -- --test-threads=2
  RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin uci --bin prior_probe
  bash engine-core/experiments/rookrace/parity.sh "$W" trial
} > "$W/build.log" 2>&1
python3 "$E/parity.py" "$W" | cmp - "$E/parity.json"
python3 "$E/tests.py" "$W" > "$W/build.json"
```

Compare build.json with the archived version. Order within the list
of tests can vary when two tests finish together. Native hashes
depend on CPU, build path and toolchain. Treat a different binary as
a new study.

## Decision checks and game replay

Use the recorded evidence for audits. The previous study stores the
full game histories. Its castle pilot includes the parent's decisions
at the exact node counts and deep budget. For a fresh reproduction
of those ten searches run policy_check.py with the new native UCI
and REF in place of --audit. It queries the reference only for
previously unscored moves.

```bash
python3 "$E/policy_check.py" --audit | cmp - "$E/gaps.json"
python3 "$E/run.py" --check "$REF"
python3 "$E/replay.py" replay | cmp - "$E/replay.json"
python3 "$E/replay.py" tactics | cmp - "$E/tactics.json"
python3 "$E/stages.py" "$E" | cmp - "$E/stages.json"
python3 "$E/delay.py" "$E" --audit | cmp - "$E/delay.json"
python3 "$E/recount.py" "$REF" | cmp - "$E/all-external.json"
```

freeze.py generated screen.json and MATCH.md in a clean pregame tree.
Files open exclusively. The original invocation was followed by
run.py --check, then the following two commands with the same
environment after the freeze was recorded. Use a separate working
tree for replication. Timing varies and replication adds no new
openings to this record. Exit code 2 from --audit preserves the
completed games and reports a depth or node count of zero.

```bash
T="$W/trial/target/release/uci"
python3 "$E/run.py" --play "$W/games" "$REF" "$T" "$P/target/release/uci"
python3 "$E/run.py" --audit "$W/games" "$REF" "$W/ledger"
```

## Postgame diagnostics

The quick pass uses the first ten available moves by the candidate
in each external game. The later pass uses a 100 cp screen on the
played move or the deepest candidate choice. It retains the parent
and every distinct reference line including reversed assessments.
To audit the two frozen passes use the following commands.

```bash
python3 "$E/early.py" --audit | cmp - "$E/slips.json"
python3 "$E/revisit.py" --audit | cmp - "$E/confirmed.json"
```

To regenerate the raw records separately in the original environment,
early.py takes the candidate executable followed by REF. The revisit.py
script takes the parent executable followed by REF after verifying the
stored early pass. Run them from the repository root. The [static score
cache](memo/README.md) is a separate test, run on the unmodified
firstpass parent after the games.
