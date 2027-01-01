# Reproduce the king safety study

Use a disposable checkout of this research branch. Set SITE to a separate clean
checkout of website commit 92412f5862a96fa187380917cc1b98ac3d91fd33.
Set SF to the local native Stockfish 19 binary identified in [builds.json](builds.json).
Set HIST to a local data directory containing the prior
[quietpairs](../quietpairs/REPRODUCE.md) and [pawnnet](../pawnnet/README.md)
corpora and their score shards. Those generated files stay outside Git.
The Rust patches, match replays and move audits work without the training set.

The recorded runs used rustc 1.101.0, wasm-bindgen 0.2.100, Python chess
1.11.2, NumPy 2.3.5 and Node 24.24.0. Absolute paths below are shell variables.
CPU-specific builds and timing results can vary. Regenerated binaries get
their own hashes. Never change archived identities to make new results pass.

## Set up and verify the historical records

Start in engine-core on the research branch. The reference checker requires
the archived SF executable. These commands replay saved games and recompute
scores. They do not play new games.

```bash
set -euo pipefail
export L=$PWD/experiments/kingnet D=$PWD/experiments/exchanges
export U=$PWD/experiments/conversion A=$PWD/experiments/twopawns
export T=$(mktemp -d)
export CARGO_INCREMENTAL=0 CARGO_PROFILE_TEST_DEBUG=0
export OPENBLAS_NUM_THREADS=1 MKL_NUM_THREADS=1 OMP_NUM_THREADS=1
python3 "$L/verify.py" "$SF"
for tag in net-{parent,clock,external,longer,replication} lite-{parent,clock,external,longer}
do
  node "$L/replay.mjs" "$tag"
done
python3 "$L/standard.py"
node "$L/standard.mjs"
python3 "$L/analyze.py" | cmp - "$L/analysis.json"
python3 "$L/checkpoints.py" | cmp - "$L/checkpoints.json"
```

## Build original Rust and WebAssembly candidates

The first trial also ran rustfmt on the project before compilation.
Only whitespace and module ordering differed in lib.rs and bin/uci.rs.
These incidental changes are omitted from the patch. The second trial
started from a separate archive. The patches are cumulative for the
second evaluator. Each copy uses its own Cargo target directory.

```bash
for d in base trial light roundtrip
do
  mkdir -p "$T/$d"
  git -C "$SITE" archive HEAD:engine-core | tar -xf - -C "$T/$d"
  if [[ $d != base ]]
  then
    (cd "$T/$d" && patch -p1 < "$L/net.patch")
  fi
  if [[ $d == light || $d == roundtrip ]]
  then
    (cd "$T/$d" && patch -p1 < "$L/light.patch")
  fi
done
(cd "$T/trial" && cargo fmt -- src/eval.rs)
for d in base trial light
do
  (cd "$T/$d" && RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --bin uci)
done
export REL=$T/base/target/release/uci
cp "$T/trial/target/release/uci" "$T/net"
cp "$T/light/target/release/uci" "$T/lite"
bash "$L/checks.sh" net trial
bash "$L/checks.sh" lite light
for name in net lite
do
  node scripts/browser_parity.mjs "$T/$name" "$T/$name-wasm" 10000
  python3 "$L/tactics.py" "$T/$name" "$name" | cmp - "$L/$name-bank.json"
done
taskset -c 3 node "$L/perf.mjs" "$SITE/src/engine/wasm" "$T/net-wasm" "$T/lite-wasm" > "$T/perf.json"
```

## Refit and verify

Run the probe only in the trial directory. Restore scoring immediately after
building the signal dumper. The audit retrains both models, checks shard and
feature identities, then compares all integer corrections against actual Rust
output. The raw seed and the correction are separately tapered when fitting.
[inference.json](inference.json) reports the exact single-rounding Rust result.
The deployed scoring function would use no tempo term, external inference
process or floating-point operation.

```bash
(
  cd "$T/trial"
  cp src/eval.rs "$T/saved.rs"
  python3 "$L/probe.py"
  RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --bin signals
  cp "$T/saved.rs" src/eval.rs
  rm src/bin/signals.rs
)
bash "$L/audit.sh"
python3 "$L/fresh.py" "$SF" "$REL" "$T/net" | cmp - "$L/fresh.jsonl"
python3 "$L/defenses.py" "$SF" "$REL" "$T/net" "$T/lite" | cmp - "$L/defenses.jsonl"
python3 "$L/checkpoints.py" "$SF" | cmp - "$L/checkpoints.jsonl"
```

## Play new games

Use a disposable checkout and fresh output paths. Reproduce each seed
against the books in this commit. Future validation must exclude all
three books in this directory. Generation and comparison were overlapped
in the original replication. The runner verifies every prefix against the
final book. Running the completed book directly with gauntlet.py gives
the same pair order. Pin the jobs to available logical CPUs and avoid
other load during wall-clock tests.

```bash
bash "$L/openings.sh"
bash "$L/followup.sh"
bash "$L/replicate.sh"
for book in development followup replication
do
  cmp "$T/$book.pgn" "$L/$book.pgn"
done
bash "$L/matches.sh"
bash "$L/timing.sh"
bash "$L/second.sh"
python3 "$L/replication.py" "$T" "$REL"
taskset -c 8 python3 "$L/start.py" "$T/net" "$SF" > "$T/start.jsonl"
for name in net direct
do
  exe="$T/net"
  if [[ $name == direct ]]
  then
    exe="$REL"
  fi
  python3 "$L/tactics.py" "$exe" "$name" 60000 | cmp - "$L/$name-deep.json"
done
```

For each new match use scripts/match_report.py and scripts/archive_match.py
with the matching PGN suite. The archive helper writes into the experiment
directory and should only be used in a new working copy. Never overwrite
a prior timed record. Re-run scripts/verify_reference.py on the new
external games and retain their metadata with the new match.

## Verify the faster arithmetic trial

The [packed patch](packed.patch) applies after the neural patch, without
the lightweight changes. It implements the same eight hidden units using
two 64-bit sums. Each 16-bit field has its own positive offset and a
compile-time bound on its maximum absolute deviation. This is ordinary
scalar Rust and needs no new browser features. The extra test compares
10,000 sets of inputs, including simultaneous extrema and choices
maximizing or minimizing each accumulator. This implementation is only
a timing and equivalence trial. Do not count the neural games twice.

```bash
mkdir -p "$T/packed"
git -C "$SITE" archive HEAD:engine-core | tar -xf - -C "$T/packed"
(cd "$T/packed" && patch -p1 < "$L/net.patch" && patch -p1 < "$L/packed.patch")
bash "$L/checks.sh" packed packed
node scripts/browser_parity.mjs "$T/net" "$T/packed-wasm" 10000
taskset -c 5 node "$L/perf.mjs" "$SITE/src/engine/wasm" "$T/net-wasm" "$T/packed-wasm" > "$T/packed-perf.json"
python3 "$L/clocks.py" | cmp - "$L/clocks.json"
```

The following extra diagnostic replays the nine depth-zero turns three
times each. Keep any new results in the working directory.

```bash
taskset -c 3 python3 "$L/retry.py" "$T" "$REL" > "$T/retry.json"
```

To rebuild the [replay summary](summary.json), redirect each successful
replay.mjs call into "$T/$tag-replay.json" and run
`python3 "$L/summary.py" "$T"`. The [build summary](checks.json)
uses finalize.py with the same work directory. Capture stdout and
stderr from each checks.sh run into "$T/$name-checks.log" and stdout
from each browser parity check into "$T/$name-parity.log".

To replay the opening and early middlegame of the two standard controls,
run `python3 "$L/turns.py" "$SF" | cmp - "$L/turns.json"`. Each initial
scan examines the candidate's turns in the first 24 moves at 100,000 nodes.
For each game it selects the largest estimated loss among moves with a
pre-move estimate of at least −250 cp where the reference disagrees.
It then searches that decision at 1.5 million nodes and compares the
played move with the new reference choice using a separate forced
search of the same size for each. A deeper evaluation can revise the
initial estimate, including whether the game was already lost.

The [regression case](regression.py) replays the original history up to
Black's fifteenth turn. Use `python3 "$L/regression.py" "$T/net"` to
reproduce the known miss and `python3 "$L/forecast.py" "$SF"` to check
the two leaf positions. For a future candidate use
`python3 "$L/regression.py" "$CANDIDATE" --require-defense` to check
whether it now selects the reference defense at the original node limit.
Recheck any other promising defense independently. This single diagnostic
cannot certify a release.
