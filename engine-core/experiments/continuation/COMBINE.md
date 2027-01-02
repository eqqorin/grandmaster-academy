# Combining two previous experiments

This is a separate exploratory trial, after inspecting the first 16 timed games and first 48 internal games with continuation history. The same search also preserved 4,578 of 4,867 winning endgames, compared with 4,690 for the passed-pawn experiment and 4,573 for the default. See outcomes.json. This motivates trying both changes together, without changing any constants. These positions are selected diagnostics. Success on them cannot earn a release.

Apply the existing continuation and connected-passer patches to the same control in a private directory. Test both modules together, require native tests and browser parity before play, and retest the 1,279 ordinary positions at 10,000 and 20,000 nodes. At 4,000 nodes check the same 4,867 cases plus the 1,024 separate sole winning moves. Keep every outcome, including new regressions.

After the first two samples finish, use the final 32 unused openings from quiescence/development.pgn, SHA-256 3c2be4624c3a2c21da293e524eb452400493ee84afd5f7e109e2b0bfea753e17. The previous matches and follow-up use only offsets 0–95. No overlap. Both colors for each opening.

* Offsets 96–103. Eight pairs against native Stockfish 19 on the original host with the same full network and binary as FOLLOWUP.md. One thread each, 150 ms per move, CPU 6, one game at a time, maximum skill without limiting or pondering.
* Offsets 104–127. Twenty-four pairs against the continuation trial alone at 12,000 nodes per move on CPUs 0 and 1, two games concurrently. This internal opponent measures the incremental effect of adding the pawn term.
* Complete the entire schedule, regardless of the first results. Use gauntlet.py with actual board results and no forfeits, adjudications or resignations. Preserve hashes, logs, PGNs and second replays. No website change or conclusion about relative strength.
