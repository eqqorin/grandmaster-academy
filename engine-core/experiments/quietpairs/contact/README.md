# Ordering knight threats after castling

**Rejected.** Test a narrower alternative to protecting every reply.
At the first ply after a root castle, give a quiet knight move the
rescue priority if it hits a square next to the enemy king and a
nonking piece. This rule has no specific squares, FEN or moves
hardcoded into the search.

At the original node count in game 11 of quietpairs, the move changed
from 11...O-O-O to 11...a6. Its forced score improved from −485 to
−285 cp. The preferred 11...Nxe3 still scored −119. In game 3,
17...Rc8 cost 22 cp. The accepted firstpass build changed no moves
in these ten cases. The keep_for_testing field in summary.json only
checks improvement on the ten diagnostics. The focus move remained
inferior and the separate old-game control below vetoed the change.

The census found 1,992 opportunities in 251 opening groups among
584 earlier offline games. From each opening take the earliest
eligible Crownforge turn. In 48 hash-selected positions, nine choices
changed at 90,000 nodes per move. At 300,000 reference nodes the total
change was −66 cp. With 1,200,000 nodes per forced move it was −102 cp.
No new games or puzzles count toward the record.

## Reproduction

Use the environment from engine-core/experiments/quietpairs/REPRODUCE.md.
Complete the sibling castle pilot first. Copy PLAN.md and these five
scripts into engine-core/data/quietpairs/contact in a fresh workspace.
Run from the repository root. The baseline traces and previously
computed forced scores are reused where available.

```bash
D=engine-core/data/quietpairs/contact
for name in firstpass quietpairs; do
  python3 "$D/build.py" "$name"
  RUSTFLAGS='-C target-cpu=native' cargo build --release --locked --manifest-path "$D/$name/Cargo.toml" --bin uci
done
python3 "$D/census.py" > "$D/census.json"
python3 "$D/trace.py" --collect > "$D/moves.json"
python3 "$D/trace.py" --audit > "$D/trace.json"
python3 "$D/compare.py" "$REF" > "$D/extra.json"
python3 "$D/compare.py" --audit > "$D/summary.json"
python3 "$D/controls.py" "$REF" > "$D/controls.json"
python3 "$D/controls.py" --audit > "$D/held.json"
```

Check the archived controls.json census digest against the regenerated
census. The trace fields follow the sibling castle pilot. The larger
control is exploratory. Results do not establish match strength.
