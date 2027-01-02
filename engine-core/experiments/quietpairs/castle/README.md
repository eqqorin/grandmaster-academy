# Full reply depth after castling

**Rejected.** This temporary build removed late move reductions on
the opponent's replies to root castling. Only three of the ten
reviewed positions allowed castling. Every plain search at 2.4
million nodes reproduced the recorded result. The logged node
counts reproduced all ten played moves and depths in quietpairs.
Positions with no legal castle were unchanged.

In game 11, Black spent 89,024 nodes and castled long. The final
completed line at depth eight expected 12.cxd5. At depth seven it
also expected 12.cxd5. The first completed evaluation of the castle
returning a line with 12.Nb5 came at node 121,008. The main line
itself moved away from castling, so this is a reply from the castle
subtree, not a completed main line or an exact evaluation. A bound
was enough to reject the castle. The main line first returned to
11...Nxe3 at depth ten, after 348,103 nodes.

When every reply received full depth, the same branch showed 12.Nb5
at 73,568 nodes. The eighth iteration finished at 126,687 nodes.
Crownforge still castled at the original budget. The only decision
change in the ten cases was 17...Rf8 instead of castling short in
game 3, costing 58 cp at 2.4 million reference nodes. The firstpass
build changed none. See summary.json for all trials.

## Reproduction

Work from the repository root with the two native builds from
engine-core/experiments/quietpairs/REPRODUCE.md and its environment.
Place PLAN.md, build.py, trace.py and compare.py in a fresh
engine-core/data/quietpairs/castle folder. Use the exact earlier
study inputs. Generated engines and raw diagnostic output stay in
the scratch directory. Run the contact pilot only after this one.

```bash
D=engine-core/data/quietpairs/castle
for name in firstpass quietpairs; do
  python3 "$D/build.py" "$name"
  RUSTFLAGS='-C target-cpu=native' cargo build --release --locked --manifest-path "$D/$name/Cargo.toml" --bin uci
done
python3 "$D/trace.py" --collect > "$D/moves.json"
python3 "$D/trace.py" --audit > "$D/trace.json"
python3 "$D/compare.py" "$REF" > "$D/extra.json"
python3 "$D/compare.py" --audit > "$D/summary.json"
```

In trace.json the columns for completed lines are nodes, depth, score,
then up to five moves. Castle rows give nodes, depth, move rank,
reduction, alpha, beta, result and first reply. Knight rows use the
same fields through result, measured from White's side. A fail-low
or fail-high need not be an exact score. The trace concerns the game
11 position with only long castling legal. Only fixed nodes were used.
No puzzles or games are credited for these diagnostics.
