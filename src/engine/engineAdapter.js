import '../../gm-stockfish.js';
import { Chess } from '../../assets/chess.mjs';

import {legalPosition} from '../../engine140.js';
import {analysisInfo, verifyGroup} from './variations.js';

export const GMA = 'gma-engine-v0.4';
export const STOCKFISH = 'stockfish';
const SF_FILE = new URL('../../assets/sf19/stockfish-19-lite-single.js', import.meta.url);
const UCI = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
let selected;
let worker;
let nextId = 0;
const pending = new Map();

function shutdown(reason) {
  worker?.terminate();
  worker = selected = undefined;
  for (const task of pending.values()) task.finish(reason);
}

export function terminate() {
  shutdown(new DOMException('Engine terminated', 'AbortError'));
}

// A single cancellation path also settles requests waiting for worker startup.
function request(timeout, start) {
  if (pending.size >= 8) return Promise.reject(new Error('Engine queue is full'));
  return new Promise((resolve, reject) => {
    const id = ++nextId;
    let cleanup;
    const timer = setTimeout(() => shutdown(new Error('Engine timed out')), timeout);
    function finish(error, result) {
      if (!pending.delete(id)) return;
      clearTimeout(timer);
      cleanup?.();
      if (error) reject(error);
      else resolve(result);
    }
    pending.set(id, { finish });
    try { cleanup = start(id, finish); }
    catch (error) { finish(error); }
  });
}

function gmaRequest(method, args, timeout) {
  return request(timeout, id => worker.postMessage({ id, method, ...args }));
}

export async function init({ engineId = GMA } = {}) {
  // Milestone 1 callers can still pass the original unversioned identifier.
  if (['gma-engine', 'gma-engine-v0.2', 'gma-engine-v0.3'].includes(engineId)) engineId = GMA;
  if (engineId !== GMA && engineId !== STOCKFISH) throw new Error('Unknown engine');
  terminate();
  if (engineId === STOCKFISH) {
    selected = STOCKFISH;
    return;
  }
  const current = new Worker(new URL('./engineWorker.js', import.meta.url), { type: 'module' });
  worker = current;
  selected = GMA;
  current.onmessage = ({ data: { id, result, error } }) => {
    if (worker === current) pending.get(id)?.finish(error ? new Error(error) : null, result);
  };
  current.onerror = current.onmessageerror = event => {
    if (current === worker) shutdown(new Error(event.message || 'Engine worker failed'));
  };
  try { await gmaRequest('init', {}, 15000); }
  catch (error) {
    if (current === worker) shutdown(error);
    throw error;
  }
}

function stockfish(fen, depth, movetime) {
  const position = new Chess(fen);
  const canonical = position.fen();
  const other = position.turn() === 'w' ? 'b' : 'w';
  if (position.isAttacked(position.findPiece({ type: 'k', color: other })[0], position.turn())) {
    throw new Error('Side that just moved is in check');
  }
  const initial = { bestMove: null, scoreCp: null, mateIn: null, pv: [], depth: 0,
    nodes: 0, nps: 0, engineId: STOCKFISH };
  if (position.isGameOver()) {
    if (position.isCheckmate()) initial.mateIn = 0;
    else initial.scoreCp = 0;
    return initial;
  }
  return request(15000 + movetime, (_, finish) => {
    const port = globalThis.gmStockfish.open(SF_FILE.href);
    const result = { ...initial };
    port.onerror = port.onmessageerror = error => finish(error);
    port.onmessage = ({ data }) => {
      try {
        const line = String(data).trim();
        if (line === 'uciok') port.postMessage('isready');
        else if (line === 'readyok') {
          port.postMessage('position fen ' + canonical);
          port.postMessage('go depth ' + depth + ' movetime ' + (movetime || 10000));
        } else if (line.startsWith('info depth ')) {
          const score = /\bscore (cp|mate) (-?\d+)/.exec(line);
          const pv = line.split(' pv ')[1]?.split(/\s+/).filter(m => UCI.test(m));
          if (!score || !pv?.length) return;
          const value = name => Number(line.match(new RegExp('\\b' + name + ' (\\d+)'))?.[1] ?? 0);
          Object.assign(result, { scoreCp: score[1] === 'cp' ? Number(score[2]) : null,
            mateIn: score[1] === 'mate' ? Number(score[2]) : null, pv,
            depth: value('depth'), nodes: value('nodes'), nps: value('nps') });
        } else if (line.startsWith('bestmove ')) {
          const move = line.split(/\s+/)[1];
          if (!UCI.test(move)) throw new Error('Stockfish returned no move');
          result.bestMove = move;
          if (result.pv[0] !== move) result.pv = [move];
          finish(null, result);
        }
      } catch (error) { finish(error); }
    };
    try { port.postMessage('uci'); }
    catch (error) { port.terminate(); throw error; }
    return () => port.terminate();
  });
}

export async function analyzePosition(fen, { depth = 8, movetime = 1000, historyFens = [] } = {}) {
  if (!selected) throw new Error('Call init() first');
  if (typeof fen !== 'string' || fen.length > 256 || /[\r\n]/.test(fen)) throw new Error('Invalid FEN');
  if (!Number.isInteger(depth) || depth < 1 || depth > 64) throw new Error('Invalid depth');
  if (!Number.isInteger(movetime) || movetime < 0 || movetime > 10000) throw new Error('Invalid movetime');
  if (!Array.isArray(historyFens) || historyFens.length > 1024 ||
      historyFens.some(f => typeof f !== 'string' || f.length > 256)) {
    throw new Error('Invalid history');
  }
  if (selected === STOCKFISH) return stockfish(fen, depth, movetime);
  return gmaRequest('analyze', { fen, depth, movetime, historyFens }, 12000);
}

export async function getMoveForRating() {
  throw new Error('Rated move selection is unavailable');
}

export async function perftBench(fen, depth) {
  if (selected !== GMA) throw new Error('Initialize GMA Engine for perft');
  return gmaRequest('perft', { fen, depth }, 60000);
}

export default { init, analyzePosition, getMoveForRating, perftBench, terminate };

// Share the site's queued Worker, visibility handling and mobile limits.
const clamp = (n, min, max, fallback) =>
  Number.isFinite(+n) ? Math.max(min, Math.min(max, Math.trunc(+n))) : fallback;
const stopped = () => new DOMException('Stopped', 'AbortError');
const unavailable = () => Error('Stockfish could not load or communicate. Try Lite or reconnect.');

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
  if (!result.complete) throw Error('Stockfish did not complete the requested depth.');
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
export async function searchLines(fen, {
  depth = 12, count = 3, full = false, signal, onProgress, timeout = 90000,
  workerFactory = url => globalThis.gmStockfish.open(url)
} = {}) {
  if (signal?.aborted) throw stopped();
  const position = legalPosition(fen);
  const canonical = position.fen();
  const target = globalThis.gmStockfish.depth(clamp(depth, 6, 18, 12));
  const engine = full ? 'Full' : 'Lite';
  const metadata = {fen: canonical, engine, requestedDepth: target};
  if (position.isGameOver()) {
    const mate = position.isCheckmate();
    return {
      ...metadata, depth: 0, lines: [], complete: true,
      terminal: mate ? 'Checkmate' : position.isStalemate() ? 'Stalemate' : 'Draw',
      evaluation: {bestMove: null, scoreCp: mate ? null : 0, pv: []}
    };
  }

  const total = Math.min(position.moves().length, clamp(count, 1, 10, 3));
  const filename = full ? 'stockfish-19-single.js' : 'stockfish-19-lite-single.js';
  const url = new URL('../../assets/sf19/' + filename, import.meta.url);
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
          ...metadata, ...valid, requestedLines: total, complete: depth >= target,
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
      else finish(Error('Stockfish timed out before a complete set of lines was available.'));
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
          if (name !== (full ? 'Stockfish 19 WASM' : 'Stockfish 19 Lite WASM')) {
            return finish(Error('Unexpected Stockfish version. Reload the Academy.'));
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
          send('position fen ' + canonical);
          send('go depth ' + target);
        }
        return;
      }
      const info = analysisInfo(line, total);
      if (info) collect(info);
      if (line.startsWith('bestmove ')) {
        const best = line.split(/\s+/)[1];
        const result = best && verified(best);
        if (!result) return finish(Error('No complete verified Stockfish variations. Try fewer lines or a lower depth.'));
        finish(null, result);
      }
    };
    send('uci');
  });
}
