# Learning progress and family reports

Run `database/progress263.sql` as a single forward migration after the 244–246 database scripts, coach desk 255, recall cards 258 and the live clock rating service. Keep `gma_next` outside the exposed schemas and Realtime publication. The two authenticated entry points use the current account ID and verify the live session. An account switch invalidates a pending response.

Run `psql -X -v ON_ERROR_STOP=1 -f tests/custom119.sql` only in the empty, disposable CI database. It includes the existing rollback fixture and `tests/progress263.sql`. That fixture supplies the clock and recall columns missing from the earlier test database. Run the existing learning browser suite in Chromium and WebKit. Test real-device sync and optional adult access with isolated approved accounts before broad rollout.

## Review and practice

`progress263(op,args)` in learning244.js adds the active owner automatically. The browser dispatches `savedDecision264` after a matching review receipt, including outbox retries. The review operation verifies the exact saved game and feedback, then reserves a family for 48–168 hours after registration. A repeated registration for that game keeps its original key. Send excluded IDs when registering and use `expose` if an ordinary study mode displays a reserved family. If no unseen example remains, show ordinary practice. Never label that practice as a new test.

Use `start` before displaying a check and `hint` before any hint or reveal. Only the server scores the first submitted UCI move. A repeat response returns the original verdict. The skill label is a training suggestion from the client. Neither scores nor hints can establish fair play, change chess ratings or support competitive leaderboards.

Private XP begins disabled. Credit 5 for a new recorded lesson, 5 for a correct due recall and 10 for a clean check. Skip awards that would exceed 25 points per UTC day. The ledger survives opt-out to prevent duplicates. Never gate chess or lessons on points.

## Sharing

Existing dual-consent summaries and assignments continue through the Academy’s RPCs. Direct reads through the former linked-pupil helper are narrowed to a verified learner’s own records. Administrator policies remain separate. An approved adult must use MFA and an accepted link. Each learner grants monthly history separately for each link. Monthly results compare closed UTC months on demand and show the current month separately. They are generated from counts and a fixed narrative template. No external AI or email service receives student records.

Coach game reports require a separate 30-day grant per game. In Family and coaching, select Student, expand sharing and choose a game. The recipient can see a move list, date, side, result and training topic. PGN headers, private notes and opponent names are omitted. Revoke individual games or monthly history independently. Disconnecting removes link-bound permissions. Every request verifies access again. Previously rendered details close after 90 seconds, when hidden or on navigation.

Historical ratings begin with new increases in the authoritative pool game counter. Reports show at most twelve samples per pool from the last 90 days. No history is inferred from current totals. Skill suggestions use up to 120 recorded practice attempts from the same period. Repeated attempts count as practice. The coach reviews the recommendation and confirms the assignment manually.

## Seven-day application scorecard

Register each completed standard review with the confirmed learner side, including `skill: "unsupported"` when the review has no matching objective. Only set `analytics: true` with consent. The functional registration remains necessary for deduplication and scheduling regardless of consent. The first registration fixes eligibility before supply selection. Reclassifying the same game later cannot change the first decision.

The administrator calls `academy_outcomes264()` with an empty JSON object and an MFA-verified session. The response covers 28 complete UTC registration days, ending before the seven days needed for observation. Only opted-in registrations with an organic review in `gma_stats.fact` at the original save timestamp count. Unsynced reviews, missing analytics, administrators and beta participants are outside this measurement. The server suppresses all counts if either cohort has fewer than ten people. There are no per-student outputs or arbitrary filters.

Coverage divides supported first registrations by all first registrations. A learner whose first supported review comes later enters the eligible cohort on that later date. Availability counts checks reserved at registration and still available at opening. Divide available, attempted and clean by all eligible first registrations, including those without tasks or return visits. Attempts include assisted and incorrect responses. Clean credit requires an unaided first answer within hours 48 through 168, excluding the closing instant. Only show accuracy among attempts when at least ten people attempted. Registration starts when the server receives the request, which can be later than offline play.

## Release checks and incident response

Check duplicate events, session changes, access after revocation, stale permissions, disabled XP and monthly boundaries before widening. Monitor failures of both RPCs and verify clock writes, lesson saves and recall updates after applying the migration. Do not log PGNs, move arrays, session identifiers or private notes.

For a client rollback, restore the previous static bundle. Preserve progress rows and the narrower private-record policy. To suspend new access during an incident, revoke authenticated execution of the two new entry points through a reviewed corrective migration. If a write trigger affects a core flow, disable only the affected new trigger in that corrective migration. Reconcile missed events before enabling it again.
