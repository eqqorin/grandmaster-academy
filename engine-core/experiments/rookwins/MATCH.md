# Winning-capture development games

[Previous study](../rookhold/README.md) at 8476d70c16ed614953a8b56f7fc0f2fef0a6cd1f.
Use its separate capture build, which has no draw markers. Test the
rule on untouched paired openings, even though this exact trade might
never occur on the board. This is an exploratory match. Do not release
based on these results or extrapolate an Elo rating.

1. Use the remaining book offsets 32–43 for 12 pairs against native
   Stockfish 19, one thread per side, same CPU 6, 150 ms per side per
   move, Skill Level 20, UCI limit disabled, pondering off. Use the
   default network. No handicaps.
2. Use offsets 44–63 for 20 pairs against the integrated control at
   24,000 nodes per move each, two jobs. Both schedules use each
   opening once with colors reversed. Use the unchanged game runner
   and actual rule-based terminations. Never stop a pair after a win.
3. Preserve all stored pairs including timing failures. Retain logs,
   PGNs, hash checks and two independent replays. Assess whether the
   builds ever diverge and check the frequency of the trade on the
   board. A single game win is a milestone only. Any claim of superior
   strength needs a distinct powered test and independent replication.
4. Retire the entire book after offset 63.

SHA-256 digests

* Trial edd736ede7e2f41754d5890bb786629e7a974b03eced66b83f6fc71759e49c36
* Control 9cdf2e90306aa3630e4a002538e3ffaa64c524a463c8698ccf668ede7b962ec6
* Native opponent 2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd
* Book e45c059f52a21cf34fe7a70fe0bb4c6336b2f03309c628aba6be0c3db676bf0a
* Prior record a2cc5f55dfdcca9e6e0f4ca43502b20dfb95f54776bbe60f98a8de9f801bdf95
* Inputs becebcdcfb7d47b9349827a233fb62385498f728ae9660b80a459ba7da4a4aa6
