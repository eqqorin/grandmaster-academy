# Native follow-up

Development trial on a temporary copy of 2009960. The reference is native Stockfish 19 from its official release tag with the matching full network. Keep the deployed engine and all default search settings unchanged.

Reconstruct the engine-only book with seed 637591, excluding the two earlier development books and original test book. Reserve offsets 0–45 for the disconnected pilot even if its records remain unavailable. Confirm the book digest is 406d0161a377084c81138f897be02b7ecbccd325afa7a556c183c742b7595a9f before play.

Test the bounded check for immediate mate and forcing checks from the previous replay on top of the interrupted root experiment. Both passes together may use up to 256 nodes. They must respect the caller's original clock and node limit. Stress-test the rays and stopping behavior before playing. Compare all 1,279 regular puzzles at 10,000 nodes, reporting gains and losses.

* Play six color-reversed pairs against the maximum-skill native reference from offsets 46–51 inclusive at 150 ms per move. Strength limiting and pondering off. CPU 6, one thread per engine, one timed game at a time.
* Play 16 more color-reversed pairs on offsets 52–67 against the clean default from the same source at 12,000 nodes per move. Two fixed-node games at a time, one thread per engine.
* Finish every pair. No time wins, resignations, early stopping or adjudications. Record hashes, per-move work, PGNs, legality, checkmates and draws. The test host is shared, so actual response times may vary.

These are planned development trials. No strength or rating conclusions without a separate powered comparison and fresh replication.
