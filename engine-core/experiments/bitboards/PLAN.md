# Bitboard timing screen

This is an engineering comparison. Keep the website, production engine, research branch and original bitboard branch unchanged.

* Integrate bitboards at `6fc076da2a0f4f1918fda35077a62f228a95319b` with the research revision `ab5e7b0607930e9b1807bd4bf4cdff6f6a4e068e`. Use the default features and the same embedded network. No extra strength switches.
* Play from the ordinary initial position and the five existing lines in `engine-core/tests/openings.txt`, in file order. Reverse colors for every opening. These are development positions, not a held-out test.
* Compare to the prior bitboard binary at 50 ms per move and full native Stockfish 19 at 150 ms per move. Use one CPU per match, one thread per engine, no pondering and one game at a time within each match. These are equal UCI requests. Elapsed time can include scheduling overhead.
* Count every game. Use board outcomes and claimable repetitions and 50-move draws. No resignation, evaluation adjudication or wins from clock overruns.
* Compare all 1,279 existing non-mate-in-one positions at 10,000 nodes against the prior bitboard build and check native versus WebAssembly agreement. Report changes to returned lines separately from first-move accuracy.

| Binary | SHA-256 |
| --- | --- |
| Candidate | `3d9d7b9e82a67152667328e3abd5ee41610291edc4c82f81cd6605dd3edb6b2e` |
| Prior bitboards | `c50e3c208dbfa482c414e8b785a54b7c5e67b75b1c12fbe4c92a99a40efb42b3` |
| Stockfish 19 | `2105944a67f2e77305d43aa7b337a5a7707a9323f36968817a60a385e8a10cdd` |
