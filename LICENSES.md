# Distribution inventory

The application and beta materials remain subject to their owners’ rights. This inventory does not relicense the academy. Keep every third-party notice and corresponding source available in any redistribution.

| Component | Evidence and shipped materials |
| --- | --- |
| Chess rules | [chess.js 1.4.0](https://www.npmjs.com/package/chess.js/v/1.4.0), Jeff Hlywa and contributors. BSD-2-Clause. The unmodified npm ESM file is assets/chess.mjs. See assets/BSD.txt. |
| Analysis worker | [stockfish.js 10.0.2](https://www.npmjs.com/package/stockfish.js/v/10.0.2), Stockfish contributors, Daniel Dugovic and contributors, JS port by Niklas Fiekas. GPLv3, assets/Copying.txt. The separate unmodified worker assets/stockfish.js communicates over UCI. Download the matching source and build scripts at [stockfish-source.tar.gz](./stockfish-source.tar.gz). The npm gitHead is [e105072e84cf8ee5dd5219e2c5be29c3b8bf8a5a](https://github.com/niklasf/stockfish.js/tree/e105072e84cf8ee5dd5219e2c5be29c3b8bf8a5a). Extract and follow Readme.md and build.sh using Emscripten. Retain equivalent source access alongside the worker. |
| ECO catalog | Lichess contributors, Chess openings, DOI 10.5281/zenodo.19608774. [Snapshot](https://github.com/lichess-org/chess-openings/tree/48a8c0e733facfdc9a3723fe882e51ec28014074) a.tsv through e.tsv. CC0 1.0, assets/CC0.txt. |
| Puzzle positions | [Lichess open database](https://database.lichess.org/#puzzles), CC0 1.0. assets/problems.json is a local derivative of the first 3,000,001 compressed bytes of lichess_db_puzzle.csv.zst. Each entry holds the puzzle ID, position after the setup move, remaining UCI moves, rating and one selected theme. Source IDs are inspectable at https://lichess.org/training/ followed by the ID. The sample favors high popularity and established ratings and is not a representative statistical sample. |
| Artwork | The knight crest is custom vector geometry with local PNG renders. Board SVG path geometry in pieces.js was carried over from the supplied beta, with the relief variant using CSS. No third-party piece pack or font binaries are bundled. Symbol options use the device font. |
| Other training content | Forty foundation lines, six starter puzzles and the concept quiz came from the owner-supplied beta. Courses use original instructional text and chess positions, including standard patterns. No external course text or annotated commercial games were imported. |

Dependency licenses were checked against the distributed files. The original repository contains no explicit license or chain of title for inherited custom artwork and lessons. Obtain owner confirmation of rights to those beta materials before public redistribution. No relationship with the data or software authors is implied.

The tests use development-only tools outside the site bundle. PGlite 0.6.3 runs PostgreSQL locally. Playwright Python 1.62.0 drives the browser tests. No Supabase client SDK is distributed.

The v1.1 server imports chess.js 1.4.0 from npm under the same BSD-2-Clause notice in assets/BSD.txt. The browser uses standard fetch and WebSocket APIs. No additional client library is bundled.
