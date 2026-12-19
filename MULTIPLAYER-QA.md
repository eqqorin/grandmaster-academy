# Grandmaster Academy v42.1 multiplayer verification

December 19, 2026 · Application f5b9f1093d1ba68524486a11c0b29cc10ae46dec · academy-public v3

**Partial pass.** The application and production records remain unchanged. No live games or test accounts were created.

## Results

| Area | Observed result |
|---|---|
| Invitations and seating | Friend link matched the room ID. Both players saw opposite colors. Friend games stayed casual. A rematch swapped colors. |
| Queue | Matching rated clocks paired. Different time controls stayed separate. Cancellation and expiration completed. Guests could not enter rated play in the rules test. |
| Clocks | With 180+2 and one simulated second elapsed, White had between 180 and 181 seconds after the move. Black retained 180. A simulated 181-second delay flagged White. |
| Turns and recovery | Illegal moves, stale versions and out-of-turn moves were rejected. A simulated socket closure scheduled a retry. Supplying the missed server snapshot rebuilt the same position on both clients. |
| Endings | Checkmate, timeout, resignation, draw offer, decline, agreement and threefold repetition passed. Replaying exported PGN reproduced checkmate. |
| Elo | A rated resignation from 200 each yielded 184 and 216. Repeating the request did not change them again. Unequal-rating mate and rated draw conserved the combined 400. Both clients showed opposite Elo signs for a simulated 16-point result. |
| Standings | Weekly leader had one win after one rated game. Daily standings counted three rated completions and three total points. Casual, expired and canceled games were excluded. |

## Scope and reproduction

Run node tests/multiplayer.mjs /absolute/path/to/rules.mjs using a trusted copy of the deployed academy-public v3 rules module. The two JavaScript contexts use the production board reconstruction and socket handlers with simulated transport and UI elements. The test supplies server snapshots directly. It does not measure connection quality or rendering on a phone.

The SQL run used seven synthetic game records in temporary PostgreSQL tables inside a rolled-back transaction. The SQL cases require a prepared fixture. Copy the application game, rating and save routines into pg_temp as play, finish and save_game, substitute temporary users and tables, omit external notifications and the shared matchmaking lock, and define check_case to raise when its condition is not true. The test does not use real user records. The SQL layer takes an adjudicated outcome from the edge layer. The two layers were tested separately.

## Remaining release checks

- Use two independent staging clients to test real invite delivery, websocket notifications, network loss, backgrounding, and clock display. Test concurrent seating and simultaneous results with actual transaction locks.
- Verify authenticated identity, guest persistence, and the Hall of Legends display through the full staging stack. The SQL rankings tested here are the game lobby rankings.
- Review the timeout rule. The inspected game routine always awards a win when the opponent flags. It does not distinguish positions in which the remaining side has only a king and cannot mate. No change was made to rating policy or historical results.
