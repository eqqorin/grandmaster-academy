# Grandmaster Academy v1.1 — Online multiplayer

**Development branch.** See [the multiplayer guide](MULTIPLAYER.md) for private matches, verified accounts, ranked games, testing and launch requirements. The live site remains on v1.0 with Elo Simulator.

## v1.0 training foundation

No rating or title is promised. Independent of FIDE, Chess.com and Lichess.

## Try it locally

Use Node 24 for data tests and Python 3 for a local server. From the extracted folder run `python3 -m http.server 8000 --bind 127.0.0.1` and open http://127.0.0.1:8000/ . Opening index.html directly from disk will block modules and offline storage. No package installation, account or API key is needed to train.

Start with Courses for the guided path. Solve each lesson unaided to unlock the difficulty-specific 30-position exam. Puzzle lab adjusts its target after completed attempts. The estimate controls puzzle selection only. Use the practice button to test other continuations against Stockfish from the initial exercise position. Opening academy keeps the beta lessons. Opening catalog searches the full local dataset. Repertoire accepts one main line per entry and supports White and Black recall exams. Progress lists milestones and daily activity.

Use Study plan to copy and restore backup JSON or Account to save a file. Paste file contents into the backup box to restore. Keep backups private. Local progress belongs to this browser and origin. Export before switching domains, profiles or devices. Updates on the same origin reuse the seven beta records. A one-time migration credits earlier clean solves and completed assessments. One previous snapshot is kept under gm-recovery on restore. Older backups replace only included keys. Export a full copy first, since omitted records including new achievements remain on the device. To clear all local data, remove site data in the browser after exporting. Account deletion leaves device data intact.

## Release notes

The beta single file was separated into scripts for opening practice, arena, coaching, catalog, review, appearance, navigation and artwork. The new modules cover training, courses, repertoire and account management. Bundled dependencies replace remote scripts and the mutable catalog URL. The release includes 40 foundation lessons, 3,865 catalog lines, six introductory puzzles, 1,395 adaptive problems, 18 guided exercises, three practical exams and an offline app shell. The arena queen-mate starting position was corrected, promotion controls made visible, and the board now marks the last move. Game review uses selectable depths, principal variations and rule-based observations. Backups include appearance, interface mode, personal lines and new activity.

Read RELEASE-CHECKLIST.md for acceptance status, TESTING.md for evidence and limits, OPERATIONS.md for setup and rollback, and LICENSES.md for distribution terms. The multiplayer backend is restricted to development testing.

## Elo simulator update

In Practice arena select Elo simulator before or after making a move. Choose 400–2600 in 200-point steps. When the opponent is on move, change levels to compare responses from the same position. Choose a reply card to play it and highlight your suggested counter. Explore another reply samples a different candidate. Undo takes you back to reconsider your move. Selecting Black starts with a simulated White opening.

Stockfish searches up to ten candidates for at most depth 11 or roughly 2.5 seconds. The simulator samples by rank and evaluation loss, with stronger settings favoring top moves. These levels are illustrative and have no calibration against human ratings. Suggested counters come from the engine continuation and can vary by device. The original v1.0 ZIP predates this branch update.
