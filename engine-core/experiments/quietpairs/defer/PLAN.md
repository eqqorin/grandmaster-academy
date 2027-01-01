# Defer sorting under a unique best priority

Scratch pilot on firstpass. Avoid sorting full lists before the first
cutoff. Only at non-root non-PV nodes with at least twelve generated
moves, scan for a unique highest priority. If unique, try it first.
If the search needs another candidate, sort the original complete list
with its original priorities. Ties use the original sort immediately.
Do not change generation, pruning, evaluation or the relative order
of any equal-priority moves. No new heap allocations in the search.

Before benchmarking require a failing deferral test on the eager code,
then identical move order including ties, the full Rust suite and
Clippy with warnings denied. Test native versus WASM on the standard
1,279 positions and depth-four perft. Also require exact parent output
at 100,000 nodes per position over the 24 full game histories used in
the rook sliding benchmark. Repeat four times, alternating first engine
by position and repetition. Use CPU 6, one process searching at a time.
Treat a mismatch as a failed pilot.

Keep for further work only if total process CPU and total wall time
both decrease by at least 2%, with lower paired CPU time on at least
15 of the 24 positions. No game or puzzle credits. No strength or
promotion claim regardless of the outcome.
