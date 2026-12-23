# v143 competitive parity release gates

This is a candidate, not a declaration that the Academy has achieved 10/10 parity. Do not publish until the release checks pass and the owner approves. The product remains free, ad-free, with no subscription or premium-only tools.

## Included in this candidate
- Bring forward the independently verified 102,000-game position index (9,111,710 distinct game/position pairs).
- Search by legal board position, including transpositions, combine with the existing archive filters, and filter by recorded continuation.
- Opening/position explorer shows actual tournament outcomes and counts, never invented engine probabilities.
- Replay or copy a found game at the verified position, not merely at move one.
- Private positional history of up to 200 completed account games, with player-perspective outcome statistics and review actions. No additional player identifiers or public game history are requested.
- Open the explorer directly from Study without losing the current board.
- Optional seven-piece endgame lookup with a clear third-party FEN disclosure, local legal-move validation, explicit unavailable states and no paid service.
- Prevent these new study tools from querying or displaying new assistance during active online games.
- Lazy-load only the required binary shard, with a bounded in-memory cache; do not pre-cache 109 MB of shards on devices.

## Remaining competitive gates
| Area | Required evidence before declaring parity |
|---|---|
| Online play and ratings | Two-client rated/unrated, clock, reconnect, promotion, premove, repetition, draw, abandonment and rematch checks; load, latency and concurrency benchmarks against defined targets; meaningful human matchmaking availability |
| Analysis and coach | Legal engine lines, honest uncertainty, multiple levels, historical personalization, practical training follow-ups, privacy and isolation from ongoing games |
| Study and openings | Reliable PGN/FEN, synchronized sharing and permissions, position/continuation search, endgame tools, conflict recovery, browser and mobile regressions |
| Puzzles and learning | Verified legal and correct solutions, difficulty calibration, accessibility, curriculum depth, adaptive practice and progress sync |
| Performance and accessibility | Touch/keyboard flows on desktop and phones; visual and assistive-technology audits; real-user slow-network and low-memory checks |
| Safety and moderation | Authorization/RLS, reporting, anti-cheat review accuracy and appeal flow, age and consent enforcement, data protection |
| Reliability | Availability, restore tests, operational monitoring, secure updates, no loss of player progress, measured production capacity |
| Community | Real participation and queue liquidity; never misrepresent artificial traffic as human players |

Chess.com and Lichess have years of player activity, content, infrastructure, and moderation experience. Feature count alone does not establish parity. Measure the Academy against outcomes, not invented scores. Preserve the owner's prior decision to keep retired modes removed.

## Verification
The previous independent QA run on commit 61db808415dd57b4785f307e95ad7dec8f2f7546 completed successfully. This candidate adds contract tests and desktop/mobile browser checks on a separate branch. Its own CI and live regression status must be confirmed before any production deployment.

## v144 next competitive phase
- Dedicated on-device Stockfish 19 analysis in Study and Game Review: one to ten legal variations, configurable depth, opt-in larger Full network, cancellation and honest partial-depth state.
- Verified same-depth variation groups with unique root moves and replayable SAN. Save a selected variation into a private or currently editable study, or ask the coach about the candidate move.
- Direct position explorer from Game Review. No board assistance started in active online games.
- Roving keyboard focus on interactive chess boards, orientation-aware arrows, Home/End, native Enter/Space moves and visible focus. No new move dispatch path.
- Additional automated checks for keyboard play, real bundled Lite and Full engines, and isolated two-client rated play against ephemeral database rules. No claims about production server capacity from fixture timing.

### Repeatable competitive quality gates
Run `Competitive capacity and security` in GitHub Actions after changes to backend logic. The isolated 100/500/1,000-client fixture validates move and push completeness with the real rules validator; report timing distributions without treating loopback measurements as production SLAs. PostgreSQL 16 checks existing fair-play worker authorization and review flow, private reviewer access and chat moderation with synthetic records and a disposable database. Neither runs against production.

Local benchmark baseline on v144: 100/500/1,000 simulated clients, 700/3,500/7,000 confirmed stream updates respectively, zero errors; move acknowledgement p95 47.8/235.1/537.3 ms and p99 66.5/330.5/733.4 ms. Synchronized waves and an in-memory match store are not representative of real traffic. A 537 ms p95 at 1,000 clients does not meet a desirable blitz responsiveness target. Production latency, capacity and user availability need separately authorized, controlled evidence.

## v145 development gates
- Bounded canonical-history cache in the authenticated move validator. Each request still reads the database, checks the version and turn, and commits through the same authoritative RPC. No speculative moves survive validation. Full historical repetition information is retained; divergent or rewound history is replayed from the original start.
- Benchmark identical legal histories against the previous validator, and repeat isolated connection simulation. Neither benchmark guarantees production network latency.
- Game Review passes the complete played prefix to Stockfish, including custom PGN starts, validates exact-depth alternatives as legal, and refuses a missing, duplicate, mixed-depth or mismatched best move. Accuracy remains explicitly depth-dependent, not an Elo or skill estimate. Old cached review results are invalidated.

Local validator benchmark: 1,493 deterministic legal moves over 15 games; previous validation 9,571 ms total versus bounded-cache validation 271 ms total (35.28× faster in this isolated CPU test). This excludes authentication, database and transport; no claim of equivalent end-to-end speedup.

## v146 online recovery and connection quality
- Lock board input and live position writes after an ambiguous move/action, a failed snapshot or a network transition until a new authorized snapshot (or verified sealed stream update) confirms the position. Never automatically resend the mutation. Shorten HTTP move acknowledgement deadline to 5s; existing socket move deadline remains 2.8s. Server clocks remain authoritative.
- Local-only connection indicators (live stream, polling, offline, recovering, confirming) and latest successful measured snapshot/confirmed-move durations. No added probes or transmitted telemetry. Expire timings after 60 seconds and clear on identity or match changes. Text and ARIA accompany the color indicator.
- Recover after long tab suspension and BFCache restore. Test an actually committed move with dropped HTTP acknowledgement, rejected stale keyboard attempts, offline/online transition, premove, reload and confirmed checkmate against disposable PostgreSQL-compatible rules.

## v147 puzzle-bank integrity gates
- Verify each expansion pack's content-addressed SHA-256 prefix before the learner can use its rows. Retry once with a fresh HTTP cache after a checksum mismatch. Persistent corruption fails closed; existing offline/base practice remains available. No pack is downloaded just to display the catalog.
- Mandatory independent Python chess replay of every stored solution in the base and all 104 expansion packs; validate FEN, each UCI ply, mate-tag terminal positions, uniqueness and the historical core alias, along with file digests and JavaScript loader corruption/recovery tests. This is validation of stored legal lines, not proof that every non-mate tactic is uniquely best or that puzzle ratings are statistically calibrated.

## v148 resilient live controls and promotion
- Keep live match action buttons stable across unchanged fallback polls and moves that do not change draw-offer state. This preserves focus and pointer presses without changing server authorization or the canonical game version used when clicked.
- Label each legal promotion explicitly, focus the first choice, support cancellation and Escape, and restore focus to the destination square. Verify a real underpromotion, offer/decline/accept of a draw in an unrated game and unchanged Elo in the isolated two-client fixture.

## v149 infrastructure hardening (backend only; v148 web app unchanged)
- Owner approved Supabase Pro and the included Micro resize without additional compute charges. Zero active live games or recent waiting rooms at the pre-restart check. Project reported ACTIVE_HEALTHY after the restart and a SQL query verified connectivity, 24 MB database size and 256 MB shared buffers. Spend Cap was enabled in the dashboard; no extra project or paid add-on was purchased.
- Enabled leaked-password protection with owner approval, verified saved UI state and disappearance of the security advisory. Daily backup entry was visible; no restore or destructive test was attempted.
- Applied and verified ten narrow covering indexes on existing tables, totaling 88 kB at deployment. Foreign-key advisories fell from 14 to four. The four remaining are singleton tables or a recipient-unique key; avoid unnecessary duplicate indexes. New index usage will accumulate with actual traffic. No user records or privileges changed.
- Read-only private schema audit found zero direct anon/authenticated SELECT/INSERT/UPDATE/DELETE grants across 91 private Academy tables. Existing intentional security-definer functions remain under review and no blanket revocations or RLS policies were added. No health advisories remained. This is not a claim of penetration-test coverage or production capacity.
