# Position analysis and training samples

Open a study, choose **Analyze position**, and select the sharing checkbox before starting a search. The checkbox is available to signed-in members and resets when the panel closes. Guests and unchecked searches stay local. The setting applies only to this panel. Quick Play, live games, bots, coaching and automatic Game Review do not contribute.

## Browser API

Call the adapter after checking that analysis is permitted. It uses the existing per-document Stockfish pool with its mobile limits, cancellation and visibility handling.

```js
import {evaluatePosition} from '/src/engine/engineAdapter.js';

const {bestMove, scoreCp, pv} = await evaluatePosition(fen, {depth: 12, signal});
```

- `bestMove` is a UCI move such as `e2e4`. The principal variation `pv` is an array of UCI moves starting with that move.
- `scoreCp` is signed from the side to move in the input position. A positive value favors that side. Mate scores use `null`. Terminal boards have no best move and an empty PV. Stalemate and drawn positions score zero.
- `searchLines(fen, options)` returns the same compact object under `evaluation`, plus the canonical FEN, verified alternatives, SAN, engine variant and actual depth. Only this richer API can display partial results. The compact API rejects incomplete searches.
- For a separate authorized caller that has obtained consent, pass `contribute: result => logEvaluation(result, access)` to `evaluatePosition`. Import `logEvaluation` from `/src/engine/evaluationLog.js` and supply the signed-in session's access function. The study panel checks permissions again after the search before submitting. The Worker never receives credentials.

## Storage and export

The migration uses the existing Academy account and request-limit functions. The authenticated `log_engine_evaluation` RPC accepts up to 30 requests per minute per member. The private table stores no account, study, game ID or free text. Exact duplicate samples collapse into one row. A missed upload leaves the local analysis usable. There is no offline retry queue.

From a privileged SQL connection, export a batch of centipawn labels with the following query. Replace the lower ID bound with the last exported ID for the next batch.

```sql
select id, fen, best_move, score_cp, pv, engine, depth, multi_pv
from academy.engine_evaluations
where id > 0 and score_cp is not null
order by id
limit 10000;
```

For forced mates, select `mate_in` and filter on `mate_in is not null`. A negative value means the side to move is getting mated. For White-relative labels, negate the score on Black-to-move positions.

The client replays every PV legally. The database checks field formats and limits, but it cannot prove the browser ran Stockfish. Before training, verify samples independently, separate engine variants and search depths, and split by board position to avoid train/test overlap.

## Verification

Run `node tests/analysis144.mjs --real` for both WASM builds and `node --test tests/cache142.mjs tests/review145.mjs` for offline caching and Game Review. Run `psql -f tests/engine-evaluations.sql` only in an empty disposable PostgreSQL 17 database. The fixture supplies synthetic roles and rolls back.
