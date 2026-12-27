# GM Academy QA suite

Run the commands below from tests/academy-qa. The browser projects and capacity checks are independent. Use only temporary, synthetic accounts for staging.

## Install

Use Node 22 or 24, npm, a stable Google Chrome installation, Playwright browser dependencies and the [Grafana k6 CLI](https://grafana.com/docs/k6/latest/set-up/install-k6/). Commands use Bash from this folder.

```bash
npm ci
npx playwright install webkit chromium
npm run typecheck
npx playwright test --list
npm run selftest
```

On a Linux test host missing browser libraries use Playwright's documented system dependencies. The self-test starts a short-lived listener on 127.0.0.1 port 18746, runs k6 against synthetic responses, tests a bad acknowledgement and validates the 500-VU schedule without executing it. It closes the listener at exit.

## Browser runs

```bash
# Read-only product workflows. Fresh context per test. No sign-in or save clicks.
npm run public -- --project=desktop-chrome --project=iphone-15-webkit
npm run public -- --project=android-touch
# With installed Edge, plus Playwright Firefox and desktop WebKit
npx playwright install firefox
EXTENDED=1 npm run public -- --project=desktop-firefox --project=desktop-webkit --project=desktop-edge
npx playwright show-report
```

The default target is https://gmacademy.app. Public mode permits same-origin GET and HEAD requests, blocks application writes, third-party calls and sockets, and disables service workers. Routing affects HTTP caching. Redirects and logs are reasons to keep write tests entirely on isolated infrastructure. Use a separate ordinary browser trace for warm caches, installed app startup, telemetry and service-worker behavior. Headless Chromium via `CHROMIUM_PATH=/absolute/path/to/chromium` is an explicit fallback for the two Chromium projects. It changes the tested binary. WebKit is an iPhone 15 profile with trusted taps. Pixel 7 emulation adds Chromium touch drag. Neither measures a phone's memory ceiling.

### Reproduce locally

Set `QA_SOURCE` to a trusted checkout with built assets, including the JS and WASM pair, for the revision under test. The offline router serves files from that directory in memory and has no remote fallback. An incomplete checkout may produce 404s. The component fixture pulls the member review section, uses the site's review controller, dependencies and real Lite engine, and supplies the minimal host elements, names and glyphs in `tests/offline.ts`. No authenticated shell, Supabase, installed app, real game, or live service is required.

```bash
export QA_SOURCE=/absolute/path/to/grandmaster-academy
npm run public
npm run module
npx playwright test -g 'landing vitals|Stockfish 19 Lite demo|@module' --repeat-each=5
unset QA_SOURCE
```

The HTML report includes JSON attachments for timing samples. Red performance tests are deliberate when a budget is exceeded. A missing timing entry is unmeasured. Keep traces, reports and snapshots private. They can contain page content. No retries are configured.

### Isolated member flows

Use a separate HTTPS test deployment whose config, CSP, OAuth links, mail sink, functions, Realtime and database all point at a disposable project. Disable external notifications in that environment. The guard rejects the production web origin and known production project ref. Validate the target independently before running. Use a private CI environment for credentials. Do not store real passwords, admin keys or personal data in the repository.

| Fixture | Required state |
|---|---|
| `QA_EMAIL` and `QA_PASSWORD` | Confirmed synthetic member, profile complete, no medals or active games |
| `QA_RETRY_EMAIL` and `QA_RETRY_PASSWORD` | Different clean member, no medals, for the dropped response test |
| `QA_A_EMAIL`, `QA_A_PASSWORD`, `QA_B_EMAIL`, `QA_B_PASSWORD` | Two unrelated test members. Only A has h5f7 and only B has e1e8. No elevated or delegated access |
| `QA_REVIEW_EMAIL` and `QA_REVIEW_PASSWORD` | Separate completed profile on defaults, one PV, no prior copy of this PGN, no live game |
| `QA_NEW_EMAIL` and `QA_HANDLE` | Optional new, unique test inbox and handle for supervised conversion |

Run one project at a time with reset fixtures, or suffix each variable with `_DESKTOP_CHROME`, `_IPHONE_15_WEBKIT` or `_ANDROID_TOUCH` for distinct players. Begin with an empty medal history for each claim run. The existing-member test exercises the actual login and age-13 handoff without a new email. A switched account replays the solved move. The optional new-member flow needs a person to follow the confirmation link from the private sink in the same headed tab, within three minutes. The test then uses the offered passwordless continuation and finishes the profile. Preserve the same-tab flow. No email codes are collected by this suite.

```bash
unset QA_SOURCE
export QA_SITE=https://qa.example.invalid
export QA_REF=replace_with_staging_project_ref
export QA_WRITES=isolated-fixtures
# Supply the listed QA variables through the test runner.
npm run stage -- --project=desktop-chrome
npm run stage -- --project=iphone-15-webkit
# Optional only when the private mail sink and same-tab handoff are available
QA_CONFIRM=mail-sink npx playwright test -g '@confirm' --project=desktop-chrome --headed
```

Use `npx playwright test -g 'age 12' --project=desktop-chrome` to run just the underage gate with the isolated deployment configured. Test age values are synthetic. For a true new-user trial, reset the disposable cohort or change accounts first. A cached review must never count as a new worker run.

## Database and load runs

Use **sql/01_contract.sql** first, then **02_plans.sql** on seeded test data. **03_alternative_schema.sql** only fits the separate, hypothetical table layout in the brief. For **04_window.sql**, collect before, plateau and recovery snapshots. **05_reconcile.sql** requires the run ID and test UUID. All five scripts use read-only transactions. A SQL Editor plan cannot establish RLS enforcement for an authenticated user.

k6 needs ordinary, pre-authorized, synthetic **member** fixtures from your staging test provisioning process. No real player sessions, login traffic, anonymous signup loop, refresh tokens, service keys or privileged client. Provide a short-lived access token per dedicated fixture, valid through the entire run with margin. Use a file outside the project matching `load/users.example.json`, permissions 0600, with the project ref and one, 100 or 500 unique members. Load no personal data. Each member must have a completed profile, initialized learning progress and access to the practice curriculum. The JSON template contains only invalid placeholders. A QA publishable key is required separately.

```bash
# QA_REF and QA_WRITES as above. Inject QA_PUBLISHABLE_KEY privately.
export QA_USERS=/absolute/private/path/to/users.private.json
export K6_NO_USAGE_REPORT=true
# Change RUN_ID on every attempt. Run one tier at a time, checking all thresholds and database headroom before proceeding.
PROFILE=smoke RUN_ID=qa-smoke01 k6 run load/academy.js
PROFILE=baseline RUN_ID=qa-base01 k6 run load/academy.js
PROFILE=load RUN_ID=qa-load01 k6 run --summary-export=hold-summary.json load/academy.js
# Optional separate Edge path. Requires the staging Origin to be allowed on staging.
REVIEW_PATH=edge PROFILE=smoke RUN_ID=qa-edge01 k6 run load/academy.js
```

Default is one VU. The profiles use a single generator and a single scenario. Avoid `--vus`, distributed execution and duration overrides. No k6 cloud uploads or HTTP debug mode. Send only aggregated timings to your private dashboards. Retire the fixture file, restore the staging snapshot and confirm that external integrations stayed idle.

