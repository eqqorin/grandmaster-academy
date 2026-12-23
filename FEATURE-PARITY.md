# Grandmaster Academy feature-parity backlog
Updated December 22, 2026 (Pacific). This is a working product audit, not a promise of complete parity or a measured platform rating.
 
## Scope
- Match useful chess functionality, not a proprietary interface, assets, wording, branding, or code. Maintain the original Match Desk interface and respect licenses/attribution for public datasets.
- No subscription, paywall, advertising, fake players, or fabricated activity.
- Russell has explicitly deferred clubs and tournaments. Keep arena/Swiss competitions, clubs, leagues, team competition, and similar tournament/community management out for now. Keep existing live spectating.
- Every release must pass all applicable contract, database, security, chess-rules, desktop Chromium, mobile WebKit and game-mode checks before publishing. Verify the deployed version. Real-device QA, human retention, infrastructure capacity and availability require separate measurements.

## Eight-phase product program (approved design direction: Match Desk)
Release gates are independent. A phase is not finished until its acceptance checks pass on the approved responsive shell, it is published, and the production version is verified.

| Phase | Required capabilities | Acceptance evidence |
|---|---|---|
| 1. Design system | Graphite/blue visual tokens, light mode, horizontal desktop bar, five mobile shortcuts, accessible match room, original pieces and board preferences | Chromium and WebKit layout tests from 320px through desktop, screenshots and no navigation/gameplay regressions |
| 2. Gameplay parity | Stable rated/casual/daily/friend games, premoves, clock/recovery, variants added individually, validated ranked puzzle modes | Disposable server authority, two-client touch and desktop, replay and promotion, draws, reconnect, real production smoke test |
| 3. Personal coaching | Evidence-linked recurring weaknesses, current sample size and confidence, coaching memory tied to signed-in player data | Tested repeated vs isolated mistakes, private account isolation, correct positions/lines, safe graceful fallback |
| 4. Decision Lab | Pre-move identification of threats and candidate explanations, unseen mastery checks, branch analysis for completed games | Legal-position validation, engine-grounded feedback, unseen vs recalled results distinguished, disabled in live rated play |
| 5. Opening and sparring | Personal repertoire gaps, opponent responses, calibrated bot styles, practice tagged by opening and skill | Legal transpositions, repeatable evaluation of opponent style, clearly labeled practice bots, no rated-score contamination |
| 6. Curriculum and progress | Original structured curriculum, spaced practice, current ability and target goals, trustworthy progress reports | Separate retention/transfer tests, honest sample sizes, no fabricated improvement, sync and reset tests |
| 7. Creators and organic growth | Safe original shareable challenges, lesson creation, publishing permissions, share links/metadata and moderation/reporting | Private drafts protected, opt-in sharing, abuse controls, mobile and desktop flows, attribution and license checks |
| 8. Quality and scalability | Accessibility, offline resilience, performance, load budgets, real retention | Real-device coverage, isolated load benchmark with p95/p99, security regression, live smoke checks and observed metrics |

Clubs and tournaments remain excluded. Do not add paid features, advertising, fabricated activity, or another standalone navigation category without approval. Maintain original design and avoid copying competitor assets. The program is iterative; test results are reported as observed, not a blanket score.

## Verified existing foundation
The codebase contains standard rated and casual matchmaking, multiple speed pools and custom clocks, daily correspondence, private friend matches, rematches, clock authority, basic premoves, practice bots, guided play, local Three-check and King of the Hill, puzzle training and ranked Rush, daily challenges, puzzle duels, Guess the Elo, game review, PGN import/export, board editor, Stockfish 19 Lite/Full multi-line analysis, seven-piece tablebase integration, opening repertoire/explorer and a 120,000-game archive, collaborative study editor, lessons, coach, statistics, account profiles, messaging/lobby chat, live public games, PWA and theme settings. Availability of each capability in all production situations still needs QA; this list does not mean equivalent depth to mature competitors.

## Priority backlog (missing or materially behind)

### 1. Game platform
- [ ] Short/long real-world matchmaking time by pool, region, rating and device; reliable queue recovery and regional latency evidence.
- [ ] Full end-to-end clock/premove regressions under jitter, missed acknowledgements, network loss, simultaneous draws, timeout and reconnection.
- [ ] Conditional correspondence move sequences, game vacation/clock behavior with an explicit transparent policy, daily game management.
- [ ] Rated/casual online Chess960, Three-check, King of the Hill and other supported variant rule engines; implement incrementally with validated rules, server authority and independent ratings. Currently only two local practice variants were verified. Atomic, Antichess, Horde, Crazyhouse and Racing Kings need their own rules and tests. Four-player and Bughouse are separate multi-seat architecture projects, not simple theme changes.
- [ ] Improved bots: original personalities, rating calibration, strength ramp, varied defenses, and clearly labeled bots.
- [ ] Connected physical board/accessibility client API only after fair-play authorization design, authentication, rate limits and privacy testing.

### 2. Training
- [ ] Broader licensed puzzle corpus with continuously refreshed themed and rating-filtered sets; add mistakes/revisit, adaptive variety and analysis pathways without repeating positions.
- [ ] Competitive puzzle sprint/streak/duel formats with server-only score validation, replay-safe deadlines, fairness and reconnect.
- [ ] Additional original interactive opening/middlegame/endgame lessons across rating bands, reviewed for chess correctness; more exercises and mastery validation.
- [ ] More original lesson authoring and teacher/student classroom flows, permissions, and progress feedback if desired; no paid marketplace.
- [ ] Coach: recurring patterns, evidence confidence, precise move explanations, individualized plans, spaced repetition, tracked learning progress, and clear limits on unverified recommendations.

### 3. Study and analysis
- [ ] Faster position analysis and explicit root-score comparison, reanalysis from a variation, evaluation graphs and move classifications that remain grounded in engine data.
- [ ] Larger licensed master and community archive, filters, personal opening statistics, opponent opening preparation respecting privacy, deeper transposition searches and coverage.
- [ ] Robust multi-game PGN import, export and annotation compatibility; import sizes, corrupt files, variations, comments and NAGs tested.
- [ ] Study permissions, live collaborative presence/editing, autosave recovery/conflict resolution, searchable shared studies, cloning and offline resilience.
- [ ] Cloud/server analysis and shared evaluation-cache feasibility without introducing an expensive dependency or paywall; local analysis already exists. Seven-piece tablebase integration exists; improve resilience rather than copy data.

### 4. Interface, access and devices
- [ ] Complete physical iOS/Android/desktop testing, tablet/landscape and low-memory behavior, installation and update recovery, voice/sound and notifications.
- [ ] Keyboard and screen-reader coverage for all modes; touch drag thresholds, safe areas, focus, contrast, reduced motion, large text, color alternatives, and board orientation.
- [ ] Regional language quality including right-to-left layouts; translate original training and accessibility text.
- [ ] Native-store app feasibility, signing/maintenance costs and user approval separately; the site is already a PWA. No app-store fee or third-party service purchase is authorized by this roadmap.

### 5. Trust, capacity and growth
- [ ] Independent security and fair-play adversarial tests, report deduplication/privacy, evidence quality, moderator review, appeal and false-positive monitoring. No automatically issued penalties without an approved policy.
- [ ] Synthetic isolated concurrency scenarios followed by authorized staging load tests, p95/p99 latency/error-rate budgets, regional/realtime load and database monitoring. Never stress production without a separate safe test plan.
- [ ] Opt-in onboarding, friend discovery, public player directories, live spectating filters, privacy-respecting chat moderation and report/block tools.
- [ ] Return-player cohorts, first-session completion, reachability and retention; use real observed metrics, not counts invented by the software.
- [ ] Support, status/incident communication, recovery/export/deletion, abuse escalation, storage lifecycle, and privacy checks.

## Roadmap source references
- https://lichess.org/features
- https://support.chess.com/en/articles/8562418-what-does-each-level-of-premium-membership-get-me
- https://support.chess.com/en/articles/8615183-what-is-the-game-explorer
- https://support.chess.com/en/articles/8724749-what-is-practice-on-chess-com
- https://support.chess.com/en/articles/10877257-how-do-i-play-against-the-coach

The backlog is staged; a checked item requires a tested, deployed implementation or a documented verified existing equivalent. 10/10 is a goal, not a consequence of merging code.
