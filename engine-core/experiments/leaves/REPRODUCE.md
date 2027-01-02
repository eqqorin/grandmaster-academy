# Repeat the leaf calibration study

Use a clean checkout and a new scratch directory. Start with the
[original firstpass build](../firstpass/REPRODUCE.md) whose native
SHA-256 is `cb3f694b75a9e115d4d54703e8099f19d4252f6bc2e4aac69fd85dc69225dbc5`.
The research control predates later release changes. For the original
engine source, start at [the firstpass snapshot](https://github.com/eqqorin/grandmaster-academy/tree/948bc2ecaa7f0b0e3d2d4ab1665e57bee1b8661e)
before the main branch merges. Regenerate decisions and all six original
score shards using the [quietpairs instructions](../quietpairs/REPRODUCE.md)
or reuse that scratch dataset. No other labels are needed. Keep the
generated positions, local binaries and match output out of the web app.

## Verify the saved games

From the repository root, use the [recorded toolchain](build.json),
NumPy 2.3.5 and python-chess 1.11.2. Set REF to the absolute path
of the verified native Stockfish executable.

```bash
set -euo pipefail
set -C
export PYTHONDONTWRITEBYTECODE=1 CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
E=engine-core/experiments/leaves
D=engine-core/data/leaves
P=engine-core/data/firstpass/trial
Q=engine-core/experiments/quietpairs
W=engine-core/data/quietpairs
: "${REF:?set REF to the reference executable}"
python3 "$E/test_model.py"
python3 "$E/run.py" --check "$REF"
python3 "$E/replay.py" replay | cmp - "$E/replay.json"
python3 "$E/replay.py" tactics | cmp - "$E/tactics.json"
python3 "$E/stages.py" "$E" | cmp - "$E/stages.json"
python3 "$E/delay.py" "$E" --audit | cmp - "$E/delay.json"
python3 "$E/splits.py" --audit | cmp - "$E/differences.json"
python3 "$E/recount.py" "$REF" | cmp - "$E/all-external.json"
```

## Reconstruction from the original labels

The first Rust test run includes a check for a shared pawn cache with
a large sentinel weight. The contamination assertion must fail before
the cache discriminator is applied. Then restore the original weights.
The probe creates a private search context for full-window quiescence.
No evaluator changes are applied until the validation lock is checked.

```bash
mkdir "$D"
args=(--locked --manifest-path "$D/trial/Cargo.toml")
python3 "$Q/design.py" --copy "$P" "$D"
if cargo test "${args[@]}" --lib pair_tests > "$D/red.log" 2>&1; then exit 1; fi
python3 "$Q/design.py" --fix "$P" "$D"
cargo test "${args[@]}" --lib pair_tests > "$D/green.log" 2>&1
python3 "$Q/design.py" --seed "$P" "$D"
python3 "$E/build.py" probe "$D"
RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin leaf_probe
cp "$D/trial/target/release/leaf_probe" "$D/parent-probe"
python3 "$E/traces.py" "$D" "$W"
python3 "$E/model.py" "$D"
python3 "$E/build.py" apply "$D"
python3 engine-core/experiments/firstpass/instrument.py "$D"
{
  cargo test "${args[@]}" -- --test-threads=2 &&
  cargo clippy "${args[@]}" --all-targets -- -D warnings &&
  RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin uci --bin leaf_probe &&
  bash engine-core/experiments/rookrace/parity.sh "$D" trial
} > "$D/build.log" 2>&1
python3 "$E/inventory.py" "$D" | cmp - "$E/build.json"
python3 "$E/assess.py" "$D"
```

The fitting and scoring scripts compare any existing JSON and Rust
outputs byte for byte. Keep original files intact. Binary identities
can vary by path, CPU and toolchain. A changed identity needs a
separate study. The [freeze script](freeze.py) wrote the screen and
match specification before the games, refusing to overwrite them.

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

After seeing the first split results, we repeated all seven consistent
30 cp differences with both Crownforge executables. Run
`python3 "$E/deeper.py" "$T" "$P/target/release/uci"` to print the
fresh lines. To verify the saved diagnostic and exact original choices,
run `python3 "$E/deeper.py" --audit | cmp - "$E/choices.json"`.

Finally, `python3 "$E/extra.py" "$REF"` scores every retry move absent
from the original two choices. Check the saved lines with
`python3 "$E/extra.py" --audit | cmp - "$E/extra.json"`.
