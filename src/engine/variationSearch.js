// Share the site's queued Worker, visibility handling and mobile limits.
import '../../crownforge.js';
import {legalPosition} from '../../engine140.js';
import {analysisInfo, isMateFinish, verifyGroup} from './variations.js';

const clamp = (n, min, max, fallback) =>
  Number.isFinite(+n) ? Math.max(min, Math.min(max, Math.trunc(+n))) : fallback;
const stopped = () => new DOMException('Stopped', 'AbortError');
const unavailable = () => Error('Crownforge could not load or communicate. Reconnect and try again.');

/**
 * Analyze one FEN. UCI moves include the root move. Centipawns are relative
 * to the side to move. Mate has no centipawn equivalent, so scoreCp is null.
 * Optional contribute(result) receives the verified search for background
 * storage. Only supply it after the player chooses to share a position.
 * @returns {Promise<{bestMove: string|null, scoreCp: number|null, pv: string[]}>}
 */
export async function evaluatePosition(fen, {contribute, ...options} = {}) {
  const result = await searchLines(fen, {count: 1, ...options});
  // The compact API cannot mark a partial line as provisional.
  if (!result.complete) throw Error('Crownforge did not complete the requested depth.');
  if (contribute && !result.terminal) void submitEvaluation(result, contribute);
  return result.evaluation;
}

// Storage failures must never turn a completed search into a failed search.
export async function submitEvaluation(result, contribute) {
  if (!result.complete || result.timedOut || result.terminal || !result.lines?.length) return false;
  try { return await contribute(result); }
  catch { return false; }
}

// Rich API for the existing variation browser. Never pair a bestmove with a
// different PV or combine alternatives emitted at different depths.
export function searchLines(fen, options) {
  return runSearch(fen, options);
}

// Only the analysis board follows its quick evaluation with a timed mate
// search. Ten plies cover mate in five even when the defender moves first.
export async function searchBoardMate(fen, {count = 1, signal, workerFactory} = {}) {
  const options = {count, signal, workerFactory, timeout: 10000};
  // Try an equal-depth set first. The node limit selects ranked_variations
  // even with a single line. A focused search can then go deeper on busy boards.
  const ranked = await runSearch(fen, options, 'ranked');
  if (ranked.timedOut || ranked.terminal) return null;
  if (boardMate(ranked.lines[0])) return ranked;
  if (ranked.complete) return null;
  const best = await runSearch(fen, {...options, count: 1}, 'single');
  return !best.timedOut && boardMate(best.lines[0]) ? best : null;
}

function boardMate(line) {
  return isMateFinish(line) && Math.abs(line.value) <= 5;
}

async function runSearch(fen, {
  depth = 12, count = 3, full = false, review, signal, onProgress, timeout = 90000,
  workerFactory = url => globalThis.gmCrownforge.open(url)
} = {}, scan) {
  if (signal?.aborted) throw stopped();
  const position = legalPosition(fen);
  const canonical = position.fen();
  const target = scan ? 10 : globalThis.gmCrownforge.depth(clamp(depth, 1, 6, 4));
  const engine = 'Crownforge';
  const metadata = {fen: canonical, engine, requestedDepth: target};
  if (position.isGameOver()) {
    const mate = position.isCheckmate();
    return {
      ...metadata, depth: 0, lines: [], complete: true,
      terminal: mate ? 'Checkmate' : position.isStalemate() ? 'Stalemate' : 'Draw',
      evaluation: {bestMove: null, scoreCp: mate ? null : 0, pv: []}
    };
  }

  // The review comparison needs all roots at one depth, including the
  // played move. Replay the PGN prefix before sending it to the worker.
  // Normal variation searches keep their existing ten-line cap.
  const legal = position.moves().length;
  const total = review ? legal : Math.min(legal, clamp(count, 1, 10, 3));
  let root = 'position fen ' + canonical;
  if (review) {
    const {reviewRoot} = await import('../../review145.js?v=331');
    root = reviewRoot(review.initialFen, review.past, canonical);
    if (signal?.aborted) throw stopped();
  }
  const url = new URL('./uciWorker.js', import.meta.url);
  let worker;
  try {
    worker = workerFactory(url);
  } catch (error) {
    throw error?.name === 'AbortError' ? error : unavailable();
  }

  return new Promise((resolve, reject) => {
    const groups = new Map();
    let phase = 'uci', name = '', latest = 0;

    function verified(best) {
      for (const depth of [...groups.keys()].sort((a,b) => b - a)) {
        const group = groups.get(depth);
        if (group.size !== total || (best && group.get(1)?.pv[0] !== best)) continue;
        const rows = Array.from({length: total}, (_, i) => group.get(i + 1));
        const valid = verifyGroup(canonical, rows, total);
        if (!valid) continue;
        const top = valid.lines[0];
        return {
          ...metadata, ...valid, requestedLines: total, complete: depth >= target || (top.kind === 'mate' && top.value === 1),
          evaluation: {
            bestMove: top.pv[0], scoreCp: top.kind === 'cp' ? top.value : null,
            pv: [...top.pv]
          }
        };
      }
    }

    function finish(error, result) {
      if (phase === 'closed') return;
      phase = 'closed';
      clearTimeout(timer);
      signal?.removeEventListener('abort', stop);
      worker.onmessage = worker.onerror = worker.onmessageerror = null;
      // For pooled workers terminate() releases this request, even on abort.
      try { worker.terminate(); } catch {}
      if (error) reject(error);
      else resolve(result);
    }

    function send(command) {
      if (phase === 'closed') return;
      try { worker.postMessage(command); }
      catch (error) { finish(error?.name === 'AbortError' ? error : unavailable()); }
    }

    function collect(info) {
      if (!groups.has(info.depth)) groups.set(info.depth, new Map());
      const group = groups.get(info.depth);
      group.set(info.rank, info);
      if (group.size === total && info.depth > latest) {
        latest = info.depth;
        try { onProgress?.(latest, target); } catch {}
      }
      for (const depth of groups.keys()) if (depth < latest - 4) groups.delete(depth);
    }

    const stop = () => finish(stopped());
    const timer = setTimeout(() => {
      const partial = verified();
      if (partial) finish(null, {...partial, complete: false, timedOut: true});
      else finish(Error('Crownforge timed out before a complete set of lines was available.'));
    }, timeout);
    signal?.addEventListener('abort', stop, {once: true});
    if (signal?.aborted) return stop();
    worker.onerror = worker.onmessageerror = error =>
      finish(error?.name === 'AbortError' ? error : unavailable());
    worker.onmessage = ({data}) => {
      if (phase === 'closed') return;
      const line = String(data).trim();
      if (phase === 'uci') {
        if (line.startsWith('id name ')) name = line.slice(8);
        if (line === 'uciok') {
          if (name !== ('Crownforge WASM')) {
            return finish(Error('Unexpected Crownforge version. Reload the Academy.'));
          }
          phase = 'ready';
          send('setoption name MultiPV value ' + total);
          send('isready');
        }
        return;
      }
      if (phase === 'ready') {
        if (line === 'readyok') {
          phase = 'search';
          send(root);
          const limits = scan === 'ranked' ? ' movetime 700 nodes 8000000'
            : scan === 'single' ? ' movetime 2600 mate 5' : '';
          send('go depth ' + target + limits);
        }
        return;
      }
      const info = analysisInfo(line, total);
      if (info) collect(info);
      if (line.startsWith('bestmove ')) {
        const best = line.split(/\s+/)[1];
        const result = best && verified(best);
        if (!result) return finish(Error('No complete verified Crownforge variations. Try fewer lines or a lower depth.'));
        finish(null, result);
      }
    };
    send('uci');
  });
}
