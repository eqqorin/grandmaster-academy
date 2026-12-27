# Original standalone Quick Play 1.1 verification

These historical results describe the Node implementation. They do not measure the hosted Supabase release. See README.md for the current release and integration tests.

December 26, 2026, Pacific time. Source integration targets Academy release 335, commit `3c9c2e83216d5d85a494ca9880732cf4c9550cee`. This work used isolated processes and synthetic players. No change was made to a hosted project, repository, account or public website.

## What passed

- The locked build and TypeScript checks passed on Linux with Node 24.24.0, TypeScript 5.9.3, Tailwind CSS 4.3.5 and esbuild 0.28.2.
- All 11 backend and rules tests passed. They cover legal moves, clocks, promotions, repetition after recovery, failed writes, retrying an interrupted claim, idempotent scoring, guest storage and account separation. See [backend.txt](evidence/backend.txt).
- All four groups of PostgreSQL integration checks passed on a fresh 17.12 cluster using the production database adapter and an inheriting service login. The application reconnected and recovered a game. Of two concurrent account claims, exactly one could take ownership. Same-owner retry, medal deduplication, retained history, expiry cleanup and exclusive coordinator access passed. The fixture substitutes a local table for Supabase's auth.users. See [postgres.txt](evidence/postgres.txt).
- All 36 primary Playwright cases passed across Chromium 158.0.8127.0 and WebKit 27.2 with Playwright 1.66.1 on Linux. The suite includes real local WebSocket pairing, both seats, reload, a checkmate, ratings and history, the 12-second fallback, Stockfish 19 Lite review, replay, the daily puzzle, taps, drag, keyboard play, responsive navigation and selected axe A/AA checks. See [browser.txt](evidence/browser.txt).

## Homepage and touch layout

The 390 × 844 mobile preview previously clipped the bottom rank. The updated mobile layout fits the board with 13 CSS pixels to spare on that viewport. Each time button now marks an open challenge. Additional join links sit below the board so new challengers do not move the pieces under the player's finger.

| Phone viewport | Board bottom in Chromium | Smallest square |
| --- | ---: | ---: |
| 360 × 800 | 787 px | 44 px |
| 375 × 812 | 803 px | 44 px |
| 390 × 844 | 831 px | 45.5 px |
| 393 × 852 | 839 px | 45.875 px |
| 430 × 932 | 902 px | 50.5 px |
| 440 × 956 | 916 px | 51.75 px |

Both engines fit all eight ranks without initial scrolling at these sizes. See [viewport measurements](evidence/viewport.json) for the full precision results from the local build with one connected guest. The full suite checked square size and horizontal page overflow at 13 widths between 320 and 1440. Below 352 px, the board can pan horizontally to keep 44 px targets. Shorter windows, browser chrome or increased text size can require scrolling. In the first compact layout, dismissing Learn with Escape left the expanded mobile menu covering the primary action. Escape now closes the mobile menu and returns focus to its toggle. A regression test verifies the next tap can start a search.

## Account handoff, offline play and rollback

The generator checked nine input files by SHA-256. The integration fixture used the relevant release 335 entry points, auth, onboarding, localization and worker files plus a subset of the assets. Missing assets returned local 404s. This is a targeted overlay test. It does not qualify the rest of the member application.

The tests used the Academy form with ages 12 and 13. Age 12 remained on the restricted path. Email and Google tests each solved the daily puzzle, entered a simulated provider flow, completed a synthetic profile with the required attestation, then verified exactly one local import and retrieved the medal. No import started before profile creation. Closing email confirmation returned to the new home. Provider calls were intercepted and a test verifier was used for the local HTTP adapter. Separate unit tests exercised the real Supabase Auth JS client with synthetic responses. Account eligibility relies on Academy's existing age attestation and profile checks.

Both primary browsers activated the staged service worker, restored a cached homepage offline, upgraded from version 335 to 335-quick-2, served an interactive puzzle during a 503 and rolled back to 335. A separate test dropped origin connections, confirmed a new document loaded from cache, solved the puzzle and verified that the medal appeared only after reconnection. The solution is retried while the same puzzle stays open for the same guest and day. A page change discards an unsaved move.

**Compatibility finding.** On the additional WebKit 26.5 build, the forced-offline Playwright reload returned an internal browser error. That build passed the dropped-connection and 503 cases. The cause of the forced-offline failure is unresolved. See [the older WebKit results](evidence/older-webkit.txt). These checks used Linux browsers and emulated viewport and touch settings. A physical iPhone, iOS standalone mode and Android were not exercised.

## Local performance

Each trial ran 100, 500 and 1,000 synthetic guests in sequence. Each group played a staggered 13-ply checkmate in concurrent pairs at one move per game per second. A client process measured the interval between sending a move and receiving it at the opponent. Another process hosted the application, with direct TLS to a temporary PostgreSQL 17.12 instance and synchronous commit enabled.

| Trial | 100 players p95 | 500 players p95 | 1,000 players p95 | 1,000 players p99 | 1,000 players max |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Original](evidence/load-before.json) | 4.70 ms | 3.12 ms | 371.30 ms | 465.28 ms | 476.56 ms |
| [1](evidence/load-run1.json) | 26.76 ms | 1.66 ms | 2.22 ms | 7.09 ms | 33.02 ms |
| [2](evidence/load-run2.json) | 13.29 ms | 1.78 ms | 1.80 ms | 11.27 ms | 47.56 ms |
| [3](evidence/load-run3.json) | 3.57 ms | 2.04 ms | 2.91 ms | 19.27 ms | 62.29 ms |
| [4](evidence/load-run4.json) | 32.07 ms | 11.41 ms | 2.73 ms | 23.94 ms | 107.75 ms |

The service now reuses the current chess position between moves. The database closes both players' records and computes both receipts in one transaction. A rejected checkpoint invalidates the in-memory position. The next attempt reconstructs it from the last saved moves.

The four optimized trials finished 3,200 games with 41,600 opponent deliveries, zero game errors and zero unexpected disconnects. The 1,000-player phases each contained 500 simultaneous matches and 6,500 opponent deliveries. At that load, p95 was below 3 ms in all four trials. The fourth trial recorded a 107.75 ms outlier. Across all population sizes, the slowest optimized delivery was 170.74 ms. Lower populations also varied substantially between trials. There is no guarantee of sub-100 ms delivery for every move.

The harness uses loopback transport, a single coordinator and a direct local database. These figures exclude production routing, network distance, proxies, hosted Supabase, the Auth service, browser rendering, user input and hardware. The fixed opening and short duration do not represent long matches, bursts or sustained traffic. The benchmark can be repeated with [the disposable CI instructions](tools/ci/README.md).

## Before rollout

1. Confirm actual email verification and Google returns in an authorized integration environment. Check a returning member, a different account on the same device and logout. Confirm existing ranked records stay unchanged.
2. Check the intended deployment's private schema grants, both SQL migrations, database certificates, session pooler, reverse proxy, cookie path, WSS and connection limits. This version requires one long-running coordinator.
3. Validate physical iPhone and Android devices with the installed app, backgrounding, drag, rotation, assistive technology, worker replacement and offline reload.
4. Assess end-to-end delays over representative network paths under approved test conditions. Review guest retention, privacy disclosures and account eligibility before making the guest lobby public.
