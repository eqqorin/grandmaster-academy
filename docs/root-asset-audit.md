# Root assets without an HTML reference

Run `python3 tools/audit-root-assets.py` from the repository root to refresh this report. The scan covers all 77 tracked HTML pages and fragments, resolves relative URLs and base tags, and ignores query strings and fragments. Only root files are listed. For example, `assets/ground233.js` and `ground233.js` are different files.

The second pass follows literal URLs in scripts and styles, checks the build inputs and service worker, then looks for other filename mentions, including tests. Each row shows one reason to keep or investigate the file. A match may be a comment, and constructed URLs, external callers and old installed clients can escape this scan. Check deployed caches and old links before deleting files.

## CSS and JS

- **.css** · 72 of 118 lack a direct HTML reference
- **.js** · 140 of 210 lack a direct HTML reference

### No other literal found (2)

| Root file | Evidence |
| --- | --- |
| `weekly115.css` | Review before removal |
| `weekly115.js` | Keep for cached clients per the module header |

### Other mention (8)

| Root file | Evidence |
| --- | --- |
| `adult131.js` | tests/account131.mjs, tests/cache142.mjs |
| `lounge96.js` | tests/cache142.mjs, tests/sync130-99.mjs |
| `messages112.js` | tests/cache142.mjs, tests/dm-speed123.cjs |
| `sprint124.css` | tests/sprint124.cjs |
| `sprint124.js` | tests/sprint124.cjs, youtube106.js |
| `voice96.js` | tests/cache142.mjs, tests/upgrade.py |
| `youtube106.css` | tests/sprint124.cjs |
| `youtube106.js` | tests/sprint124.cjs |

### Worker or cache (4)

| Root file | Evidence |
| --- | --- |
| `positions113.js` | sw.js (manifest) |
| `share112.js` | sw.js (manifest) |
| `social113.js` | sw.js (manifest) |
| `worker118.js` | sw.js (importScripts) |

### Build input (65)

| Root file | Evidence |
| --- | --- |
| `academy.css` | styles122.mjs |
| `academy88.css` | styles122.mjs |
| `academy97.css` | styles122.mjs |
| `admin116.css` | styles122.mjs |
| `analytics115.css` | styles122.mjs |
| `apple129.css` | styles122.mjs |
| `challenge112.css` | styles122.mjs |
| `chat112.css` | styles122.mjs |
| `club117.css` | styles122.mjs |
| `coach124.css` | styles122.mjs |
| `coach80.css` | styles122.mjs |
| `coach84.css` | styles122.mjs |
| `coach99.css` | styles122.mjs |
| `competition123.css` | styles122.mjs |
| `custom-board119.css` | styles122.mjs |
| `custom-setup119.css` | styles122.mjs |
| `custom119.css` | styles122.mjs |
| `custom82.css` | styles122.mjs |
| `dna97.css` | styles122.mjs |
| `double97.css` | styles122.mjs |
| `duel113.css` | styles122.mjs |
| `experience85.css` | styles122.mjs |
| `fair126.css` | styles122.mjs |
| `finish92.css` | styles122.mjs |
| `ghost99.css` | styles122.mjs |
| `ground233.css` | package.json |
| `ground233.js` | package.json |
| `growth115.css` | styles122.mjs |
| `guest-auth291.js` | package.json |
| `health123.css` | styles122.mjs |
| `highlights123.css` | styles122.mjs |
| `home.css` | styles122.mjs |
| `home128.css` | styles122.mjs |
| `journey123.css` | styles122.mjs |
| `landing86.css` | styles122.mjs |
| `lobby-speed123.css` | styles122.mjs |
| `lobby.css` | styles122.mjs |
| `members81.css` | styles122.mjs |
| `members94.css` | styles122.mjs |
| `messages112.css` | styles122.mjs |
| `pgn123.css` | styles122.mjs |
| `play117.css` | styles122.mjs |
| `player113.css` | styles122.mjs |
| `portraits124.css` | styles122.mjs |
| `positions113.css` | styles122.mjs |
| `profiles124.css` | styles122.mjs |
| `push118.css` | styles122.mjs |
| `puzzle-log99.css` | styles122.mjs |
| `queue99.css` | styles122.mjs |
| `race99.css` | styles122.mjs |
| `reddit127.css` | styles122.mjs |
| `referral115.css` | styles122.mjs |
| `rewards115.css` | styles122.mjs |
| `rooms96.css` | styles122.mjs |
| `royal124.css` | styles122.mjs |
| `safety131.css` | styles122.mjs |
| `second97.css` | styles122.mjs |
| `server130.css` | styles122.mjs |
| `share112.css` | styles122.mjs |
| `showcase123.css` | styles122.mjs |
| `social113.css` | styles122.mjs |
| `titles123.css` | styles122.mjs |
| `training117.css` | styles122.mjs |
| `unread124.css` | styles122.mjs |
| `views.css` | styles122.mjs |

### Indirect URL (133)

| Root file | Evidence |
| --- | --- |
| `account.js` | club117.js |
| `activity.js` | community.js |
| `adaptive172.js` | arena.js |
| `admin116.js` | dashboard218.js |
| `admin240.js` | adminVideo228.js |
| `adminVideo228.js` | gallery.js |
| `age131.js` | account.js |
| `analysis144.js` | workspace140.js |
| `analytics115.js` | growth115.js |
| `analytics142.css` | workspace140.css |
| `analytics142.js` | workspace140.js |
| `archive142.js` | workspace140.js |
| `bindings218.js` | club117.js |
| `board-motion.js` | demo/demo.js |
| `books.js` | dashboard.js |
| `campaign-clock.js` | academy.js |
| `challenge112.js` | club117.js |
| `clocks.js` | competition123.js |
| `club346.js` | dashboard.js |
| `coach-focus153.js` | coach140.js |
| `coach124.js` | journey123.js |
| `coach140.css` | workspace140.css |
| `coach140.js` | workspace140.js |
| `comeback.js` | daily.js |
| `config.js` | custom119.js |
| `connection146.js` | online.js |
| `contact.js` | online.js |
| `courses.js` | academy.js |
| `cup348.js` | club346.js |
| `curriculum-bank142.js` | curriculum142.js |
| `curriculum142.css` | workspace140.css |
| `curriculum142.js` | workspace140.js |
| `custom-board119.js` | custom119.js |
| `custom-setup119.js` | custom119.js |
| `custom82.js` | players.js |
| `dashboard218.js` | gallery.js |
| `decision194.js` | workspace140.js |
| `desk.js` | boards.js |
| `devices246.js` | learning244.js |
| `dialogue142.js` | coach140.js |
| `discord-admin.js` | dashboard218.js |
| `duel113.js` | community.js |
| `engine140.js` | arena.js |
| `extra97.js` | academy.js |
| `fair-report186.js` | fair126.js |
| `first-mate291.js` | launch230.js |
| `friends266.js` | community.js |
| `games78.js` | dashboard.js |
| `growth240.js` | home268.js |
| `guess88.js` | entry.js |
| `guest227.js` | landing86.js |
| `handoff280.js` | dashboard.js |
| `health123.js` | analytics115.js |
| `history80.js` | dashboard.js |
| `inbox291.js` | dashboard218.js |
| `insights85.js` | experience85.js |
| `journal84.js` | personal84.js |
| `learn141.js` | workspace140.js |
| `lessons68.js` | hub.js |
| `library-data.js` | academy.js |
| `live-input.js` | arena.js |
| `live-stream.js` | online.js |
| `lobby.js` | competition123.js |
| `master-scores141.js` | masters141.js |
| `masters141.css` | workspace140.css |
| `masters141.js` | workspace140.js |
| `match-header-mh.js` | online.js |
| `match-history97.js` | boards.js |
| `members81.js` | account.js |
| `metrics200.js` | progress200.js |
| `move-coach.js` | arena.js |
| `multi-engine144.js` | review145.js |
| `my-positions143.js` | workspace140.js |
| `notebooks140.js` | workspace140.js |
| `opening-coach182.js` | coach140.js |
| `opening-guide142.js` | curriculum142.js |
| `opponent88.js` | players.js |
| `options240.js` | growth240.js |
| `pgn123.js` | boards.js |
| `plan240.js` | account.js |
| `player113.js` | community.js |
| `position-key143.js` | positions143.js |
| `positions143.js` | archive142.js |
| `posters.js` | daily.js |
| `practice-bot139.js` | arena.js |
| `practice-entry167.js` | arena.js |
| `practice-history177.js` | arena.js |
| `premove.js` | arena.js |
| `profile68.js` | hub.js |
| `profiles124.js` | players.js |
| `progress141.js` | learn141.js |
| `puzzle-analysis97.js` | previous97.js |
| `puzzle-flow97.js` | academy.js |
| `puzzle-log99.js` | academy.js |
| `queue99.js` | online.js |
| `read-deadline178.js` | online.js |
| `realms.js` | online.js |
| `recall258.js` | personal84.js |
| `repertoire.js` | academy.js |
| `report239.js` | learning244.js |
| `result117.js` | highlights123.js |
| `reti-line.js` | reti-practice.js |
| `reti-practice.js` | dashboard218.js |
| `review-sample195.js` | insights85.js |
| `review145.js` | review.js |
| `rewards115.js` | growth115.js |
| `royal124.js` | dashboard.js |
| `rush-practice187.js` | rush.js |
| `rush.js` | personal84.js |
| `scan.js` | boards.js |
| `score-lines.js` | online.js |
| `scout84.js` | personal84.js |
| `second97-core.js` | second97.js |
| `showcase123.js` | growth115.js |
| `signals125.js` | game-review/campaign.mjs |
| `social141.css` | workspace140.css |
| `social141.js` | workspace140.js |
| `speed196.js` | online.js |
| `state84.js` | coach99.js |
| `strategy141.js` | coach140.js |
| `studio-tree140.js` | workspace140.js |
| `studio140.css` | workspace140.css |
| `studio140.js` | boards.js |
| `sw.js` | academy.js |
| `sync140.js` | workspace140.js |
| `table.js` | boards.js |
| `tablebase-drill161.js` | archive142.js |
| `titles123.js` | growth115.js |
| `trainer.js` | review.js |
| `training.js` | arena.js |
| `training117.js` | club117.js |
| `ui68.js` | hub.js |
| `weekly142.js` | workspace140.js |
## Additional JavaScript modules and scripts

- **.mjs** · 30 of 32 lack a direct HTML reference
- **.cjs** · 1 of 1 lack a direct HTML reference

### Other mention (1)

| Root file | Evidence |
| --- | --- |
| `mailer265.mjs` | supabase/functions/academy-mail265/index.ts, tests/mailer265.mjs |

### Standalone tool or test (9)

| Root file | Evidence |
| --- | --- |
| `lichess-test.cjs` | Root entry point |
| `masters141.test.mjs` | Root entry point |
| `match-pgn.test.mjs` | Root entry point |
| `reconnect.test.mjs` | Root entry point |
| `review-story.test.mjs` | Root entry point |
| `studio140-dom.test.mjs` | Root entry point |
| `studio140.test.mjs` | Root entry point |
| `styles122.mjs` | Root entry point |
| `sync140-test.mjs` | Root entry point |

### Indirect URL (21)

| Root file | Evidence |
| --- | --- |
| `adaptive290.mjs` | week289.mjs |
| `campaigns265.mjs` | engage265.js |
| `comparison266.mjs` | review.js |
| `custom-rules119.mjs` | custom-setup119.js |
| `daily254.mjs` | personal84.js |
| `decisions264.mjs` | replay264.js |
| `drills264.mjs` | insights85.js |
| `fair-engine126.mjs` | fair126.js |
| `family263.mjs` | learning244.js |
| `grades266.mjs` | review.js |
| `habits264.mjs` | replay264.js |
| `league265.mjs` | engage265.js |
| `match-pgn.mjs` | match-replay.mjs |
| `match-replay.mjs` | online.js |
| `path264.mjs` | personal84.js |
| `retention265.mjs` | engage265.js |
| `review-story.mjs` | review.js |
| `skills264.mjs` | academy.js |
| `study243.mjs` | learning244.js |
| `vitals282.mjs` | analytics115.js |
| `weekly257.mjs` | personal84.js |
