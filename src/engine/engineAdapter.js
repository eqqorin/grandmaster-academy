import '../../gm-stockfish.js';
import { Chess } from '../../assets/chess.mjs';

// Keep the live review and opt-in contribution API independent of practice.
export { evaluatePosition, submitEvaluation, searchLines } from './stockfishAdapter.js';
export const GMA = 'gma-engine-v1.0-nnue';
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
  if (['gma-engine', 'gma-engine-v0.2', 'gma-engine-v0.3', 'gma-engine-v0.4'].includes(engineId)) engineId = GMA;
  if (engineId !== GMA && engineId !== STOCKFISH) throw new Error('Unknown engine');
  terminate();
  if (engineId === STOCKFISH) {
    selected = STOCKFISH;
    return { engineId: STOCKFISH };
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
  try { return await gmaRequest('init', {}, 15000); }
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

export async function analyzePosition(fen, { depth = 8, movetime = 1000, historyFens = [],
  targetElo, useBook = false, seed } = {}) {
  if (!selected) throw new Error('Call init() first');
  if (typeof fen !== 'string' || fen.length > 256 || /[\r\n]/.test(fen)) throw new Error('Invalid FEN');
  if (!Number.isInteger(depth) || depth < 1 || depth > 64) throw new Error('Invalid depth');
  if (!Number.isInteger(movetime) || movetime < 0 || movetime > 10000) throw new Error('Invalid movetime');
  if (!Array.isArray(historyFens) || historyFens.length > 1024 ||
      historyFens.some(f => typeof f !== 'string' || f.length > 256)) {
    throw new Error('Invalid history');
  }
  if (targetElo !== undefined && (!Number.isInteger(targetElo) || targetElo < 800 || targetElo > 2800)) {
    throw new RangeError('targetElo must be an integer from 800 to 2800');
  }
  if (typeof useBook !== 'boolean') throw new TypeError('Invalid useBook');
  if (seed !== undefined && (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)) {
    throw new RangeError('Invalid seed');
  }
  if (selected === STOCKFISH) {
    if (targetElo !== undefined || useBook) throw new Error('Practice options require GMA Engine');
    return stockfish(fen, depth, movetime);
  }
  return gmaRequest('analyze', { fen, depth, movetime, historyFens, targetElo, useBook, seed }, 12000);
}

// Omit targetElo for unrestricted play. Analyze without a book by default.
export async function getMoveForRating(fen, targetElo, options = {}) {
  if (selected !== GMA) throw new Error('Initialize GMA Engine for practice');
  return analyzePosition(fen, { useBook: true, ...options, targetElo });
}

export async function perftBench(fen, depth) {
  if (selected !== GMA) throw new Error('Initialize GMA Engine for perft');
  return gmaRequest('perft', { fen, depth }, 60000);
}

export default { init, analyzePosition, getMoveForRating, perftBench, terminate };
