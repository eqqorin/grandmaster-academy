// Opt-in development engine. The existing game UI stays on its current backend.
let worker;
let nextId = 0;
const pending = new Map();

function shutdown(reason) {
  worker?.terminate();
  worker = undefined;
  for (const task of pending.values()) task.reject(reason);
  pending.clear();
}

export function terminate() {
  shutdown(new Error('Engine terminated'));
}

function request(method, args = {}) {
  return new Promise((resolve, reject) => {
    if (!worker) throw new Error('Call init() before using the engine');
    const id = ++nextId;
    worker.postMessage({ id, method, ...args });
    pending.set(id, { resolve, reject });
  });
}

export async function init({ engineId = 'gma-engine' } = {}) {
  if (engineId !== 'gma-engine') throw new Error('Unsupported benchmark engine');
  terminate();
  const current = new Worker(new URL('./engineWorker.js', import.meta.url), { type: 'module' });
  worker = current;
  current.onmessage = ({ data: { id, result, error } }) => {
    const task = pending.get(id);
    if (!task) return;
    pending.delete(id);
    if (error) task.reject(new Error(error));
    else task.resolve(result);
  };
  current.onerror = current.onmessageerror = event => {
    if (current === worker) shutdown(new Error(event.message || 'Engine worker failed'));
  };
  try {
    await request('init');
  } catch (error) {
    if (current === worker) shutdown(error);
    throw error;
  }
}

export function analyzePosition(fen, { depth = 1, movetime } = {}) {
  return request('analyze', { fen, depth, movetime });
}

export function getMoveForRating(fen, targetElo) {
  return request('rating', { fen, targetElo });
}

export function perftBench(fen, depth) {
  return request('perft', { fen, depth });
}

export default { init, analyzePosition, getMoveForRating, terminate };
