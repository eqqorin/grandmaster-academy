# GM Academy · Quick Play 338

## Free board drills

Switchback uses completed Stockfish evaluations. Guest Game Review keeps up to three distinct decisions with a loss of at least 65 centipawns or an equivalent mate-score swing and an available engine reply. The member Decision Practice button uses the selected side’s reviewed mistakes with a verified reply. A different immediate mate also earns credit. Other legal alternatives are unscored until the reviewed line is matched. One Piece Apart has eight compositions with three playable steps each. Open it from Daily Puzzle or the Double Take header. Scores describe the current round only. Neither drill writes to accounts, ratings or the puzzle ledger.

Run `npm ci`, `npm run check`, `npm test` and `npm run build` here. Check `dist/quick/home.js` and `dist/quick/drills338.js` against the shipped copies in `../../quick/`. The member launchers live in `../../trainer.js` and `../../double97.js` outside this package. The browser matrix runs `../../tests/drills338.cjs` against the distributed files. The module is cached on demand. To roll back, revert the static release including the cache and vitals build numbers. The existing Quick Play 337 service and schema stay unchanged.

## Hosted release

The published site uses the static overlay at the repository root. The existing member app loads through `academy-shell.html`. Guest Quick Play runs on Supabase. Use the SQL migration `../../supabase/migrations/20261227040000_quick_play_337.sql` and deploy the complete `../../supabase/functions/academy-quick337` function with its own request verification. Deploy the service before publishing the static overlay. Do not install the alternative Node schema in the hosted project.

The handler checks the guest proof on every game request. Transfers and saved game reads also require an authenticated, confirmed member with a completed profile. The browser uses IndexedDB for the short-lived guest proof and local storage for the public seat ID and recent history. Same-origin code can access browser storage. Never log requests, proofs or access tokens. Realtime broadcasts carry only a refresh signal. Only the backend can call the transactional game function. Unclaimed records expire automatically. Roll back the static release first and preserve guest and imported records.

Edit the homepage in `src/index.html.in` and its TypeScript and Tailwind sources. Run `npm ci`, then `npm run ci:staging -- /path/to/clean-335` against the pinned checkout. The Edge integration uses disposable PostgreSQL with stubbed provider services. To regenerate the static files, run `npm run build` followed by `node tools/stage.mjs /path/to/clean-335 /tmp/fresh-overlay` and copy the resulting overlay to the repository root. Review changes against the current host before publishing.

## Standalone Node alternative and original 1.1 notes

The following deployment and benchmark notes describe the standalone Node service only.

This package is a source implementation for GM Academy release 335, reviewed against commit `3c9c2e83216d5d85a494ca9880732cf4c9550cee`. It includes a working two-player service. The build creates a self-contained guest site for local testing. A separate command prepares the changes for a copy of the existing Academy. No production credentials, hosted account data or remote write scripts ship in this archive.

## Run locally

Use Node 24.12+ and npm from the unpacked project folder.

```sh
npm ci
npm run check
npm run dev
```

Open [the local homepage](http://127.0.0.1:4173/) in two separate browser profiles. Use the numeric loopback address. A normal and a private window work. Two tabs in the same profile share a seat and cannot play each other.

Choose 10+0 in one window and accept the challenge in the other. Alternatively, leave the first player waiting for 12 seconds and choose Stockfish 19. The local server runs PostgreSQL through PGlite in memory. To keep games across local restarts, set `QUICK_LOCAL_DB=.local-db` before starting it. The development site shows an explanation at the account links, avoiding credential collection. The integrated build uses Academy's real email and Google flows. Some secondary study, legal and demo links in local mode go to the public site.

## Where to edit

| File | Responsibility |
| --- | --- |
| `src/index.html.in`, `src/styles.css`, `src/icons.mjs` | Semantic three-section homepage, navbar, inline icon templates, responsive Tailwind CSS and board styles |
| `src/home.ts`, `src/board.ts` | Lobby, clock controls, accessible board, promotions, move validation, tabs and post-game actions |
| `src/engine.ts`, `src/rules.ts` | Single on-demand Stockfish 19 Lite worker, PGN analysis, replay, clocks and daily problems |
| `src/guestSession.ts`, `src/member.ts` | Guest ID, recent results, signup intent, retryable import and the signed-in history view |
| `server/main.ts`, `server/arena.ts` | WebSocket seats, challenges, clocks, disconnects, legal moves, game endings and private API |
| `server/identity.ts`, `server/db.ts`, `db/setup.sql`, `db/finish.sql` | Supabase user validation, Academy membership, owner binding and private game records |
| `tools/routes.mjs`, `tools/stage.mjs` | Off-home content and version-checked integration with the existing site |

The HTML source has icon slots. Run the build before serving it. The Tailwind compiler and esbuild run locally. The page does not load a CSS CDN, third-party fonts or an engine at startup.

## Product behavior

- The primary action queues casual 10+0. Each time button can create or accept an open challenge. The pill counts distinct guest sessions connected to this Quick Play lobby, including the visitor. It does not represent the entire member service. Guests have no chat. Member matchmaking and ranked ladders remain independent.
- The initial board is a two-sided warm-up after 1.e4 e5 2.Nf3 Nc6. Each live game starts at the normal initial position. A returning player is restored to the active seat. The server adjudicates clocks, increments, legal moves, resignation, checkmate and chess.js draw conditions. A timeout against a bare king is a draw. There is no separate draw-offer feature in this pool.
- Tap or drag a piece. Arrow keys move focus, Enter or Space selects a square, and Escape clears selection. Use Home and End for the edges of a rank. On a screen narrower than 352 CSS pixels the board can pan via the file controls, preserving 44-pixel squares.
- Seven original mate-in-one positions rotate at midnight UTC. The server verifies the daily mating move. A guest who loses connectivity can keep the solved board open to retry once per reconnect on the same day and guest session. A page change discards an unsent solution. This starter set repeats weekly and is independent of Academy's longer member puzzle catalog.
- Review accepts PGN with up to 600 plies. The depth-eight scan identifies the largest estimated evaluation loss. Comeback selects a decision by the losing side and starts practice from there. This is a fast preview. The member review remains available. Bot practice is local and unrated. A finished practice game can be reviewed while the page is open.
- Guest ratings start at 1000 per clock with an Elo step of 24. The server awards Daily mate, Quick Play win, Live checkmate and Ten games. A signup saves these casual records under the verified account. Existing member ratings and the six earned Academy Honors remain unchanged. Several sessions are preserved separately in the same member history, with a union of medals.
- The browser keeps a public random ID, up to 30 recent human games, medals and provisional ratings. A separate HTTP-only, same-site cookie proves possession. Editing local results cannot change the authoritative games. Clearing browser data before signup can make an unclaimed session unrecoverable.
- Guest rows expire seven days after creation, extended to allow at least one day after the latest finish. The server runs hourly cleanup and protects active matches. Local storage expiry is evaluated on access. The cookie has an eight-day lifetime. Claimed sessions follow the owner through a foreign key to Supabase Auth, with deletion cascading to these rows.
- Join free starts a one-hour handoff in the same browser profile. Existing signs of an age restriction suppress save invitations. Academy's form checks the age locally. New profiles require the existing 13+ attestation. The server fetches the confirmed, nonanonymous user from Supabase and checks the Academy membership RPC for a verified profile with a handle. It does not verify a date of birth independently. A sign-in to an existing account uses an explicit import button in My Account. A failed import stays bound to the same account for a day and can be retried. A lost acknowledgment can be retried without creating duplicate records. Account access tokens are passed only for the authenticated API calls.

## Integrate with a staged copy of GM Academy

1. Generate the frontend and a separate overlay. Use a clean LF checkout of the release above. The second path must be new and outside the checkout.

```sh
npm run build
node tools/stage.mjs /path/to/academy-335 /path/to/new-overlay
```

2. Review the output. Apply the overlay to a disposable copy of the checkout. The generator checks nine SHA-256 preimages in `tools/base.json` and refuses mismatches. If the host changed, inspect the new auth, worker and markup first. Keep the actual `/programs/` and three existing curriculum routes. The overlay adds the 30-day roadmap to `/curriculum/`, plus the six Honors and FAQs to `/about/`. Do not copy the standalone development site over the Academy.
3. The public root loads a small dispatcher. Member visits, invites and account callbacks go through `academy-shell.html`, which restores the original URL before the Academy scripts run. This preserves the existing auth callback path, profile setup and member routing. A hook after profile setup loads the optional history view next to the account sync controls. The worker cache has a separate version for the new shell. Bump that version for future changes and serve `sw.js` with revalidation. Keep `academy-shell.html` routable without a redirect that drops callback parameters. Apply the site's normal staging CI and verify both fresh and already-installed clients.
4. For managed integration with Academy’s schema and auth configuration, apply `db/setup.sql` once and then `db/finish.sql` as a schema administrator. For an existing 1.0 schema, apply **only** `db/finish.sql` before starting 1.1. The service checks for this function at startup. Use the disposable CI database below for local qualification. Provision a dedicated inheriting login through your secret-management workflow and grant it membership in `gma_quick_service`. Keep `gma_quick` out of exposed API schemas. Do not give this login admin rights. The service uses a private PostgreSQL connection and a Supabase publishable key. Use the same Supabase project for both and retain the existing `academy_membership` and `academy_first_profile` RPCs. Configure TLS verification with the project CA when required.
5. Supply the server variables in `.env.example` through the host. Use a direct PostgreSQL connection or session pooler. A session advisory lock prevents parallel matchmaking coordinators. Use **one** long-running instance with WebSocket support and at least eight available database connections. Do not use transaction pooling. A restart restores active games from checkpoints. Open queue tickets are transient. Clocks continue during disconnects and downtime.
6. Run `npm ci --omit=dev` and `npm start` on the backend host with `NODE_ENV=production`. Serve the frontend from the integrated static copy. Route only `/quick/session`, `/quick/claim`, `/quick/library` and `/quick/live` to Node under the same HTTPS origin. See `tools/proxy.conf`. Enforce request and connection limits at the edge. Disable caching and request-body, token and cookie logging on those four paths. A static-only host needs an additional WebSocket backend and routing layer.
7. Serve the JS, CSS, fonts and WebAssembly files in `/quick/` from the same origin. For the guest page, allow self-hosted scripts, WebAssembly compilation, workers, same-origin connections and the site's WSS endpoint. The local server demonstrates the guest page headers. Keep the existing Academy CSP on the legacy shell. Verify engine startup and auth callbacks under the final response headers.
8. Confirm the product's privacy notice and guest retention policy before exposing this flow to children. The implementation relies on a self-reported age for account eligibility. Review actual consent, retention and disclosure requirements for the markets served.

## Verification

```sh
npm run check
npm test
npm run build
npx playwright install chromium webkit
npm run test:ui
```

The optional host tests use the pinned checkout and the generated overlay. The age and profile cases use synthetic provider responses. Separate tests run the staged service worker on loopback, switch versions, simulate outages and restore the prior version. The fixture server is for CI only.

```sh
ACADEMY_SOURCE=/path/to/academy-335 ACADEMY_OVERLAY=/path/to/new-overlay npm run test:ui
```

To run the combined release check on an unprivileged Linux x64 runner, follow [the disposable CI setup](tools/ci/README.md). It includes a temporary PostgreSQL 17 cluster and a local performance harness for 100, 500 and 1,000 simulated players. No hosted project is needed. The archived benchmark results are in `evidence/`. Fresh runs write `evidence/load.json`.

Set `CHROMIUM_PATH` or `WEBKIT_PATH` to use an installed Playwright-compatible executable. Before publishing, also test signup and verification through email and Google in an authorized test environment, a real member profile, mixed-cache upgrades, physical touch devices, and traffic representative of your target player count. See `VERIFICATION.md` for the scope of the included evidence.

## Rollback

Drain the guest queue, let active games finish and stop admitting new games. Restore the previous static release and worker with a fresh cache version. Keep the private schema and data for any pending saves. The separate `db/rollback.sql` removes the service schema and its data permanently. Use it only for an intentional teardown after backup and removal of dependent grants.

## Licenses

Project code is under GPL-3.0-only, consistent with the Academy repository. The build sources Stockfish.js 19.0.2 Lite single-threaded from npm and copies the engine license and source pointers. The upstream source is [Stockfish.js](https://github.com/nmrugg/stockfish.js/tree/v19.0.2). Keep corresponding engine sources and build instructions available alongside distributed binaries. The build also copies chess.js and DM Sans and Newsreader font licenses into the static assets. This source archive does not redistribute engine binaries.
