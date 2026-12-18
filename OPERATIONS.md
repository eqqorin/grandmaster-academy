# Configuration and operations

## Cost and privacy boundary

The static build works with no third-party runtime requests. No advertising, payments, telemetry or subscription code is included. A local build costs no hosting fees. Before any approved deployment, check the owner's existing Pages entitlement and usage. [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) list a 1 GB site ceiling and a soft 100 GB monthly bandwidth limit. Pages restricts online business, commercial transactions and SaaS hosting. Verify eligibility for this educational use before launch. Never assume a change to repository visibility is authorized.

The [Supabase pricing page](https://supabase.com/pricing) listed Free at $0 with 500 MB database, 50,000 monthly active users, 5 GB egress and pausing after one week of inactivity when checked. Quotas are subject to change and capacity depends on snapshot size. [Default SMTP](https://supabase.com/docs/guides/auth/auth-smtp) limits mail to team addresses and currently two messages per hour. Public email codes require a configured sender. Verify an owner-controlled no-cost SMTP allowance, DNS authorization and quotas first. Leave cloud disabled if any cost or policy is uncertain. No paid fallback.

## Optional Supabase setup

1. Use a dedicated free project reserved for this app. The deletion RPC removes the entire project identity. Never install it in a project shared with other applications. In SQL Editor run schema.sql once as project administrator. Check that the only exposed table is academy_progress with RLS active. The anonymous role has no table access. Authenticated users can select only their own row and write only through the revision-checked function.
2. In Authentication enable Email and confirmations, disable unwanted providers and anonymous accounts, set the exact authorized site URL and keep short OTP expiry, resend and project rate limits. In Email Templates configure both Magic Link and Confirm signup with a code body such as `Your Grandmaster Academy sign-in code is {{ .Token }}. Do not share it.` Test existing and new users separately. Use team-only tests until custom SMTP is approved. Store SMTP secrets only in the Supabase dashboard. Review abuse controls before public registration.
3. In config.js set project to the HTTPS project origin without a trailing slash and publishable to the project's sb_publishable_ key from API Keys. Never use a database password, signing secret, service role or secret key. Increment the cacheName suffix in sw.js after every asset or configuration change. Test locally or in an approved isolated environment. Confirm that no private key appears in any client asset.
4. With two disposable test users, confirm user A cannot read or replace B’s data through the REST API. Verify anonymous calls fail, stale revision writes conflict and both sign-in and deletion work. Deletion requires a token issued in the preceding ten minutes. Confirm the user and progress row are removed. Check provider retention and backup policies. Review privacy disclosures, age eligibility and consent with the owner before opening registration.
5. For device migration export a local file first. Sign in on the original device and upload. On the second device export its local data, sign in to the same account, and restore. This is manual, whole-snapshot sync. A stale upload is rejected. Recheck the revision, keep both exports and choose which device copy to upload or restore. There is no automatic merge. A restore reloads the page, ending the in-memory session. The server caps snapshots at 1,000,000 bytes of JSONB text. Use local files for larger datasets. Avoid concurrent editing in multiple tabs.

## Deployment after explicit approval only

Keep main and existing Pages settings unchanged throughout review. Record the current production revision, site URL, Pages source, and a verified progress export. Close the release gates in RELEASE-CHECKLIST.md. Separately obtain owner authorization for merge and deployment.

Build a static artifact containing index.html, all root JS files, academy.css, app.webmanifest, assets/, LICENSES.md and stockfish-source.tar.gz. No transpilation. Exclude tests, SQL and release archives from the web root. Serve over HTTPS at a stable path with correct JS and MJS MIME types, short cache lifetimes for index and sw.js, and no rewriting of missing assets to HTML. Use a dedicated origin for account-enabled deployments since all same-origin apps share browser storage. Use a host supporting frame-ancestors 'none', nosniff and HSTS headers where available. Publish only the reviewed artifact through the approved Pages workflow or equivalent host. Never switch Pages to the development branch. Verify the deployed hash, manifest, worker scope, data, restore, legal moves and analysis. Close prior tabs and reopen to activate a waiting worker. On iPhone use Safari Share → Add to Home Screen. Confirm a cold start in airplane mode after the first cache install.

## Rollback

Stop uploads, export user data and database rows securely, then redeploy the recorded prior static artifact. For a worker-enabled previous version, give its worker a fresh version suffix. For the pre-worker beta serve the following temporary sw.js at the same scope alongside the beta. Keep it accessible while returning clients update.

```js
self.addEventListener('install', e => e.waitUntil(self.skipWaiting()))
self.addEventListener('activate', e => e.waitUntil((async () => {
  const prefix = 'gm-academy:' + self.registration.scope + ':'
  for (const k of await caches.keys()) if (k.startsWith(prefix)) await caches.delete(k)
  await self.registration.unregister()
})()))
```

Reopen twice and confirm the beta loads with the correct progress. Do not clear site data. Revert any earned theme to a beta style first. If cloud access must be stopped, revoke authenticated SELECT on public.academy_progress and EXECUTE on both RPCs in the project SQL editor, then disable new signups. Retain the schema and snapshots until an approved recovery plan exists. Never drop the database as part of static rollback.
