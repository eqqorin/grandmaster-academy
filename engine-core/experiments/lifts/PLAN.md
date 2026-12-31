# Rook coordination study

The previous [failed test](../shelter/regression.json) played 24.Nxg6 at 10,000 and 20,000 nodes. After 24.Qxg6+ Kf8 the follow-up is 25.Ra3. This brings a rook to the third rank with a clear route toward the g-file. The early probe on the previous trial found Ra3 only at 320,000 nodes among the seven limits from 4,000 to 320,000. This one puzzle motivates the test and cannot serve as independent evidence.

## Three experiments

Use the same search and evaluation as [central shelter](../shelter/build.sh) as the parent for each change. Restrict the motif to a queen on at least its relative fifth rank within two king steps of the opposing king, with a friendly rook on relative ranks three through six below the queen. The rook either stands directly behind the queen or can reach the queen's file along a clear rank. The vertical route must also be clear. This geometric condition makes no claim that a transfer is safe.

* **Order.** Prioritize a quiet rook lift from either home rank to this formation. Place it below promotions and nonlosing captures, above killer moves. Exempt it from reductions and quiet move pruning.
* **Value.** Give 24 cp per side with at least one such formation at static evaluation. Do not change move ordering.
* **Combined.** Apply both changes together.

Use no game identifiers, expected moves or position exceptions in playing code. Run every Rust test and the same short diagnostic on all three. Record misses even if one of the other trials succeeds.

## Evaluation and selection

Compare the unmodified engine, the previous trial and these three variants. Use 1,279 ordinary benchmarks at 10,000 and 20,000 nodes and the new compositions at 500 and 4,000. Keep these summaries separate. Games used to discover the idea, the three search probes and the benchmark retests add nothing to the synthetic count.

Check all 45 actual opportunities for Crownforge in the preceding 368 reference games. Compare each available lift and the actual move at 64,000 requested nodes using the pinned native reference, fresh search and full history. When the highest-scoring lift improves on play by at least 50 cp and scores at least −150, repeat both at 640,000. This is an exploratory comparison among recorded choices.

Give preference to a trial that passes the original queen test at both limits, then to the highest combined correct count on the ordinary benchmarks. Break remaining ties by greater 20,000-node count then order, value, combined. If all fail the sacrifice, keep that failure explicit and test the leading variant only as research. Require native and WebAssembly agreement on the full 10,000-node set, depth-four perft and passing Rust tests on the selected trial before paired play. Freeze the match schedule and input hashes separately. Use fresh offsets only. Neither the live site nor the default engine changes.
