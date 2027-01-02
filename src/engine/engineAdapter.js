import '../../crownforge.js';
import { eligible, probe, cachedOutcomes } from './syzygy.js';


// Keep the live review and opt-in contribution API independent of practice.
export { evaluatePosition, submitEvaluation, searchLines, searchBoardMate } from './variationSearch.js';
import { GMA } from './release.js';
export { GMA };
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

export async function init({ engineId = GMA, threads = Math.min(4, Math.max(1,
  (globalThis.navigator?.hardwareConcurrency || 2) - 1)) } = {}) {
  if (!Number.isInteger(threads) || threads < 1 || threads > 8) throw new RangeError('Invalid threads');
  if (globalThis.crossOriginIsolated !== true || typeof SharedArrayBuffer !== 'function') threads = 1;
  // Milestone 1 callers can still pass the original unversioned identifier.
  if (['gma-engine', 'gma-engine-v0.2', 'gma-engine-v0.3', 'gma-engine-v0.4', 'gma-engine-v1.0-nnue'].includes(engineId)) engineId = GMA;
  if (engineId !== GMA) throw new Error('Unknown engine');
  terminate();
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

export default { analyzeMoveWithDiagnostics, init, analyzePosition, getMoveForRating, perftBench, terminate };
