# Candidate verification report

Tested on Linux with Node 24, Chromium 156, Playwright WebKit build 2336 and an embedded PostgreSQL instance. Tests served the candidate over loopback. No production data or live account credentials were used.

| Check | Observed outcome |
| --- | --- |
| Data integrity | Replayed 40 beta lines, 18 course exercises, 1,395 puzzle continuations and 3,865 PGNs spanning all 500 ECO codes with chess.js. Checked all tagged mating finishes. Generated the puzzle subset with an independent Python rules library, checking valid positions and legal moves. |
| Browser and layout | Chromium and WebKit passed navigation and document width assertions on all 16 menu destinations at 320, 390, 768 and 1280 CSS pixels. Inspected Chromium dashboard and mobile board screenshots. |
| Training | Both browsers completed all guided exercises including underpromotion, en passant, castling and automatic replies. Checked duplicate XP, practical exam unlocks, a multi-move mating puzzle, earned appearance choices, Black orientation and last-move markers. |
| Integration | Both browsers loaded the catalog, saved and drilled a repertoire line, restored a full backup, rejected an invalid one, promoted in the arena, and transferred a three-ply PGN to review. Depth 8 review returned rows and an engine line. Cancellation and offline engine analysis passed. |
| Offline recovery | Waited for worker readiness, stopped the local web server and reloaded. Both engines opened cached catalog data and produced an engine best move. The earlier WebKit network-emulation reload raised an internal error. The server shutdown test verified the same assets without relying on that emulation. |
| Migration and security | Chromium seeded beta progress retained 55 XP over repeated loads and preserved theme. Tested malformed and prototype-key backup rejection, literal rendering of a hostile variation name, simulated OTP, upload, revision conflict, pull and deletion. Browser content security policy disallows inline scripts and eval. |
| Database | PostgreSQL via PGlite passed anonymous denial, two-user read isolation, direct update denial, stale and repeated insert rejection, revision increments and deletion cascade. Auth helpers and users were simulated. |
| Regression corrections | Fixed the beta queen drill with the opposing king initially in check, concealed promotion controls, incomplete backup coverage, navigation clipping and a course line rejected during validation. Reran the affected checks. |

## Reproduce from the extracted root

Use a disposable development environment. Run `node tests/validate.mjs`. For database tests install `npm install --no-save --no-package-lock @electric-sql/pglite@0.6.3` and run `node tests/policies.mjs`. For browser tests install `python3 -m pip install playwright==1.62.0` and the required engine libraries, then `python3 -m playwright install webkit`. Set CHROMIUM to your local Chromium executable if different from /usr/bin/chromium. Run `python3 tests/browser.py`, `WEBKIT=1 python3 tests/browser.py` and `python3 tests/migration.py`. The browser scripts start temporary servers. Chromium tests assume an isolated runner and disable its sandbox. Never browse untrusted sites in that runner.

## Limits and outstanding checks

These tests establish legal moves and selected behaviors. They do not certify best play, uniqueness of every answer, a particular rating outcome or exhaustive pedagogical quality. The trainer expects the selected line and can reject equivalent alternatives. Endgame play uses Stockfish without tablebases. Coaching uses local rules, assessment and recorded mistakes. Repertoire gaps cover common early moves. PGN repertoire import supports one standard-start main line of up to 100 plies per entry. Review is capped at 240 plies. Depth 12 and 16, long games, memory pressure and low-power devices need further testing. Mate scores are approximated for display.

Physical iPhone Safari and Android touch, screen-reader testing, installation and update eviction, long-term due scheduling, live SMTP, real Supabase identities, actual cross-device conflicts, capacity, backup disaster recovery and production rollback remain unverified. A browser cache can be evicted. Local study data is unencrypted and editable. No independent security audit, production penetration test, load test or legal opinion was performed.

## Elo simulator update

Ran tests/simulation.py on Chromium and WebKit at 390 CSS pixels. Both passed the 12 level controls, reply selection, suggestions, undo during analysis, Black play, PGN continuation, mate in one and restart. Reran tests/browser.py on Chromium successfully. These checks do not measure human playing strength.

## v1.1 multiplayer verification

- tests/online.py passed twice in isolated Chromium contexts against the actual restricted Supabase development endpoint. Two guest clients joined via private link, played both colors, recovered after reload, completed Fool’s Mate, reversed colors, agreed to a draw and opened the correct PGN in review. The development key was injected only into requests to the designated function. Cloud Chromium needed a test-only certificate exception for the environment proxy. Direct HTTPS checks also succeeded with standard certificate verification. A request missing the access key returned 403.
- tests/multiplayer.mjs passed with PGlite 0.6.3 and the shared server chess rules. Checked client role denial, third-party access, guest ranking restriction, duplicate seating, illegal moves, wrong turns, fake outcomes, stale writes, increment, checkmate, scoring, no duplicate result, rematch restriction, draw, cancellation, timeout, manual review flags, account deletion and access after deletion.
- tests/ranked.py passed using two disposable local identities, mock Supabase Auth and actual game SQL in PGlite. Verified names, matching, navigation lock, resignation, ratings 1184 and 1216, and leaderboard. No external test email was sent. Real signup and authenticated matchmaking against hosted Auth remain unverified.
- Ran the existing data validator, backup and mock sync regression, and Chromium and WebKit training suites again. They passed. The protected local runner was checked against the hosted guest service at 390 and 1280 pixels. The general training suite stubs the online lobby. WebKit multiplayer and physical-device tests remain open.
- Checked hosted SQL privileges. Anonymous and authenticated roles cannot execute the game mutation RPC. Supabase security advisors returned no findings after hardening. This does not establish abuse resistance, capacity, timing precision or absence of security defects.

Use the dependencies from the preceding reproduction section. From the repo root run `node tests/multiplayer.mjs` and `python3 tests/ranked.py`. The optional `python3 tests/online.py` requires DEVELOPMENT_KEY and creates casual guest records in the protected project. Use a disposable browser environment. Tests do not grant release approval.

## Guest launch

Passed node tests/limits.mjs and tests/multiplayer.mjs. Hosted guest endpoint rejected a missing key (401) and queue access (403). Supabase security advisor returned no lints. LOCAL_GUEST=1 python3 tests/guest.py passed with isolated 390px Chromium contexts and live backend after synchronizing the rematch test on server confirmation. Reconnect refreshes a lobby opened before a rematch request. Real iPhone Safari and load testing remain outstanding.

## Public play candidate

Passed node tests/public.mjs, multiplayer.mjs, policies.mjs and limits.mjs under tests/ with Node 24. The public handler test substitutes Auth and uses PGlite for database calls. Verified casual and rated pairing, guest standings, origin checks, invalid sessions and unverified account rejection.

Passed python3 tests/ranked.py in Chromium and WEBKIT=1 python3 tests/ranked.py in WebKit 26.5 with iPhone 13 emulation. Simulated signup, login and password change responses. Real local database rules. WebKit tapped e2 and e4 and both clients received the move. No actual iOS device, external email delivery, hosted academy-public function or load test. See PUBLIC-PLAY.md.

## Casual matchmaking launch

Guest casual queue enabled. Hosted academy-public rejected unauthenticated rated queue requests. CASUAL=1 LOCAL_GUEST=1 python3 tests/guest.py passed with two independent Chromium clients against the hosted backend, including automatic pairing, reconnect, mate, rematch, draw and review. Local public handler, multiplayer database and ranked Chromium tests passed. Registration controls are hidden pending SMTP.

## Sign-in update

Chromium tests/ranked.py passed with simulated Auth. tests/oauth.py verified both simulated provider redirects, proof key exchange, callback URL cleanup and rejection of replay. Live email delivery is owner-tested separately. Google and Apple require provider setup and real sign-in tests.

## Queue practice and password controls

Chromium and iPhone 13 emulation in WebKit passed tests/ranked.py with simulated Auth and disposable PostgreSQL. Verified reveal, masking on signup, password change, computer reply, empty live history, practice dismissal on pairing and rated results. tests/multiplayer.mjs passed clock, checkmate, draw and leaderboard checks. No production test accounts or public results created.
