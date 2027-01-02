# Development follow-up on the original host

The first trial on offsets 0–31 produced a draw as White and scored 30.5/48 against the default. Use the unchanged continuation patch on the original host for a separate sample. This is a locally recorded development plan, selected after observing the first trial. It is not a preregistered superiority test. Use no puzzle, game or reference labels in the engines.

Use the same synthetic 128-opening book in quiescence/development.pgn, SHA-256 3c2be4624c3a2c21da293e524eb452400493ee84afd5f7e109e2b0bfea753e17. Use both colors of every opening. Offsets are zero-based.

1. Offsets 32–47. Play all 16 pairs against full native Stockfish 19 at skill 20, no strength limit or ponder. Both engines on logical CPU 6, one thread each, 150 ms per move. Only one timed game at a time.
2. Offsets 48–95. Play all 48 pairs against the default at 12,000 nodes per move each. Run two games concurrently on CPUs 0 and 1. This sample tests whether the initial internal result repeats. Report all outcomes and pair scores separately. Use a two-sided exact sign test on non-tied pairs as a descriptive comparison.
3. Use gauntlet.py, keep every result, no adjudications, time wins or resignations. Do not change the budgets or stop for a favorable result. Verify both games of every pair and archive the logs and PGNs separately from the other host. Keep any anomalies. Leave 96–127 unused.

Original host executable SHA-256 values

* Trial af04b2924a9e54bb4db024374a5d51f3babb40eb4fe6c974d058e4e1171e78fd
* Default 4ed259452b55288432799ee854fbba0f6cc66af44b875fb1e52fccb955cab4a8
* Reference 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd
