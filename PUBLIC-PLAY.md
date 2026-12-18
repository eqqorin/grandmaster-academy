# Public play

Guest users can join the unrated queue or play by private invitation. Automatic matching pairs two people on the same clock. There is no bot fallback. The public leaderboard displays up to 25 rated players. Verified accounts with a username are required for rated games. The academy-public function keeps existing guest keys compatible. Leave academy-guest running for earlier clients.

Email registration is enabled for delivery testing. Use https://eqqorin.github.io/grandmaster-academy/?account=1 to open the form. Default Supabase email is restricted to team addresses. Recovery codes require the Magic Link template below.

## Google and Apple

In Supabase Authentication → Providers, configure each provider separately. The website checks public Auth settings when Account opens and displays only enabled providers. Allow the exact redirect https://eqqorin.github.io/grandmaster-academy/ in Supabase. Both providers return to https://oernkxmknkwxsiibtqbn.supabase.co/auth/v1/callback before Supabase returns to the site.

- Google Cloud Console → Google Auth Platform → Clients. Create a web application client with the callback above as its authorized redirect URI. Configure consent and test users. Put the client ID and secret in Supabase Google settings and enable Google.
- Apple Developer → Identifiers. Use a Sign in with Apple enabled primary App ID and Services ID. Configure web authentication with domain oernkxmknkwxsiibtqbn.supabase.co and the callback above. Generate the Apple client secret with your team ID, key ID and signing key. Enter the Services ID and client secret in Supabase Apple settings. Renew the secret before expiry. Use an existing eligible membership only.
- Keep all private keys outside the website and repository. Verify both flows with real provider accounts before announcing availability.

## Authentication setup

1. In Supabase Authentication → URL Configuration set Site URL to https://eqqorin.github.io/grandmaster-academy/ and allow only trusted redirect destinations. Enable email and password and require confirmation.
2. In Authentication → Emails → SMTP Settings enable a verified free sender. Enter its sender address, sender name, SMTP host, port, username and password in the dashboard only. Verify the sender domain with the provider. Keep rate limits within the free allowance. Do not publish credentials. See https://supabase.com/docs/guides/auth/auth-smtp .
3. In Email Templates use a confirmation link ({{ .ConfirmationURL }}) and a numeric code ({{ .Token }}) for Confirm signup. Use {{ .Token }} in Magic Link. Test both from an address outside the organization. Confirm sign-in with the code and change the password under Account. Sign out and verify the new password.
4. Confirm schema.sql and migrations 001–005 are installed. Do not repeat them on the existing project. From a linked Supabase CLI checkout, deploy only after release approval with `supabase functions deploy academy-public --no-verify-jwt`. The handler validates supplied tokens via Auth and independently enforces guest access. Keep the service role in Supabase. Do not deploy academy-play-dev as a replacement.
5. Before publication, test the function and live Auth with isolated test users on a staging origin. Set the exact allowed origin in the handler for that environment. Check quotas, account deletion, abuse monitoring and concurrent games. Copy the changed static files only after approval. Roll back the website by reverting the publishing commit and restoring the guest service worker with a fresh cache version. Preserve the database.

## Physical iPhone Safari acceptance

Record the model, iOS version, network and result of each check. Use normal Safari and a second device with another account.

- Register, confirm email, sign in and save unique public usernames. Test email codes and password recovery. Verify local progress remains after signing out.
- Pair on the same time control in casual mode. Tap moves, rotate, switch apps, resume and refresh. Sign in again after refresh. Verify the clock remains authoritative and no controls overlap.
- Repeat in ranked mode. Confirm both ratings change once after resignation. Check daily, weekly and all-time standings from a guest browser. Confirm no email is displayed.
- Test guest invitations, reconnect, cancellation, queue expiry and game review. Verify the previous installed PWA refreshes after closing all tabs.
