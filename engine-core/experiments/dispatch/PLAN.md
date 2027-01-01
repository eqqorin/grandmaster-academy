# Native search startup

Frozen before benchmarking. Start with the [emergency trial](../escapes/README.md) at f589be017ce93fdb86786d73e63c1ff80643b855. The native UCI driver creates a thread per search. Each search also allocates and initializes 131,072 two-word slots. A descheduled worker can run through the time budget before it visits a node. Earlier logs do not establish that either startup cost caused the observed failures.

## Experiment

Use three isolated copies of the same native engine. Leave the default, site and database unchanged.

1. **Spawn** retains thread creation and table allocation on each search.
2. **Worker** keeps one search thread per process. The input thread retains control of cancellation. One job at a time, one response per job, with a fresh stop signal.
3. **Buffer** uses the worker and retains table storage within the game. Every slot must be reset before every search. A new game starts with a fresh session. No cross-position scores, best moves or ponder time.

Use the same instrumentation in all three builds. Record time from dispatch to the worker, board and history setup, table preparation, remaining initialization through the root evaluation, and total response time. The existing budget includes dispatch. Keep the same early return margin and search limits. No minimum time adjustments. All zero-node moves stay visible.

## Measurements

* Check legal moves, perft, stop, infinite mode, finite EOF, game reset, isolation and repeatability. Run Clippy with warnings denied and the Rust tests. Require identical fixed-node answers, depths, scores, principal variations and node counts in the three builds on the six archived cases and 1,279 ordinary exercises at 10,000 nodes. Confirm the chosen build against WebAssembly at 10,000 nodes. Repeat requests cannot increase the unique exercise count.
* Profile the six earlier zero-search positions with reversible histories on CPU 6. Use 12 rounds at 12,000 nodes for startup and 4 rounds at 150 ms for a time check. Every round covers every case and every build. Cycle through the six permutations of build order, pin all processes to the same logical CPU and run serially. Reset games between rounds. Report first requests separately. Keep any expensive outliers and any zero responses. This sample cannot prove reliability under load.
* The candidate is **Buffer**. Proceed to games only if the correctness checks pass and median fixed-node startup after the first request of a round improves over **Spawn**. Include the worker-only comparison even if it does better. Do not change the candidate after seeing the data.
* Before playing, freeze the build digests and match schedule. Reserve offsets 0–11 from [the new book](../escapes/development.pgn) for 12 color-reversed pairs against full native Stockfish 19, and 12–35 for 24 pairs against default Crownforge. Both engines get one thread and 150 ms per move on the same CPU in the external games. Use 12,000 nodes per move internally. Preserve every result, mark any search failure, and finish all pairs. The first unused offset after a complete schedule is 36.
* These are development games. No release, strength claim or inference about Torch. A positive rating claim would still require a separate preregistered test with a positive statistical result and an independent replication.
