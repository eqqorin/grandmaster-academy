# Follow-up on rook captures

Keep the registered matches unchanged. Use the same scratch machine
only after the timed games. The static and early-exit draw treatments
gave away more answers than they recovered. Test the opposite boundary
separately on the default build. Never combine the flags or game totals.

Generate only rook wins with the promotion boundary favoring the pawn
side, using the same rules as pass zero in generate.cpp. A winning
marker must agree with independent tablebase WDL on every legal
normalized four-man position. Require zero false positives. Keep all
prior wins, losses and draw failures on file.

Prefer a capture into a verified rook win in the no-search selector.
At exactly one ply below the root, value that same transition as a win
before pruning. Keep normal mate handling. Do not interfere with an
already ongoing four-piece ending or count table generation as puzzles.
Keep unknowns on the original path. No changes to deployed sources.

1. Compare the original emergency selector and the new one on the
   entire 2,716,174-row rook stream. The harness checks both moves'
   legality. Count gains and losses on the single correct move, with
   a separate breakdown of changes on only-draw and only-win positions.
2. Compare the new native search at 12,000 nodes to the previous
   control over all 2,058 keys and the 768-key reserve. Both samples
   have already been seen. Treat both as development results.
3. Use another untouched sample of 768 rook positions, the lowest 128
   SHA-256 digests per class under prefix rookhold-capture, excluding
   every previously searched key from this set. Revalidate the legal
   answers with python-chess. Report every regression.
4. Retest Rf8, Rxf5+ and round 193. Never promote on one ending,
   fallback tests, sample accuracy or an inconclusive development match.
   The new code must pass Rust, Clippy and WebAssembly parity tests before
   proposing a match. No new puzzle or game credit for any of these checks.
