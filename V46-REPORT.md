# Royal Sprint · v46 release candidate

Based on v45 commit 95203dda66378c6dc7495183b3f0b99ea56b9b31. No production schema or player data changes during development.

## Competition rules

- Open Royal Sprint from Campaign, Hall of Legends or All tools. Anyone can browse the standings. Ranked play requires a verified email and a public player name.
- Five shared, one-move checkmates per UTC day. The server picks the least recently used puzzles first and randomly orders ties. The first board request starts its 30-second clock. Opening the same slot on another device resumes the original attempt. A wrong answer, expiration or completion ends that slot. There are no ranked retries.
- Daily, Monday-to-Sunday UTC and lifetime rankings compare valid solves, then total elapsed milliseconds. Equal scores share rank. Percentile is the percentage of ranked entrants at or below that performance, including ties. The top 50 and the viewer's own rank are shown.
- A top-three daily finish with three or more valid solves earns a gold, silver or bronze frame after UTC rollover. The best historical frame appears automatically on the profile and sprint table. Frames are derived from retained results and confer no advantage.
- Practice progression, local times, XP and multiplayer Elo remain independent. No earlier times are imported.

## Evidence

- Generated 1,825 distinct synthetic positions in private scratch space. Independently replayed every answer using the bundled chess.js engine and checked that each position had one legal mating move. No solution data is in the public repository.
- Ran tests/sprint.sql in a rolled-back PostgreSQL transaction with temporary tables, test identities and the migration remapped to the temporary schema. Tested the same player reopening an attempt, immutable outcomes, misses, deadlines, suspicious times, player isolation, ranking periods, percentiles, awards, public flag display and restricted review access. Anonymous play, direct player reads of answers and direct score updates were denied by the tested grants.
- Node tests passed for the sprint UI with simulated transport, campaign clock, player profiles, spectator gallery, account synchronization, AI warm-ups, timeout positions, core chess rules, Stockfish and the offline cache manifest. The content validator passed 40 opening lessons, 18 courses, 1,395 practice puzzles and 3,865 openings.
- Real phone layout, concurrent clients on different networks and deployed authentication still need live verification. No hosted browser or load-test result is claimed.

## Deployment

After approval, generate a private bank with Node 24 using tools/generate-sprint.mjs and argument 1825. Redirect its SQL output outside the repository and verify with tests/sprint-bank.mjs using that private path. Apply supabase/migrations/202612190004_sprint.sql, then import the verified bank once using a privileged database connection. Confirm anonymous board access, restricted play and private tables before deploying the frontend. No new paid service is required. For a frontend rollback, restore v45 and retain the private competition records.

## Limits

Timing includes network latency. UTC midnight closes the prior day's event, even if fewer than 30 seconds have passed. Correct solves below 500 ms are excluded for review. The admin list shows the latest 25 flags and is read-only. A flag is not proof of misconduct. External engine use, shared answers and multiple accounts cannot be reliably excluded. The profile query and historical awards aggregate past scores, so monitor query duration as participation grows.
