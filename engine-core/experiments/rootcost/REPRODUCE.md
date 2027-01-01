# Repeat the quiet alternative study

Use a clean checkout and a new scratch directory. Start with the
[original firstpass build](../firstpass/REPRODUCE.md) whose native
SHA-256 is `cb3f694b75a9e115d4d54703e8099f19d4252f6bc2e4aac69fd85dc69225dbc5`.
The research control predates later release changes. For the original
engine source, start at [the firstpass snapshot](https://github.com/eqqorin/grandmaster-academy/tree/948bc2ecaa7f0b0e3d2d4ab1665e57bee1b8661e)
before the main branch merges. The pilot uses the existing synthetic opening book directly. Keep the
generated positions, local binaries and match output out of the web app.

## Verify the saved games

From the repository root, use the [recorded toolchain](../leaves/build.json),
NumPy 2.3.5 and python-chess 1.11.2. Set REF to the absolute path
of the verified native Stockfish executable.

```bash
set -euo pipefail
set -C
export PYTHONDONTWRITEBYTECODE=1 CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
E=engine-core/experiments/rootcost
D=engine-core/data/rootcost
P=engine-core/data/firstpass/trial
: "${REF:?set REF to the reference executable}"
python3 "$E/study.py" --audit | cmp - "$E/summary.json"
python3 "$E/run.py" --check "$REF"
python3 "$E/replay.py" replay | cmp - "$E/replay.json"
python3 "$E/replay.py" tactics | cmp - "$E/tactics.json"
python3 "$E/stages.py" "$E" | cmp - "$E/stages.json"
python3 "$E/delay.py" "$E" --audit | cmp - "$E/delay.json"
python3 "$E/splits.py" --audit | cmp - "$E/differences.json"
python3 "$E/recount.py" "$REF" | cmp - "$E/all-external.json"
```

## Rebuild and score the same openings

Use a new directory. The ordering test deliberately runs before any
root priority change. Check the expected failure, then apply the
ordering code. The separate scratch binary contains the only engine
changes. Never add it to the website.

```bash
mkdir "$D"
cp "$E"/{PLAN.md,cost.rs,build.py,study.py} "$D/"
args=(--locked --manifest-path "$D/trial/Cargo.toml")
python3 "$D/build.py" setup "$P"
if cargo test "${args[@]}" --lib expensive_alternative > "$D/red.log" 2>&1; then exit 1; fi
grep 'missing cost priority' "$D/red.log"
python3 "$D/build.py" apply "$P"
{
  cargo test "${args[@]}" -- --test-threads=2 &&
  cargo clippy "${args[@]}" --all-targets -- -D warnings &&
  RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin uci
} > "$D/build.log" 2>&1
bash engine-core/experiments/rookrace/parity.sh "$D" trial
python3 "$D/study.py" "$P/target/release/uci" "$REF"
python3 "$D/study.py" --audit > "$D/summary.json"
for file in lock.json moves.json scores.json summary.json; do
  cmp "$D/$file" "$E/$file"
done
cmp "$D/trial/parity.txt" "$E/parity.txt"
python3 engine-core/experiments/firstpass/instrument.py "$D"
```

The [pilot](study.py) verifies the parent and reference hashes. Toolchain,
CPU and path changes can affect binary identities. Keep the original
evidence intact if identities differ. The [match freeze](freeze.py)
wrote screen.json and MATCH.md before play. It refuses to replace them.

## Optional separate repetition

Use the same pinned CPU and no parallel experiment during timed play.
Keep repeated openings out of the cumulative record. Timing varies.
Audit exit code 2 indicates preserved search reliability failures.

```bash
T="$D/trial/target/release/uci"
python3 "$E/run.py" --play "$D/games" "$REF" "$T" "$P/target/release/uci"
python3 "$E/run.py" --audit "$D/games" "$REF" "$D/ledger"
```

To regenerate the diagnostic on the archived internal games, run
`python3 "$E/splits.py" "$REF"` in a separate session after play.
It prints the comparisons for all pairs that diverged. To rerun the
zero-depth diagnosis on the archived games use
`python3 "$E/delay.py" "$E" "$T" "$REF"`.
