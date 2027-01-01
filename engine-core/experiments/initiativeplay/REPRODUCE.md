# Replaying the evidence

Use a checkout of the research branch, with the sibling study available in Git.
Start in `engine-core`. Run with Python's assertions enabled. The recorded
environment used python-chess 1.11.2, Node 24.24.0, rustc 1.101.0 and
wasm-bindgen 0.2.100. Set `SF` to the native Stockfish 19 file whose SHA-256
appears in [builds.json](builds.json). These are offline commands.

## Replay all saved results

```bash
set -euo pipefail
export BZ=$PWD/experiments/initiativeplay V=$(mktemp -d)
export SIB=9221a615518de31e172f75398883d4a09e9d28d5
mkdir "$V/sibling"
git ls-tree -r --full-tree --name-only "$SIB" |
  grep -E '^engine-core/experiments/[^/]+/development.pgn$' |
  while read -r path; do
    git show "$SIB:$path" > "$V/sibling/$(basename "$(dirname "$path")").pgn"
  done
for path in continuation/context repetitions/visit pawnfilter/pawnfilter; do
  for ext in pgn jsonl; do
    git show "$SIB:engine-core/experiments/$path-external.$ext" > "$V/sibling/${path##*/}.$ext"
  done
done
python3 "$BZ/verify.py" "$SF" "$V"
python3 "$BZ/standard.py"
node "$BZ/standard.mjs"
python3 "$BZ/diagnostic.py" "$V"
node "$BZ/standard.mjs" diagnostic
python3 "$BZ/diagnostic.py" race
node "$BZ/standard.mjs" race
python3 "$BZ/verify_selective.py" "$SF" "$V"
python3 "$BZ/rematches.py" "$SF"
python3 "$BZ/follow.py" "$SF"
for tag in {activity,forcing}-{parent,fast,rapid,long,deep} clock-{0..3} \
           blitz-{a,b} quarter second-{a,b} retry-{direct,net,forcing} \
           round-{direct,net,forcing,activity} selective-{a,b,c,d,retry}; do
  node "$BZ/replay.mjs" "$tag" > "$V/$tag-replay.json"
done
python3 "$BZ/analyze.py" "$V" > "$V/summary.json"
cmp "$V/summary.json" "$BZ/summary.json"
python3 "$BZ/totals.py" "$V" > "$V/totals.json"
cmp "$V/totals.json" "$BZ/totals.json"
```

The Python checks reconstruct every game and verify identities, clocks,
search data, terminal results, the ordered mapping of 160 openings to
studies and the disjoint opening sets at plies 8 and 16. The independent
JavaScript replay uses the site's chess rules on the same move streams
and PGNs. The 12 continuations include their full history. The first 62 or 80
plies come from earlier games and earn no credit in the fresh results.
The two selected rematch sets are checked independently. No replay needs a
running web service or a production database.

## Rebuild the experiments

Use a clean checkout of GM Academy at
`92412f5862a96fa187380917cc1b98ac3d91fd33` for `SITE` and a disposable
research checkout for the output. The activity and forcing patches each apply directly to 368.
The selective patch is a small change on top of forcing alone. Do not copy the offline trials into the site.

```bash
export L=$PWD/experiments/kingnet D=$PWD/experiments/exchanges
export A=$PWD/experiments/twopawns U=$PWD/experiments/conversion
for tag in activity forcing; do
  src=trial
  if [[ "$tag" == forcing ]];then src=search;fi
  mkdir "$V/$src"
  git -C "$SITE" archive HEAD:engine-core |tar -xf - -C "$V/$src"
  (
    cd "$V/$src"
    git apply --unidiff-zero "$BZ/$tag.patch"
    RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --bin uci
    cp target/release/uci "$V/$tag"
  )
  bash "$BZ/checks.sh" "$tag" "$src" > "$V/$tag-checks.log" 2>&1
  python3 "$L/tactics.py" "$V/$tag" "$tag" > "$V/$tag-bank.json"
  python3 "$L/regression.py" "$V/$tag" > "$V/$tag-root.json"
done
bash "$BZ/performance.sh"
mkdir "$V/selective"
git -C "$SITE" archive HEAD:engine-core |tar -xf - -C "$V/selective"
(
  cd "$V/selective"
  git apply --unidiff-zero "$BZ/forcing.patch"
  git apply --unidiff-zero "$BZ/selective.patch"
  RUSTFLAGS='-C target-cpu=native' cargo build --locked --release --bin uci
  cp target/release/uci "$V/select"
)
bash "$BZ/checks.sh" select selective
python3 "$L/tactics.py" "$V/select" select > "$V/select-bank.json"
```

Native hashes identify the executables that actually played. CPU flags,
toolchain, paths and line numbers can affect the bytes. The patches include
unit tests added after building the competitors. The additional search
counter is compiled only for tests. Compare the actual move, score, depth,
node and puzzle results across builds. Keep the historical hashes intact.
For the baseline and earlier neural competitor see the
[prior study](../kingnet/REPRODUCE.md).

## Repeat the experiments

The [plan](PLAN.md) records the candidate choice, allocations and
the two targeted follow-ups. [openings.sh](openings.sh) generates the
development book into the temporary directory with seed 1920317. Pass
`selective` to generate the second book with seed 1920318. Use
the checked-in book to replay these exact openings. New measurements
should be stored separately. The example below runs one new paired series.

```bash
python3 scripts/gauntlet.py "$V/activity" "$SF" --book "$BZ/development.pgn" \
  --offset 158 --pairs 1 --ms 1000 --full-reference --out "$V/new-pair.jsonl"
```

See [matches.sh](matches.sh), [clocks.sh](clocks.sh) and [finals.sh](finals.sh)
for the original argument lists. The scheduling scripts assume Linux
CPU IDs 0 through 8 and completed predecessor logs. Log output
paths are the study directory in these scripts. They are records of
this run. Adapt the CPU assignments to the replay host and use a fresh
output directory for new trials. Each timed pair shared one logical CPU,
with engines alternating turns. Other pairs ran concurrently on separate
logical CPUs. Time measurements can vary with scheduling.

Use [prev.py](prev.py) with the temporary directory and reference executable
to repeat the old-draw screen. [chance.py](chance.py) takes the temporary
directory and a list of executables. [resume.py](resume.py) takes the
directory, competitor, reference and milliseconds, with an optional
`forcing` label. [convert.py](convert.py), [turns.py](turns.py) and
[draw.py](draw.py) each take the reference executable. [trace_line.py](trace_line.py)
takes the native 368, net, activity and forcing executables in order.
[defenses.py](defenses.py) takes the reference, 368, activity and forcing.
All position analyses use the full original history, with a new UCI game
for each fixed-node comparison.


[sequence.py](sequence.py) takes the temporary directory followed by
368, net, activity and forcing. [race.py](race.py) takes alternating model
labels and executable paths. [budgets.py](budgets.py) takes the forcing
executable. [finish.py](finish.py) takes the model label, competitor and
reference executable. [selective.sh](selective.sh) has the five post-draw
pair commands, with the repeated opening in a separate log. Exact binary
hash checks are intentional for these historical diagnostics. Use fresh
manifests for new builds.
