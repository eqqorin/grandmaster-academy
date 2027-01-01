# Replaying the capture studies

Use a clean checkout of the research branch at the result commit.
Run from its root on Linux with the [firstpass toolchain](../firstpass/tests.json),
the native parent and two diagnostic executables built following
[these steps](../firstpass/REPRODUCE.md), python-chess, NumPy and Node.
The parent is a historical research build. Do not build from a newer
checkout's default engine.

Set `F` to the local Fathom checkout at
`c9c6fef0dddc05d2e242c183acf5833149ab676d`, `TB` to the directory
of all 16 local Syzygy WDL files and `REF` to the verified native
Stockfish binary. The promotion table file hashes are in
[firstpass](../firstpass/promotions.sha256). Keep opponent binaries
and tablebases outside the website. No player positions are required.

## Audit the saved results without replaying the match

```bash
set -euo pipefail
export PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1
PX=engine-core/experiments/pawnfilter
python3 "$PX/speed.py" --audit
python3 "$PX/solve.py" --audit | cmp - "$PX/outcomes.json"
python3 "$PX/pilot.py" --audit
python3 "$PX/deeper.py" "$TB" --audit
python3 "$PX/rooks.py" "$TB" --audit
SYZYGY_DIR="$TB" python3 "$PX/draws.py" --audit | cmp - "$PX/diagnosis.json"
python3 "$PX/run.py" --check "$REF"
python3 "$PX/replay.py" replay | cmp - "$PX/replay.json"
python3 "$PX/replay.py" tactics | cmp - "$PX/tactics.json"
python3 "$PX/stages.py" "$PX" | cmp - "$PX/stages.json"
python3 "$PX/delay.py" "$PX" --audit | cmp - "$PX/delay.json"
python3 "$PX/splits.py" --audit | cmp - "$PX/differences.json"
python3 "$PX/recount.py" "$REF" | cmp - "$PX/all-external.json"
```

## Regenerate in an isolated research copy

The writers use exclusive creation. For a new run, copy only the
scripts, Rust sources and plan files to a fresh sibling directory.
Keep the original records for comparison. The scratch workspace
`WX` must be new. Set `FW` to the firstpass workspace containing
`trial` and `scanner`.

```bash
set -euo pipefail
export PYTHONDONTWRITEBYTECODE=1 OPENBLAS_NUM_THREADS=1 CARGO_NET_OFFLINE=true
E=engine-core/experiments
PX=$(mktemp -d "$E/capture-replay.XXXXXX")
WX=$(mktemp -d engine-core/data/capture-replay.XXXXXX)
cp "$E/pawnfilter/"{*.py,*.sh,*.rs,source.mjs,PLAN.md,PUZZLES.md,CAPTURE.md,DRAW.md} "$PX"
GP="$FW/trial"
bash "$PX/compile.sh" "$GP" "$WX"
taskset -c 6 python3 "$PX/speed.py" screen "$GP" "$WX"
taskset -c 6 python3 "$PX/speed.py" confirm "$GP" "$WX"
bash "$E/rookrace/parity.sh" "$WX/witness" trial
cp "$WX/witness/trial/parity.txt" "$PX/"
bash "$PX/history.sh" "$GP" "$WX/history"
cp "$WX/history/trial/parity.txt" "$PX/history-parity.txt"
for job in enumerate verify evaluate sample
do
    bash "$PX/drill.sh" "$WX" "$F" "$TB" "$FW" "$job"
done
python3 "$PX/pilot.py" --search "$WX"
python3 "$PX/pilot.py" --compare
bin="$WX/history/trial/target/release/uci"
python3 "$PX/deeper.py" "$TB" "$bin" > "$PX/deeper.json"
python3 "$PX/rooks.py" "$TB" "$bin" > "$PX/rooks.json"
python3 "$E/firstpass/instrument.py" "$WX"
```

The archived speed screen picked `witness`. Timing, ranking and
native hashes may vary on another machine. Compare deterministic
move lists and validation results separately. The [frozen files](lock.json)
describe this run. On the original checkout the pregame commands
were `python3 "$PX/freeze.py" "$WX" "$REF"` and
`python3 "$PX/run.py" --check "$REF"`.

## Match execution and replay

These were the game commands. A reproduction on the same openings
is a retest and adds no independent evidence. Preserve any games
that miss the search deadline. Audit status 2 records a failure
after saving the evidence. Copy the ledger to the experiment directory
before the independent replays.

```bash
python3 "$PX/run.py" --play "$WX/games" "$REF" "$bin" "$GP/target/release/uci"
result=0
python3 "$PX/run.py" --audit "$WX/games" "$REF" "$WX/ledger" || result=$?
test "$result" -eq 0 || test "$result" -eq 2
cp -n "$WX/ledger/"* "$PX/"
python3 "$PX/replay.py" replay > "$PX/replay.json"
python3 "$PX/replay.py" tactics > "$PX/tactics.json"
python3 "$PX/stages.py" "$PX" > "$PX/stages.json"
python3 "$PX/delay.py" "$PX" "$bin" "$REF" > "$PX/delay.json"
python3 "$PX/splits.py" "$REF" > "$PX/splits.json"
python3 "$PX/splits.py" --audit > "$PX/differences.json"
python3 "$PX/recount.py" "$REF" > "$PX/all-external.json"
```

## Four-piece draw diagnostic

After the matches, run `bash "$PX/oracle.sh" "$WX" "$TB"` using the
same scratch directory. This copies the tested capture-history source
into its own separate crate, checks the material restriction and links
only the diagnostic executable with the local Fathom archive from
enumeration. Do not pass this executable to the gauntlet. The records
include 768 repetitions from the original sample and the earlier deep
retries. All oracle lines, including unchanged answers, are in
[draws.json](draws.json). [diagnosis.json](diagnosis.json) summarizes
the comparisons with the match build. No extra games or puzzles.

## Verifying the drawn game

For this step, add `KRvKR.rtbw` and `KRPvKR.rtbw` from the
[standard WDL collection](https://tablebase.lichess.ovh/tables/standard/3-4-5-wdl/)
to a separate copy of the 16 tables. Set `DRAWTB` to that copy.
[round.py](round.py) checks both extra SHA-256 hashes. The input
is the preserved external PGN. It can also be run while the
fixed-node control match is underway because it reads only the
completed external file.

```bash
python3 "$PX/round.py" "$DRAWTB" "$PX" --audit
python3 "$PX/round.py" "$DRAWTB" "$PX" "$REF" | cmp - "$PX/round.json"
```

Use the original native reference, one thread, a fresh search for
each position, and all moves since the start of the game. Screen all
83 Crownforge decisions from move 9 until entry into five-man play
at move 91. Search 160,000 nodes with free choice and, when different,
with the actual move forced. Repeat at 2,400,000 nodes on the union
of the five highest free evaluations and five largest score gaps.
Break ties by earlier ply. Forced and unconstrained scores are
independent finite searches, so either score may be larger. The
table probes are separate from this estimation.

The largest gap in the deeper review was at 32.Rb6. Use
`python3 "$PX/turning.py" --audit` to validate the follow-up.
The original command was
`python3 "$PX/turning.py" "$bin" "$REF" > "$PX/turning.json"`.
This step retains the full history from the PGN and compares the
two rook choices in independent 8-million-node reference searches.
