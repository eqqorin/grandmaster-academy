# Academy Socials

This Supabase Edge Function links new public Grandmaster Academy posts in the Discord channel #social-feed. The Academy website needs no browser scripts or Discord credentials. No website release is needed.

## How a link gets posted

| Source | Discovery | Filter |
| --- | --- | --- |
| YouTube | Worker reads the channel's public Atom feed every five minutes | Academy channel ID on the feed and on each video |
| TikTok | Hourly scheduled observer | Original public videos by @eqqorin |
| Facebook | Same hourly observer | Public posts, videos and reels by the Academy Page |
| Reddit | Same hourly observer | Public posts by the specified moderator in r/GrandmasterAcademy |

The observer requires access to the relevant public pages and the project SQL connection. Access challenges, hidden dates and private pages can delay or prevent discovery. A missed check can be recovered for up to 48 hours, subject to items still being visible in the feed. The public release timestamp must be later than activation. The observer confirms authorship, publication time and visibility. SQL checks the source, account identifier, timestamp and permalink. A Facebook reel URL alone cannot prove authorship.

Each distinct canonical link gets one queue row. Two platforms carrying the same video have different links. The worker verifies the webhook identity, name, server and channel before a delivery batch. It posts a fixed label with the link, disables all mention parsing, and saves the Discord message ID on confirmation. It sends up to three links per run. Discord rate limits postpone delivery. Ambiguous attempts are held for review to avoid double posting.

## Deploy to the Academy project

1. Use the Academy Supabase project with the existing academy schema, Vault, pg_net and pg_cron. The project URL, channel, server and account IDs in these files are specific to this deployment. Store the channel's incoming webhook URL only in Vault as `gma_social_discord_138`. Its name in Discord must be **Academy Socials**.
2. Run `link.sql` then `relay.sql` as the database owner. Keep the academy_feed schema private. The observer only needs the queries in the run instructions. Do not add website access.
3. From the repository root deploy with `supabase functions deploy academy-social-relay --no-verify-jwt` to the linked project. The worker uses the server runtime's SUPABASE_DB_URL and consumes a one-use 90-second database ticket. No credentials or posting arguments are accepted from callers.
4. Run `select academy_feed.wake(true)` and wait for the asynchronous check. Verify a fresh last_hook_check, worker_status of verified and a successful YouTube check. The check uses a Discord metadata request and sends no messages.
5. Run `activate.sql` to set the initial cutoff and schedule delivery. This preserves an existing cutoff. Separately configure one hourly observer with the instructions in `observer.md`. The deployed observer is called **Share Academy social posts**. Avoid creating a second copy.

## Checks and maintenance

Run `node --test discord.test.mjs` in this directory. All HTTP calls in that test are mocked. For the SQL fixtures use a disposable Supabase database with the roles and schemas above and PL/pgSQL assertions enabled. In one transaction run link.sql, relay.sql, link.test.sql and relay.test.sql, then roll back. The fixtures assume a fresh inactive feed and alter synthetic queue state.

Use these queries as the project owner to inspect status without retrieving credentials.

```sql
select active_since, last_worker, worker_status, last_hook_check from academy_feed.config;
select source, status, last_attempt, last_success, entries from academy_feed.checks;
select source, state, count(*) from academy_feed.jobs group by source, state;
select url, last_try from academy_feed.jobs where state='review';
```

Check the channel for the link before resolving a held delivery. Avoid automatically retrying a timeout. To stop the feed, pause the hourly observer, set active_since to null in the singleton configuration row, and run `select cron.unschedule('gma-social-138')`. A request already in progress can finish. Reactivating after clearing the cutoff will skip posts from the pause. If credentials change, replace the Vault value, then repeat the dry run.
