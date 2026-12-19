# Grandmaster Academy v42 | Release candidate 1

**Hold production** · December 19, 2026 · Base `36369ccffca30d2c6393d6dc4584c52957d3a8b4`

The review branch is `dev/v42-global-rc`. No merge, deployment, account changes, production games, database writes or new paid services were part of this release work. Keep the existing production build until the outstanding checks pass and Russell approves a merge.

## Changes

- Keep tab credentials during transient service failures. Pause cloud saving on conflicts. Canceling a manual upload leaves automatic saving enabled. Invalid sessions return to guest mode.
- Apply the content security policy before application scripts and limit cloud connections to the configured project. Update the worker cache, preserve unrelated caches and serve the same offline document for normal, guest and account launches.
- Reuse royal piece tiles across draws. Fall back to vector artwork on image failure. Remove two redundant document downloads and a duplicate XP refresh listener.
- Add descriptive square labels, keyboard focus outlines, a named installation dialog, fallback installation instructions and an announced arena status. Retain the royal palette, existing training data keys and free access.
- Update the cache migration test from its old v35/v36 assertions to v41h/v42. Make viewport overflow fail the screen test. Add branch-only checks with read-only repository permission.

## Evidence

All 68 baseline blobs were retrieved and matched against their Git object IDs. The inventory below identifies each candidate input excluding this report. Coverage varies by file. This is an integrity inventory with targeted code and behavior checks, not a line-by-line security certification.

- Node 24.24.0 ran the repository validator and v42 suite. Both exited 0. Application, worker and test JavaScript passed syntax checks. Python test sources compiled. No duplicate static HTML IDs or dangling explicit label targets were found.
- All 14 PNG/WebP images decoded, both SVG files parsed without script elements and both manifest icons matched their declared dimensions. The 65-entry Stockfish archive was readable and contains build.sh and Copying.txt.
- The worker simulation checked 39 cache entries including 6,127,649 bytes of local files before transport compression. This measures the file list, not network speed. Synthetic canvas tests measured processing calls, not frame rate.
- The optional multiplayer test used the deployed academy-public v3 rules.js with mocked database calls. It checked mate, stale version, wrong turn, illegal move and guest rated-queue rejection. No player or rating records were touched. The repository lacks this deployed function and the full baseline database migrations, so a fresh backend cannot be reproduced from this branch alone.
- Read-only Supabase metadata showed RLS on all eight academy tables and public.academy_progress. The authenticated role had only SELECT on the progress table among direct grants reviewed, restricted to auth.uid() = owner. Anonymous users had no direct grants there. The save routine requires authentication and an owner/revision match on updates. Game and kingdom RPCs reviewed were service-role only. These observations do not prove end-to-end user isolation.
- Production Chrome loaded the existing dashboard, install control and refreshed public counts. This was a baseline observation. The candidate was never served from the production domain.

### Recorded output

```
{ lessons: 40, courses: 18, puzzles: 1395, openings: 3865, codes: 500 }
Six warmups and arena starting positions passed
PASS move generation and special rules
PASS offline shell, icons, scoped upgrade 39 6127649
PASS guest migration and profile isolation
PASS multiplayer command with mock RPC
PASS mocked session restoration, canceled upload and revision conflict
PASS Stockfish UCI mate in one
PASS 12 sprite reads for 24 draws
PASS launch scope and network exclusions
```

Run `node tests/validate.mjs` and `node tests/v42.mjs` from the repository root. The optional multiplayer test takes an absolute path to a trusted local copy of the deployed rules module as a second argument after the script name. Without it the multiplayer check is skipped.

## Licensing review

[LICENSES.md](LICENSES.md) contains the distribution inventory. The bundled notices align with [chess.js](https://github.com/jhlywa/chess.js) BSD-2-Clause, [Stockfish.js](https://github.com/lichess-org/stockfish.js) GPLv3, and CC0 for the [openings](https://github.com/lichess-org/chess-openings) and [puzzle database](https://database.lichess.org/). Keep the worker, notices and corresponding source available together. The archive was not independently rebuilt or matched byte-for-byte to an upstream release.

Before public release, document redistribution rights for the original beta content, legacy pieces, glossy chess sheet and palace artwork. The five Kingdom source images have an upload history in the repository. That history alone cannot establish commercial or worldwide redistribution rights.

## Open release checks

1. Run the branch workflow on a runner with Chromium, WebKit and PGlite. The local Chromium launcher lacked its executable, WebKit was absent, and PGlite could not be resolved. The separate cloud browser could not reach the local server. No passing Actions run was available when this report was written. Screens, simulation UI, guardian, realms, browser cache migration and both SQL suites remain unverified.
2. On a staging origin with isolated backend data, exercise two accounts, login expiry, cross-device sync, simultaneous saves, backup recovery and sign-out. Compare XP, lesson completion, ratings and ownership before and after migration. Test direct access boundaries with separate users. Do not point the hosted invitation test at production.
3. Play complete two-client friend and rated matches on staging. Verify timers, reconnects, simultaneous actions, resignations, draws, rating changes exactly once and leaderboard results.
4. Install on iPhone Safari and Android Chrome, upgrade an existing installation, relaunch offline and reconnect. Review the royal boards and navigation at 320, 390, 768 and 1280 pixels, keyboard and screen-reader behavior, and real-device load times.
5. Resolve the licensing evidence and archive the missing backend source in a controlled location. Confirm a rollback to the previous frontend before requesting production approval. No schema rollback is needed for these frontend changes.

## Candidate inventory

| Path | Bytes | Git blob ID |
|---|---:|---|
| `.github/workflows/v42.yml` | 1210 | `0dab4c31fde78c6d59af2dfa30a58d362b5a0bce` |
| `.gitignore` | 26 | `20dda61a8d09ed4b95118eb15e7f2ff54314bb60` |
| `.nojekyll` | 0 | `e69de29bb2d1d6434b8b29ae775ad8c2e48c5391` |
| `CNAME` | 13 | `06728a63ed7413195aafcce9b3c5ca60af97b068` |
| `LICENSES.md` | 3890 | `a77087237ffa019951c73fcea016fcc87e3c7b2d` |
| `LIVING-KINGDOM.md` | 6270 | `9ff18f214e0095e94d0cf1506e294f9848e25c82` |
| `README.md` | 21 | `953c328f89aaa2b6f654eb30a05ec9165ab55fff` |
| `academy.css` | 32374 | `bf9e246f4353d0c267229fcb338e5ffed2d75e8b` |
| `academy.js` | 35244 | `49bd9acc148acf882ffddb1716ecf34a0b5fb3f9` |
| `account.js` | 20848 | `fd2358a044f6d7bd4b8900e16c822e44ff9cd1b7` |
| `app.webmanifest` | 357 | `d493ca5c92cd1ed0d3340e8afec5e6acc3f5a6e9` |
| `appearance.js` | 10027 | `d75b81bc4727db85e93bffb7dfc42d59987a5bf3` |
| `arena.js` | 28393 | `728daf816deb6d17d3fbee682cb7df16d01946b4` |
| `assets/192.png` | 11884 | `7e1de65fd345c2245b7f5b242d0571bf6afc3c49` |
| `assets/512.png` | 35658 | `555088afda16b53c7ca14b14c2db5ee92c01f892` |
| `assets/BSD.txt` | 1315 | `f318b42b3daf0053f1496eadccc3728deb3f88fb` |
| `assets/CC0.txt` | 7048 | `0e259d42c996742e9e3cba14c677129b2c1b6311` |
| `assets/Copying.txt` | 35821 | `818433ecc0e094a4db1023c68b33f24344643ad8` |
| `assets/Glossy Black and Gold Chess Set.png` | 1624860 | `4ec6e88d85ad8ac27840010032819e659c9defc5` |
| `assets/a.tsv` | 67257 | `561099854a15dfb523759aa87993a1fe480a6abc` |
| `assets/b.tsv` | 78137 | `81e29d1a65aa7e7f0c607b5e47c140a08cfb72ae` |
| `assets/c.tsv` | 132304 | `c882c56bcf34c6325b9ca60d20afac2e55604f08` |
| `assets/chess.mjs` | 107052 | `c0006f773b36a96707f2c6d7c61ab8755b642f59` |
| `assets/crest.svg` | 561 | `f4c5f40e40aa7247294996c367b1cf930a64daac` |
| `assets/d.tsv` | 73318 | `a829bac9d2f288b033d605e842f3b802379e3455` |
| `assets/e.tsv` | 44061 | `93a82e1f505e06256530736b45460738bd50e897` |
| `assets/kingdom/badges.webp` | 246108 | `494560ad23a399f020b4c64950608b8655f4ed9a` |
| `assets/kingdom/guardian.webp` | 268454 | `7bbc3e093562b3ffa52938e778aa30a6cb5c7166` |
| `assets/kingdom/kingdom.webp` | 373738 | `efe0b16ba5c6876edc8d669a6ac8f1fb00f7c38e` |
| `assets/kingdom/palace.webp` | 288916 | `6e24ef6287f4faa8b5faf740fa912a56574c445c` |
| `assets/kingdom/podium.webp` | 188846 | `7387c97e0be4fa19a582944017dee35036ee7620` |
| `assets/kingdom/source/badges.png` | 2519264 | `025fd2ff3328dca836124831c6a6b6353f71d57b` |
| `assets/kingdom/source/guardian.png` | 3112610 | `d27f31efa6c924a637c0fc4e8fabd2e4a538883f` |
| `assets/kingdom/source/kingdom.png` | 3372070 | `5a14ea885948c991da6320ce7ebc9dc661d54e63` |
| `assets/kingdom/source/palace.png` | 2896520 | `47f80e0390a76d6d3991c948bdf9a7abcdf4c26a` |
| `assets/kingdom/source/podium.png` | 2307407 | `32970ffc4f9d38a4c06b4d7e628e74d1d9a3d812` |
| `assets/problems.json` | 166240 | `4be61ce137f226e9eebe1a75e08b1da972669564` |
| `assets/royal-palace 2.webp` | 423892 | `349bf4af387931a27034ececd3d75354d5f579e5` |
| `assets/royal-palace.svg` | 565352 | `7cd26827111d9ad80565a8bd2117a97d5337080e` |
| `assets/stockfish.js` | 1579948 | `f9fcb9ad2ba7ec7142719b9caa94a1d88d9a065d` |
| `catalog.js` | 3760 | `025b912773c3cdf4cf35bf482e778df4cad369c6` |
| `cinematic.js` | 2697 | `d0e4bde29129734688513194948b0c0af76ecafe` |
| `coach.js` | 7709 | `ab7419f809176aae3d26e5ea86137b1513e11077` |
| `config.js` | 251 | `0df51f1b5b0fa12840db1f1a16ee5832bc25a150` |
| `courses.js` | 5628 | `ecbcf6bfe7ff45c327a50700c8a41ec8a5992b37` |
| `index.html` | 44170 | `020351b00a5470f46a0ada0a87265e1ff3c18c81` |
| `navigation.js` | 8305 | `173e00ea6886283ded200f27dc7b19d6f0eb1f8f` |
| `online.js` | 27203 | `a68644479a2e9b1b4e4a073820c87a18f9da9fd6` |
| `openings.js` | 16748 | `07458129598effaf79810594c70555e177bd0219` |
| `pieces.js` | 1068 | `1b64fd54db06118ac28051448bffe79007d1c8c9` |
| `profile-storage.js` | 1665 | `72aa40d4bfd52e7aef31763a9413602f4da126dc` |
| `realms.js` | 10458 | `63c4b341f35dbf028cbedf98f6756612b22f0807` |
| `repertoire.js` | 4557 | `191f32fa02998a48bd86b185c9ec89a42be9d8ba` |
| `review.js` | 9603 | `d0f23b3b41b312be48dedf07e6ab5f8e5eddfeaf` |
| `stockfish-source.tar.gz` | 192729 | `25593d9b64c3d7b24dab7f295ee94b1f93af52b5` |
| `supabase/functions/academy-kingdom/index.ts` | 4576 | `8e9a1362ff4b01e4baaf5769531606e2b967880d` |
| `supabase/migrations/202610010004_guest_limits.sql` | 1969 | `e2d7f98b8cf61d874ba06f4ab438df5d53ca2ee4` |
| `supabase/migrations/202610010006_kingdom.sql` | 5718 | `43af7ac93bdf2e8ecf5c17b9f8d4d657f06b4884` |
| `supabase/migrations/202610010007_realms.sql` | 4979 | `43787e31972eb891c11afa69f9d98ebfcfb81c54` |
| `sw.js` | 2653 | `fc74c638cb973e80a07360f29784832b95af0bf6` |
| `tests/guardian.py` | 2117 | `feb27a30dbc23259df2663bfeb92d2011c07890f` |
| `tests/hosted.py` | 2484 | `2aef363630fe834c1b3f786487c56a0996a45cea` |
| `tests/kingdom.mjs` | 2672 | `c3b2ec87d13160a41008418db8918f7683fc3973` |
| `tests/realms.mjs` | 2629 | `58d64c8b0f4739990ad6ae63303271f48f1bbcb6` |
| `tests/realms.py` | 2297 | `b77db96eb8004c393bb678a00e1db92ad1589b87` |
| `tests/screens.py` | 1744 | `ae5482cd7ef541315528c32e40097263f15cfd39` |
| `tests/simulation.py` | 2341 | `c835a9023cf2b17130c9b9d5f1afd919710cbc81` |
| `tests/upgrade.py` | 1979 | `ec3f78a725689d97743b34be92d4d9c084681949` |
| `tests/v42.mjs` | 7898 | `cfeb28df348f475096a8dc2540adc29b4483789b` |
| `tests/validate.mjs` | 2455 | `8b04c08e81956291aacd0923fa69ad04fa42ce2c` |
