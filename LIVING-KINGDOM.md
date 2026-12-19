# Living Kingdom · cache 35

Baseline c26df21. GitHub Pages serves main at https://gmacademy.app/. Keep CNAME and .nojekyll. The website uses only local art and the existing Supabase project. No billing changes or additional runtime dependencies.

## Operation

- A visible tab sends a heartbeat every 45 seconds. The dashboard counts distinct signed-in accounts and anonymous browser identities within 90 seconds, including the viewer. Signed in now is a subset. Anonymous identities cannot identify a person across devices. Different accounts sharing one browser use its latest heartbeat. Inactive records are filtered and purged on the next request. A heartbeat costs one Edge invocation, roughly 80 per visible tab-hour plus Hall views. Check usage against remaining plan capacity alongside multiplayer traffic. No usage level is guaranteed.
- Completed games include all recorded results, including historical test matches. Live games require two seats, no result and positive server time for the moving player. Profiles count named players. Existing Elo values and the 200 starting default are unchanged.
- Daily and weekly standings retain standard chess scoring. All time uses Elo. UTC month scores count only rated queue results, first three eligible meetings per pair per UTC day, at least 12 plies or checkmate. Three points for victory, one for a draw. Ties use distinct opponents, earliest final game and stable ID. Only positive totals rank. A Hall read seals past months once. Medals persist with the profile, including after renaming. Account deletion removes the associated rewards. Review suspicious collusion manually. These rules limit farming but cannot prevent people controlling multiple accounts.
- The seasonal leaderboard and medals are server-derived. The campaign, daily trio, weekly guardian, XP and cosmetics use existing per-profile training saves and local dates. They never feed competitive rankings.
- Apply only 202610010006_kingdom.sql on this existing project. 004 is historical test context. Deploy academy-kingdom with gateway verification off because the handler accepts guests and validates all supplied user tokens with Supabase Auth. Service secrets remain in Supabase. Do not redeploy the gameplay service.
- To roll back the site, revert the release merge with git revert -m 1, then change the restored worker cache suffix to a fresh number, e.g. 36, before pushing main. Verify the custom domain and offline reload. Leave the additive migration and endpoint available until clients refresh. Disable the new endpoint if necessary. Preserve laurels and all prior account, save and match tables. For a security incident revoke service_role execute on public.kingdom_state(text,text,text) until corrected.

## Verification

Node 24 with PGlite 0.6.3, Python Playwright, Chromium and Linux WebKit. Serve the checkout at 127.0.0.1 port 8105 for screens.py and guardian.py. Use a full history checkout for upgrade.py.

- tests/kingdom.mjs passed with isolated fixtures for permissions, deduplication, expiry, scoring, repeat limits, short resignations, medal persistence and throttling. Live privilege checks denied direct calls from anon and authenticated. The hosted service rejected invalid sessions and foreign origins. Live counts matched independent database totals.
- tests/screens.py passed in Chromium and WebKit at 320, 390, 768 and 1280 pixels with simulated standings. No horizontal overflow reported. tests/guardian.py completed weekly and daily puzzles offline and verified persistence. tests/upgrade.py checked cache replacement and profile separation.
- tests/validate.mjs checked 40 opening lessons, 18 courses, 1,395 puzzles, 3,865 opening entries covering 500 codes, six warmups and arena positions. tests/simulation.py passed. Stockfish and chess.js matched the installed packages byte for byte.
- STAGE=1 tests/hosted.py exercised the candidate with live statistics, empty Hall, private invitation and cancellation, Google button and actual Stockfish PGN review. Without STAGE the script uses the public website and creates no game.
- No physical iPhone, actual Google sign-in, paid services, long-running load test or real month boundary test. No live user saves changed in testing. Security advisor reports existing leaked-password protection disabled. See LICENSES.md for provenance limitations.
