import initWasm, { perft_bench, play_position, nnue_loaded } from './wasm/gma_engine.js';

let ready;
async function run({ method, fen, depth, movetime, historyFens, targetElo, useBook = false, seed }) {
  await (ready ??= initWasm());
  if (method === 'init') return { nnue: nnue_loaded() };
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
  if (targetElo !== undefined && (!Number.isInteger(targetElo) || targetElo < 800 || targetElo > 2800)) {
    throw new RangeError('Invalid targetElo');
  }
  const random = seed ?? Math.floor(Math.random() * 0x100000000);
  const result = play_position(fen, historyFens, depth, movetime, targetElo, useBook, random);
  return { ...result, book: result.nodes === 0 && result.scoreCp === null && result.mateIn === null,
    nnue: nnue_loaded() };
}

self.onmessage = async ({ data }) => {
  try {
    self.postMessage({ id: data.id, result: await run(data) });
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error) });
  }
};
