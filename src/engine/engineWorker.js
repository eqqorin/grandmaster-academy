import initWasm, { perft_bench, search_best_move } from './wasm/gma_engine.js';

let ready;
async function run({ method, fen, depth, movetime }) {
  await (ready ??= initWasm());
  if (method === 'init') return;
  if (method === 'rating') throw new Error('Rated move selection is unavailable');
  if (typeof fen !== 'string' || fen.length > 256) throw new Error('Invalid FEN');
  if (!Number.isInteger(depth) || depth < 0 || depth > 255) throw new Error('Invalid depth');
  if (method === 'perft') {
    const start = performance.now();
    const nodes = perft_bench(fen, depth);
    const elapsedMs = performance.now() - start;
    const nps = elapsedMs > 0 ? Math.round(Number(nodes) * 1000 / elapsedMs) : null;
    return { nodes, elapsedMs, nps };
  }
  if (method !== 'analyze') throw new Error('Unknown engine request');
  if (movetime !== undefined && (!Number.isFinite(movetime) || movetime < 0)) {
    throw new Error('Invalid movetime');
  }
  // No completed search and no score. Never treat perft as an evaluation.
  const bestMove = search_best_move(fen, depth) ?? null;
  return { bestMove, scoreCp: null, mateIn: null, pv: [], engineId: 'gma-engine', depth: 0 };
}

self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ id: data.id, result: await run(data) });
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error) });
  }
};
