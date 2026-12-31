# Does search stop too early on repeats?

The prior engine returns zero in a non-root search node as soon as its key appears once in the visible path. A real draw by repetition needs two earlier occurrences. Returning zero can be a useful search shortcut. It can also conceal a mate. Test just that shortcut on the default build at 20646951ddd6c52a4b25a7c3a595b8c846b40654. Leave rule adjudication, the boundary for a null move, the evaluator, the live engine and the website unchanged.

## Diagnostics

[Replay](replay.mjs) the same eight full matches used by the earlier opening-depth study. Validate paired colors, file hashes, legal moves, the final checkmates and the single draw. Count immediate second visits separately from third visits. The [inventory](summary.json) has 67 Crownforge turns in 38 games that chose a second visit despite an alternative. This is a selected historical sample across different builds. No inference of error or strength from these counts.

Start from `7k/8/5KQ1/8/8/8/8/8 w - - 0 1`. After Qf5 Kg8 Qg6+, both king moves permit immediate mate. Black's Kh8 revisits the starting diagram, where White has Qg7#. Only a second circuit returns that diagram for the third time. Require the candidate to find the mate on the first circuit and score Kh8 as a draw on the second. Check the control, too. Keep both the original and the modified engine under the same limits.

* From all 67 histories at 30,000 and 120,000 nodes, count second visits selected by each engine, record nonzero scores for these choices and list changed moves. Record order is the order of the matches and moves in replay.mjs. Changes are descriptive.
* Recheck the same 1,279 distinct non-mate-in-one benchmark FENs at 10,000 and 20,000 nodes. Compare the first move to the recorded answer. Check every reported principal variation for legality. Keep all regressions.
* Require Rust tests and a successful WebAssembly build. A separate browser parity check and a fresh paired game plan are needed before a match. This screen uses no new games or opening offsets. No extra positions count toward the synthetic total.

## Reproduction

From the repository root, with Node, Rust, the wasm32-unknown-unknown target and the locked crates available locally, run the following. The script builds both binaries in a fresh temporary directory.

```bash
bash engine-core/experiments/repetitions/build.sh "$(mktemp -d)"
```
