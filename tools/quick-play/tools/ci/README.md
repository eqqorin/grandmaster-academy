# Disposable integration and load testing

Use an unprivileged Linux x64 runner with Node 24.12+, OpenSSL, the supported Playwright system dependencies and a file descriptor limit of at least 4096. This folder locks PostgreSQL 17.12 separately so a normal frontend build does not download the CI database. The installation script links only the test binary's own packaged libraries.

From the project root, with a separate LF checkout of GM Academy at `3c9c2e83216d5d85a494ca9880732cf4c9550cee`:

```sh
npm ci
npm ci --prefix tools/ci --ignore-scripts
node tools/ci/node_modules/@embedded-postgres/linux-x64/scripts/hydrate-symlinks.js
npx playwright install chromium webkit
npm run ci:staging -- /path/to/grandmaster-academy
```

No remote database connection, billing action or repository write is needed. The script builds in this package, reads the release checkout and removes the temporary overlay. The browser servers listen on loopback ports 4173 and 4174. The first tests the standalone product. The second is an isolated copy with a synthetic member, a local Quick Play service, PGlite, and an intercepted provider. Never expose that fixture publicly or publish its files. The provider response is simulated. No live email or OAuth exchange takes place.

## Individual database checks

```sh
npm run test:postgres
npm run test:load
```

Each command owns a new database directory, test-only CA, temporary generated identities and a TCP listener on 127.0.0.1. PostgreSQL runs with TLS, fsync and synchronous commit. The production driver uses a pool of eight connections, one reserved for the coordinator lock. Tests use a local fixture table for the auth.users foreign key. The scripts tear down the cluster and discard the data on exit.

The performance harness runs a dedicated Node process for simulated players. It accepts only the temporary server port allocated by the parent and the three fixed population sizes. Session creation, WebSocket connections, matchmaking, legal move processing, persistence and result receipts use the real application service. The players join in batches of 25. Play waits for every participant to see the target population. Each match plays the same 13-ply checkmate, one ply per second, staggered across games. Both sides must receive every prior move before the next move can start. Clocks rotate between the three presets. There are 650, 3,250 and 6,500 recipient samples per run.

The timer starts immediately before the player's WebSocket send and stops when the other simulated client receives the corresponding message. The last move includes both players' score writes before delivery. The harness checks sequence, exact move list, checkmate, outcome, both ratings, game IDs, result receipts, early disconnects and unclosed games. It separately records handshakes, pairing, receipt times, application loop delay and action scheduling delay. Percentiles use nearest rank. The report is written to `evidence/load.json`. It fails for incomplete games or incorrect results. A passing correctness test alone says nothing about meeting your latency budget.

The process uses local plain HTTP and WebSocket transport with a test-origin header, and direct TLS to the local Postgres fixture. It excludes internet routing, CDN, production proxy, hosted Supabase and its pooler, production Auth, client-side rendering and phone hardware. High counts here exercise the game service and database code only.
