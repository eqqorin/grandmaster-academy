# Replaying the rook trials

Use Linux and the [firstpass toolchain](../firstpass/tests.json), C++17,
Rust 2021, wasm-bindgen 0.2.100, Node, Python with python-chess and
the dependencies for [firstpass](../firstpass/REPRODUCE.md). Run from
the root of a clean result checkout. Set `FW` to the local firstpass
build directory with the frozen scan and budget binaries. Set `F` to
the Fathom checkout at c9c6fef0dddc05d2e242c183acf5833149ab676d,
`TB` to the 16 WDL files listed in the passers and firstpass manifests
and `REF` to the exact offline native reference in lock.json.
The side-branch exclusion also needs git object
6d6f4cad6ac0856b12c06931c1078da8a339661f. No player data or site
credentials are involved. Use the same compiler versions and targets
to check executable hashes.

## Verify the archived decisions and games

```bash
set -euo pipefail
export PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1
export CARGO_NET_OFFLINE=true CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0 CARGO_BUILD_JOBS=2
unset CARGO_TARGET_DIR RUSTFLAGS GMA_NNUE_FILE GMA_RESIDUAL_FILE
E=engine-core/experiments
A=$E/rookhold
mkdir -p engine-core/data
W=$(mktemp -d engine-core/data/hold.XXXXXX)
python3 "$A/openings.py" "$W/prior" "$A"
python3 "$A/sample.py" --audit "$TB" | cmp - "$A/results.json"
python3 "$A/reserve.py" --cut "$TB" | cmp - "$A/cut-results.json"
python3 "$A/reserve.py" --fix | cmp - "$A/choice.json"
python3 "$A/reserve.py" --audit "$TB" | cmp - "$A/holdout.json"
python3 "$A/run.py" --check "$REF"
python3 "$A/replay.py" replay | cmp - "$A/replay.json"
python3 "$A/replay.py" tactics | cmp - "$A/tactics.json"
python3 "$A/recount.py" "$REF" | cmp - "$A/all-external.json"
python3 "$A/delay.py" "$A" --audit | cmp - "$A/delay.json"
python3 "$A/splits.py" --audit | cmp - "$A/differences.json"
```

## Regenerate the diagrams and standalone builds

Use a new sibling in a disposable checkout so all relative paths work.
Neither table generation nor validation runs inside the web worker.
The first assertion in validate.sh checks that the optimistic-only
draw generator really fails.

```bash
D=$(mktemp -d "$E/hold-run.XXXXXX")
cp "$A/"{*.py,*.mjs,*.rs,*.sh,*.cpp} "$D/"
for phase in enumerate verify evaluate
do
    bash "$D/drill.sh" "$W" "$F" "$TB" "$FW" "$phase"
done
for n in answers masks keys
do
    cmp "$A/$n.json" "$D/$n.json"
done
python3 "$A/openings.py" "$W/prior" "$W/book" "$REF"
cmp "$A/development.pgn" "$W/book/development.pgn"
bash "$A/generate.sh" "$W"
bash "$A/validate.sh" "$W" "$TB"
python3 "$A/reach.py" "$W/trial/draws.bin" "$TB" | cmp - "$A/reach.json"
mkdir "$W/control"
git archive dfea215852fcecfc1aeaeb323531f5e1977a556b -- engine-core/{build.rs,kpk_gen.rs,kppk_gen.rs,Cargo.toml,Cargo.lock,book,net,weights,src,tests,examples} | tar xf - --strip-components=1 -C "$W/control"
(cd "$W/control" && cargo build --locked --release --bin uci)
bash "$A/build.sh" "$W"
bash "$A/cut.sh" "$W"
python3 "$A/sample.py" --wasm > "$W/fens.json"
python3 "$A/reserve.py" --sample "$W/promotion" "$TB" | cmp - "$A/reserve.json"
for arm in parent trial cut
do
    dir="$W"
    p="$W/trial"
    if [ "$arm" = parent ]; then p="$W/control"; fi
    if [ "$arm" = cut ]; then dir="$W/cut"; p="$dir/trial"; fi
    bin="$p/target/release/uci"
    PYTHONPATH="$PWD/$E/pawnfilter:${PYTHONPATH:-}" python3 "$A/cases.py" "$bin" | cmp - "$A/$arm-cases.json"
    python3 "$A/sample.py" "$bin" | cmp - "$A/$arm.json"
    python3 "$A/reserve.py" --run "$bin" | cmp - "$A/reserve-$arm.json"
    if [ "$arm" != parent ]; then
        (cd "$p" && cargo test --locked --quiet && cargo clippy --locked --all-targets -- -D warnings)
        bash "$E/rookrace/parity.sh" "$dir" trial
        node "$A/web.mjs" "$p" "$arm" "$W/fens.json" | cmp - "$A/web-$arm.json"
    fi
done
```

## Optional new match

Only run after checking that another worker is not already running
the experiment. Use an idle CPU 6 and an empty output directory.
New clock games are a sensitivity check. Do not add these duplicate
openings to the archive. The audit records zero-depth failures
before returning exit status 2.

```bash
python3 "$A/run.py" --play "$W/games" "$REF" "$W/trial/target/release/uci" "$W/control/target/release/uci"
python3 "$A/run.py" --audit "$W/games" "$REF" "$W/audit"
```

## Separate winning-capture prototype

Use the same scratch work directory from the previous steps. This
creates a fresh crate from the parent instead of layering changes onto
the draw prototype. The initial solver pass alone supplies the win bit.
The external auditor can reject its output, but can never write it.

```bash
bash "$A/capture.sh" "$W" "$TB"
C="$W/capture"
cmp "$C/certificate.json" "$A/certificate.json"
(cd "$C/trial" && cargo test --locked --quiet && cargo clippy --locked --all-targets -- -D warnings)
bash "$E/rookrace/parity.sh" "$C" trial
cargo build --locked --release --manifest-path "$C/scanner/Cargo.toml" --bin scan
python3 "$A/conversion.py" --emergency "$W/promotion/3.bin" "$C/scanner/target/release/scan" "$C/answers.moves" | cmp - "$A/emergency.json"
python3 "$A/conversion.py" --fresh "$W/promotion/3.bin" "$TB" | cmp - "$A/fresh.json"
python3 "$A/conversion.py" --run fresh "$W/control/target/release/uci" | cmp - "$A/fresh-parent.json"
for group in keys reserve fresh
do
    prefix="$group-"
    if [ "$group" = keys ]; then prefix=''; fi
    python3 "$A/conversion.py" --run "$group" "$C/trial/target/release/uci" | cmp - "$A/${prefix}capture.json"
done
PYTHONPATH="$PWD/$E/pawnfilter:${PYTHONPATH:-}" python3 "$A/cases.py" "$C/trial/target/release/uci" | cmp - "$A/capture-cases.json"
python3 "$A/conversion.py" --audit "$TB" | cmp - "$A/captured.json"
```

The original failing win-boundary code is preserved in
[the plan commit](https://github.com/eqqorin/grandmaster-academy/commit/a1be41ae2c07ec7856320d5541fee38b0f063fad).
For direct browser verification generate the normalized positions and
compare each native line, including the seven newly solved cases.

```bash
python3 - "$A" > "$C/inputs.json" <<'PY'
import sys,json
sys.path.insert(0,sys.argv[1])
from conversion import inputs
v={k:b.fen() for label in ('keys','reserve','fresh') for k,_,b,_,_ in inputs(label)() if k.startswith('03')}
assert len(v)==2304
print(json.dumps(v))
PY
node "$A/wins.mjs" "$C/trial" "$C/inputs.json" | cmp - "$A/web-capture.json"
```
