# Closing the rook file

**Rejected pilot.** Neither search found 9...h5 in [the round 14 position](../deep.json).
At 120,000 nodes the change altered three replies on 34 exploratory
positions. Their signed reference-score changes totaled +44 cp. At
1.2 million nodes those same changes totaled −7 cp. No timed match,
new puzzle count, strength estimate or release follows from this pilot.

| Source and round | Previous | Trial | Difference at 120k | Difference at 1.2M |
| --- | --- | --- | ---: | ---: |
| Lifts 169 | Rd1 | Ne5 | +25 | +43 |
| Pawnnet 143 | Ng4 | Qg4 | +28 | +4 |
| Ordering 32 | Rac1 | Nh4 | −9 | −54 |

## Selection and measurements

The [census](census.py) inspects plies 17 through 50 of all 584
[development games](../all-external.json). It looks for a legal pawn
advance that immediately blocks an enemy pawn on the near rook file,
with the defending king near that corner and the attacker retaining
a queen. There were 415 instances. In 134 the attacking rook had a
clear line to its own advancing pawn. We excluded the entire triggering
opening pair. For each other opening with a rook-backed opportunity,
we selected the earliest ply and then the earliest game in the file.

[Fresh one-thread searches](scan.json) on the 34 selected decisions
compared the firstpass build, unrestricted Stockfish 19 and the proposed
block at 120,000 requested nodes per search. All candidate comparisons
use separate forced reference searches with a reset between them. On
27 boards the block scored at least 50 cp below Crownforge's choice.
Only three scored at least 50 cp higher. This is an exploratory sample
that includes both engines' turns. Repeated searches add zero puzzles.

[Feature inspection](values.json) showed that after 9...h5 the score
for shelter moved 16 cp in White's favor versus 9...Nbd7. The
[trial](locked.py) restores missing pawn shelter credit while a pair
of opposing pawns locks the rook file, with an unobstructed rook
behind the attacking pawn. There is no direct move bonus. The
[local plan](PLAN.md) was written after the first reference scan and
before the trial. The original position is diagnostic only.

The [trial measurements](compare.json) retain each change and its
signed score. [Deeper confirmation](proof.json) includes all three
changes, along with fresh child searches after each candidate in
round 14. At 600,000 nodes after 9...h5, Crownforge expected 10.Ng3
and valued the position at +32 cp for White, or +37 cp with the trial.
Measurements from child roots are distinct from restricted parent
searches. [Audit summary](summary.json).

## Reproduction

Run from the repository root. Prepare firstpass as in the
[build recipe](../REPRODUCE.md), with its native release and reference.
Use a new data directory for this comparison. All paths in this section
refer to the study at the same revision as the recorded results.

```bash
set -euo pipefail
export PYTHONDONTWRITEBYTECODE=1 CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2
unset CARGO_TARGET_DIR RUSTFLAGS GMA_RESIDUAL_FILE GMA_NNUE_FILE
p=engine-core/experiments/firstpass/stopper
w=engine-core/data/firstpass
d=$w/stopper
mkdir "$d"
cp "$p"/*.py "$p"/*.rs "$d/"
python3 "$d/census.py" > "$d/census.json"
python3 "$d/scan.py" "$w/trial/target/release/uci" "$REF" > "$d/scan.json"
a=("$w"/trial/target/release/build/gma-engine/*/out/libgma_engine.rlib)
test "${#a[@]}" = 1
rustc --edition 2021 -C panic=abort -C target-cpu=native -D warnings --extern gma_engine="${a[0]}" "$d/terms.rs" -o "$d/terms"
python3 "$d/values.py" > "$d/values.json"
cmp "$p/values.json" "$d/values.json"
python3 "$d/locked.py" --setup
args=(--locked --manifest-path "$d/locked/Cargo.toml")
if cargo test "${args[@]}" --lib closed_tests > "$d/red.log" 2>&1
then
    exit 1
fi
grep 'missed closed shelter' "$d/red.log"
python3 "$d/locked.py" --apply
cargo clippy "${args[@]}" --all-targets -- -D warnings
cargo test "${args[@]}" -- --test-threads=2
RUSTFLAGS='-C target-cpu=native' cargo build "${args[@]}" --release --bin uci
python3 "$d/compare.py" "$d/locked/target/release/uci" "$REF" > "$d/compare.json"
python3 "$d/confirm.py" "$REF" > "$d/proof.json"
python3 "$d/audit.py" | cmp - "$p/summary.json"
mkdir "$d/parity"
ln -s ../locked "$d/parity/trial"
bash engine-core/experiments/rookrace/parity.sh "$d/parity" trial
```

To audit just the frozen data, copy the three recorded search JSON
files into the fresh scratch directory after the census instead of
rerunning the engines. The audit checks the frozen binary digest.
Different hardware or toolchains may not reproduce native hashes.

The first test missed both units of credit on an otherwise sealed file.
After the change 76 Rust tests and Clippy passed. The browser and native
builds agreed on 1,279 positions and perft 4 passed. The standalone
feature reader first failed to link with unwinding enabled, then built
with the release panic strategy. The first confirmation attempt loaded
the parent comparison module before this pilot's module and exited
before starting either engine. Importing the local comparator first
resolved the conflict.
