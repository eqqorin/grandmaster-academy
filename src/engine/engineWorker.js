import initWasm, { perft_bench, search_position } from './wasm/gma_engine.js';

let ready;
async function run({ method, fen, depth, movetime, historyFens }) {
  await (ready ??= initWasm());
  if (method === 'init') return;
  if (typeof fen !== 'string' || fen.length > 256) throw new Error('Invalid FEN');
  if (!Number.isInteger(depth)) throw new Error('Invalid depth');
  if (method === 'perft') {
    if (depth < 0 || depth > 6) throw new Error('Invalid perft depth');
    const start = performance.now();
    const nodes = perft_bench(fen, depth);
    const elapsedMs = performance.now() - start;
    const nps = elapsedMs > 0 ? Math.round(Number(nodes) * 1000 / elapsedMs) : null;
    return { nodes, elapsedMs, nps };
  }
  if (method !== 'analyze') throw new Error('Unknown engine request');
  if (depth < 1 || depth > 64) throw new Error('Invalid depth');
  if (!Number.isInteger(movetime) || movetime < 0 || movetime > 10000) {
    throw new Error('Invalid movetime');
  }
  return search_position(fen, historyFens, depth, movetime);
}

self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ id: data.id, result: await run(data) });
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error) });
  }
};
