import '../../gm-stockfish.js';
import { eligible, probe, cachedOutcomes } from './syzygy.js';
import { Chess } from '../../assets/chess.mjs';

// Keep the live review and opt-in contribution API independent of practice.
export { evaluatePosition, submitEvaluation, searchLines } from './stockfishAdapter.js';
import { GMA } from './release.js';
export { GMA };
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
  cancelBot();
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

export async function init({ engineId = GMA, threads = Math.min(4, Math.max(1,
  (globalThis.navigator?.hardwareConcurrency || 2) - 1)) } = {}) {
  if (!Number.isInteger(threads) || threads < 1 || threads > 8) throw new RangeError('Invalid threads');
  if (globalThis.crossOriginIsolated !== true || typeof SharedArrayBuffer !== 'function') threads = 1;
  // Milestone 1 callers can still pass the original unversioned identifier.
  if (['gma-engine', 'gma-engine-v0.2', 'gma-engine-v0.3', 'gma-engine-v0.4', 'gma-engine-v1.0-nnue'].includes(engineId)) engineId = GMA;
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
  try { return await gmaRequest('init', { threads }, 15000); }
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
  targetElo, useBook = false, seed, nodes = 8000000, tablebase = true, interiorWdl = false } = {}) {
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
  if (!Number.isInteger(nodes) || nodes < 1 || nodes > 8000000) throw new RangeError('Invalid node limit');
  if (typeof tablebase !== 'boolean' || typeof interiorWdl !== 'boolean') throw new TypeError('Invalid tablebase options');
  if (typeof useBook !== 'boolean') throw new TypeError('Invalid useBook');
  if (seed !== undefined && (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff)) {
    throw new RangeError('Invalid seed');
  }
  if (selected === STOCKFISH) {
    if (targetElo !== undefined || useBook) throw new Error('Practice options require GMA Engine');
    return stockfish(fen, depth, movetime);
  }
  const args = { fen, depth, movetime, historyFens, targetElo, useBook, seed, nodes };
  if (interiorWdl) args.wdl = cachedOutcomes();
  if (!tablebase || !eligible(fen)) return gmaRequest('analyze', args, 12000);

  // The same pending request owns the HTTP timeout and the local fallback.
  // A cancelled probe cannot post an analysis to a newly initialized worker.
  return request(12000, (id, finish) => {
    const current = worker;
    const controller = new AbortController();
    const start = performance.now();
    const budget = movetime || 10000;
    const timer = setTimeout(() => controller.abort(), Math.min(3000, Math.floor(budget * 0.65)));
    probe(fen, historyFens, controller.signal).catch(() => undefined).then(hit => {
      clearTimeout(timer);
      if (worker !== current || !pending.has(id)) return;
      if (hit) return finish(null, { ...hit, engineId: GMA });
      args.movetime = Math.max(1, Math.floor(budget - (performance.now() - start)));
      try { current.postMessage({ id, method: 'analyze', ...args }); }
      catch (error) { finish(error); }
    });
    return () => { clearTimeout(timer); controller.abort(); };
  });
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


const roster = [
  ['guide', 'Academy Guide', 800, 1200, 1000, 'Classical openings', 'Beginner', 'Develop your pieces and castle early.'],
  ['tactical', 'Tactical Challenger', 1400, 1800, 1600, 'Gambits & attacks', 'Intermediate', 'Defend against sacrifices and threats to your king.'],
  ['positional', 'Positional Strategist', 1600, 2100, 1850, 'Pawn structure', 'Intermediate', 'Fight for outposts and keep your pawn structure intact.'],
  ['professor', 'Endgame Professor', 1800, 2300, 2050, 'Precise endings', 'Advanced', 'Judge exchanges and convert a small advantage.'],
  ['boss', 'GM Boss', 2900, 2900, 2900, 'Full strength', 'Advanced', 'Test your best game against the unrestricted engine.']
].map(([id, name, minElo, maxElo, defaultElo, style, path, focus]) =>
  Object.freeze({id, name, minElo, maxElo, defaultElo, style, path, focus}));

export function getAvailableBots() {
  return roster.slice();
}

// Independent of analysis selection. Closing a practice board must not stop
// an unrelated review or silently swap the user's selected engine.
let coach, coachBoss, coachJob, generation = 0;
export function cancelBot() {
  coach?.terminate();
  coach = undefined;
  coachJob?.finish(new DOMException('Coach stopped', 'AbortError'));
}

export async function getBotMove(fen, historyFens, personaId, targetElo) {
  const profile = roster.find(p => p.id === personaId);
  if (!profile) throw new RangeError('Unknown coach');
  const elo = targetElo === undefined ? profile.defaultElo : targetElo;
  if (!Number.isInteger(elo) || (personaId === 'boss' ? elo !== 2900 : elo < 600 || elo > 2500))
    throw new RangeError('Invalid target Elo');
  const valid = s => typeof s === 'string' && s.length > 0 && s.length <= 256 && !/[\r\n]/.test(s);
  if (!valid(fen) || !Array.isArray(historyFens) || historyFens.length > 1024 || !historyFens.every(valid))
    throw new TypeError('Invalid position or history');
  if (globalThis.inMatch) throw new Error('Practice is unavailable during online play');
  const board = new Chess(fen);
  const side = board.turn();
  if (board.isAttacked(board.findPiece({type:'k',color:side === 'w' ? 'b' : 'w'})[0],side))
    throw new Error('Side that just moved is in check');
  const legal = board.moves({verbose:true}).map(m => m.lan);
  if (coachJob) throw new Error('A coach is already thinking');
  const boss = personaId === 'boss';
  if (coach && coachBoss !== boss) cancelBot();
  coachBoss = boss;
  const id = ++generation;
  const result = await new Promise((resolve,reject) => {
    const task = coach ??= new Worker(new URL('./coachWorker.js', import.meta.url), {type:'module'});
    const timer = setTimeout(() => fail(new Error('Coach timed out')), boss ? 25000 : 15000);
    function finish(err,result) {
      if (coachJob?.id !== id) return;
      clearTimeout(timer);
      coachJob = undefined;
      if (err) reject(err);
      else resolve(result);
    }
    function fail(err) {
      if (coach !== task || coachJob?.id !== id) return;
      task.terminate();
      coach = undefined;
      finish(err);
    }
    coachJob = {id, finish};
    task.onerror = task.onmessageerror = e => fail(new Error(e.message || 'Coach worker failed'));
    task.onmessage = ({data}) => {
      if (data.id !== id || task !== coach) return;
      if (data.error) fail(new Error(data.error));
      else finish(null,data.result);
    };
    try {
      const seed = crypto.getRandomValues(new Uint32Array(1))[0];
      task.postMessage({id, fen, historyFens, personaId, elo, seed});
    } catch (e) { fail(e); }
  });
  if (result.bestMove !== null && (!legal.includes(result.bestMove) || result.pv[0] !== result.bestMove))
    throw new Error('Invalid coach reply');
  return {engineId:GMA, ...result, personaId, targetElo:elo};
}

// Diagnostics share the GMA worker.
export async function analyzeMoveWithDiagnostics(fen, playedMove) {
  if (typeof fen !== 'string' || fen.length > 160 || typeof playedMove !== 'string' ||
      (playedMove !== '' && !UCI.test(playedMove))) throw new Error('Expected FEN and UCI move');
  if (!selected) await init();
  if (selected !== GMA) {
    const isolated = await import('./engineAdapter.js?diagnostics');
    return isolated.analyzeMoveWithDiagnostics(fen, playedMove);
  }
  return gmaRequest('explain', { fen, playedMove }, 15000);
}

export default { analyzeMoveWithDiagnostics, getAvailableBots, getBotMove, cancelBot, init, analyzePosition, getMoveForRating, perftBench, terminate };
