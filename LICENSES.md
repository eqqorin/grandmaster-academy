# Distribution inventory

GM Academy's own application code is licensed under [GPL-3.0-only](LICENSE). Third-party components, artwork, data and trademarks retain their respective terms. Keep every third-party notice and corresponding source available in any redistribution.

| Component | Evidence and shipped materials |
| --- | --- |
| Chessboard | [Chessground 10.5.0](https://github.com/lichess-org/chessground), Lichess contributors, GPL-3.0-or-later. [Package source](https://registry.npmjs.org/@lichess-org/chessground/-/chessground-10.5.0.tgz). Run `npm ci` and `npm run build` to rebuild assets/ground233.js and .css from ground233.js and .css. Original Academy SVGs and effects are separate from the library. |
| Chess rules | [chess.js 1.4.0](https://www.npmjs.com/package/chess.js/v/1.4.0), Jeff Hlywa and contributors. BSD-2-Clause. The unmodified npm ESM file is assets/chess.mjs. See assets/BSD.txt. |
| Game Review, public replay demo, Arena, analysis and fair play | [Stockfish.js v19.0.2](https://github.com/nmrugg/stockfish.js/releases/tag/v19.0.2) by the Stockfish contributors and Nathan Rugg. Unmodified single-threaded Lite and Full JavaScript and WebAssembly workers in assets/sf19/, using UCI. [GPL v3](./assets/Copying.txt). [Matching source and build scripts](https://github.com/nmrugg/stockfish.js/archive/refs/tags/v19.0.2.tar.gz). Embedded networks [Lite](https://tests.stockfishchess.org/api/nn/nn-61e7af4bb97d.nnue) and [Full](https://tests.stockfishchess.org/api/nn/nn-1a298aa575a0.nnue). Fair-play checks use Lite. The server adapter and reproducible build scripts are in [supabase/worker129](https://github.com/eqqorin/grandmaster-academy/tree/main/supabase/worker129). Follow the tagged README using Emscripten 6.0.9, npm install, then node build.js --single-threaded --no-split -f with --lite for Lite. |
| Historical comparison fixture only | [stockfish.js 10.0.2](https://www.npmjs.com/package/stockfish.js/v/10.0.2), Stockfish contributors, Daniel Dugovic and contributors, JS port by Niklas Fiekas. GPLv3, assets/Copying.txt. The offline calibration test uses assets/stockfish.js as the previous baseline. Download the matching source and build scripts at [stockfish-source.tar.gz](./stockfish-source.tar.gz). The npm gitHead is [e105072e84cf8ee5dd5219e2c5be29c3b8bf8a5a](https://github.com/niklasf/stockfish.js/tree/e105072e84cf8ee5dd5219e2c5be29c3b8bf8a5a). Extract and follow Readme.md and build.sh using Emscripten. Retain equivalent source access alongside the worker. |
| ECO catalog | Lichess contributors, Chess openings, DOI 10.5281/zenodo.19608774. [Snapshot](https://github.com/lichess-org/chess-openings/tree/48a8c0e733facfdc9a3723fe882e51ec28014074) a.tsv through e.tsv. CC0 1.0, assets/CC0.txt. |
| Royal challenge artwork | Original AI-generated facing knights from the selected Royal Academy preview. The decorative top panel is packaged as assets/royal-knights89.webp. |
| Academy Display | Renamed Latin subsets of Lora Bold and Bold Italic. Copyright 2011 The Lora Project Authors. Distributed under SIL OFL 1.1 including the derivatives, see [font license](assets/academy-display-OFL.txt). |
| Public landing page typography | Manrope, distributed as Academy Sans. See the [SIL Open Font License 1.1](assets/academy-sans-OFL.txt). |
| Challenge and landing page icons | Inline SVG shapes from Lucide 0.468.0. See [ISC and MIT notices](assets/lucide-LICENSE.txt). |
| Guess the Elo | [Lichess open database](https://database.lichess.org/), standard rated games from January 2025. CC0 1.0, assets/CC0.txt. The private game bank holds 1,000 selected lines with clock, result and pregame ratings. See [sampling and rebuild notes](V88.md). |
| Puzzle positions | [Lichess open database](https://database.lichess.org/#puzzles), CC0 1.0. assets/problems.json is a local derivative of the first 3,000,001 compressed bytes of lichess_db_puzzle.csv.zst. Each entry holds the puzzle ID, position after the setup move, remaining UCI moves, rating and one selected theme. Source IDs are inspectable at https://lichess.org/training/ followed by the ID. The sample favors high popularity and established ratings and is not a representative statistical sample. |
| Country flags | [country-flag-icons 1.6.20](https://www.npmjs.com/package/country-flag-icons/v/1.6.20), © 2020 @catamphetamine. [MIT notice](./assets/flags-LICENSE.txt). The shipped SVG sprite bundles 249 3×2 flags with tools/flags.mjs. |
| Artwork | The knight crest is custom vector geometry with local PNG renders. Academy Staunton uses original SVG geometry in pieces.js. Classic Staunton and the relief variant retain artwork from the supplied beta. No third-party piece pack or font binaries are bundled. Symbol options use the device font. |
| Other training content | Forty foundation lines, six starter puzzles and the concept quiz came from the owner-supplied beta. Courses use original instructional text and chess positions, including standard patterns. No external course text or annotated commercial games were imported. |
| Puzzle Lab expansion | [Lichess open puzzle database](https://database.lichess.org/#puzzles), CC0 1.0, assets/CC0.txt. The 102,819 additional positions in assets/packs97 come from [this fixed data snapshot](https://github.com/jupiutrera/open-chess/tree/6a5b0d7dead5da5f19e887094b5f727ab69fd527/public/data/puzzles). Only puzzle data is used. tools/pack97.mjs replays the lines, removes overlapping positions and groups the new puzzles by rating. The IDs correspond to lichess.org/training/ followed by the ID. |

Dependency licenses were checked against the distributed files. The original repository contains no explicit license or chain of title for inherited custom artwork and lessons. Obtain owner confirmation of rights to those beta materials before public redistribution. No relationship with the data or software authors is implied.

The tests use development-only tools outside the site bundle. PGlite 0.6.3 runs PostgreSQL locally. Playwright Python 1.62.0 drives the browser tests. No Supabase client SDK is distributed.

The v1.1 server imports chess.js 1.4.0 from npm under the same BSD-2-Clause notice in assets/BSD.txt. The browser uses standard fetch and WebSocket APIs. No additional client library is bundled.

## Living Kingdom artwork

The five originals from owner upload 2032739 are archived in assets/kingdom/source. WebP derivatives in assets/kingdom use the same basenames. Permission for this integration comes from the project owner's explicit request. No separate artist attribution, third-party license or independent proof of authorship was supplied. Do not assume redistribution rights beyond this project.

Original filename → destination basename

- 165E5D40-CE44-493F-887C-525B3478796A.png podium
- 5FBDAB51-8DEE-4A0C-B44C-3E95B1E60867.png badges
- C0AF1C67-0982-4F1C-B3EC-B89B3FEC8441.png kingdom
- CD8092FD-4443-4782-9DD7-36636932A570.png palace
- E8C2515E-9FCD-4FAC-8288-CAD75729FC23.png guardian

The separate guest Guess the Elo practice bank (assets/practice90.json) contains 366 anonymous games from the [February 2025 Lichess standard database](https://database.lichess.org/), released under CC0. The practice bank includes ratings and moves only with clock, result and speed category. It excludes names, game identifiers and comments.

## Visual artwork for v92

The Academy commissioned no third-party assets for this update. The twilight campus, marble knight and study book illustrations (assets/twilight92.webp, assets/knight92.webp and assets/study92.webp) were generated for GM Academy with OpenAI image generation and encoded locally as WebP. The interface uses the existing Academy display and sans fonts, emblem and chess artwork.

## Academy 3D pieces

The original meshes, materials and lighting for assets/sculpt93.webp are defined in tools/sculpt93.py. Blender renders the twelve pieces offline. The site uses the compressed render without external meshes, textures or runtime graphics libraries.

## Member illustrations for v94

The ivory knight and castle scene (`assets/court94.webp`) and the four study icons (`assets/emblems94.webp`) were generated for GM Academy using OpenAI image generation. These original illustrations are separate from the existing Academy emblem, board and piece sets.

## Modern master games

The data in assets/masters142 is an adaptation of the [Lichess broadcast database](https://database.lichess.org/#broadcasts) by Lichess broadcast contributors and tournament organizers. GM Academy filtered and deduplicated standard games, normalized scores, removed comments, times and account identifiers, and added search indexes. See the [source months and checksums](assets/masters142/sources.json). The resulting database remains available under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). No endorsement is implied.

The conversion and v160 expansion scripts (`tools/build-archive142.mjs` and `tools/expand-archive160.mjs`) use chessops 0.15.0 at build time. The site itself replays the moves using its bundled chess.js. Lesson exercises in curriculum-bank142.js are drawn from the existing CC0 Lichess puzzle packs. The Academy's original exercises, teaching prompts and notes are identified separately from player submissions.

The derived position lookup index in `assets/positions143/` also uses CC BY-SA 4.0, with the same source attribution. It encodes game identifiers and first legal continuations from the adapted tournament archive. Its reproducible generator is `tools/index-positions143.mjs`. The optional endgame lookup uses the public [Lichess tablebase API](https://github.com/lichess-org/lila-tablebase); no tablebase dataset is bundled.

## Supabase Auth

The local guest sign-in bundle includes @supabase/auth-js 2.121.0 under the MIT license.

MIT License

Copyright (c) 2020 Supabase

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

The bundle includes TypeScript helpers from tslib under the following terms.

Copyright (c) Microsoft Corporation.

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY
AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM
LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR
OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR
PERFORMANCE OF THIS SOFTWARE.