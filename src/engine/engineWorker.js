import { explain_position, perft_bench, nnue_loaded } from './wasm/gma_engine.js';
import { initPool, runSearch } from './smpPool.js';

let ready;
async function run(data) {
  const { method, fen, depth, movetime, threads = 1, nodes = 8000000 } = data;
  if (method === 'init') {
    if (!Number.isInteger(threads) || threads < 1 || threads > 8) throw new Error('Invalid threads');
    return ready ??= initPool(threads);
  }
  if (!ready) throw new Error('Initialize worker first');
  await ready;
  if (typeof fen !== 'string' || fen.length > 256) throw new Error('Invalid FEN');
  if (method === 'explain') return explain_position(fen, data.playedMove);
  if (!Number.isInteger(depth)) throw new Error('Invalid depth');
  if (method === 'perft') {
    if (depth < 0 || depth > 6) throw new Error('Invalid perft depth');
    const start = performance.now();
    const count = perft_bench(fen, depth);
    const elapsedMs = performance.now() - start;
    const nps = elapsedMs > 0 ? Math.round(Number(count) * 1000 / elapsedMs) : null;
    return { nodes: count, elapsedMs, nps };
  }
  if (method !== 'analyze') throw new Error('Unknown engine request');
  if (depth < 1 || depth > 64) throw new Error('Invalid depth');
  if (!Number.isInteger(nodes) || nodes < 1 || nodes > 8000000) throw new Error('Invalid node limit');
  if (!Number.isInteger(movetime) || movetime < 0 || movetime > 10000) {
    throw new Error('Invalid movetime');
  }
  const { targetElo, seed } = data;
  if (targetElo !== undefined && (!Number.isInteger(targetElo) || targetElo < 800 || targetElo > 2800)) {
    throw new RangeError('Invalid targetElo');
  }
  const random = seed ?? Math.floor(Math.random() * 0x100000000);
  const result = await runSearch({ ...data, random });
  return { ...result, book: result.depth === 0 && result.scoreCp === null && result.mateIn === null,
    nnue: nnue_loaded() };
}

let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  queue = queue.then(async () => {
    try { self.postMessage({ id: data.id, result: await run(data) }); }
    catch (error) { self.postMessage({ id: data.id, error: String(error) }); }
  });
};
