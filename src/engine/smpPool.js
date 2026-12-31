import initWasm, { search_worker, nnue_loaded } from './wasm/gma_engine.js';
import { attach } from './sharedTable.js';

let helpers = [];
let shared;

function disable() {
  for (const helper of helpers) helper.close();
  helpers = [];
  shared = undefined;
}

// Each helper has at most one in-flight request. End a whole generation
// before clearing any slots or reusing its budget.
function createHelper() {
  const worker = new Worker(new URL('./smpHelper.js', import.meta.url), { type: 'module' });
  let pending, failed;
  const finish = (error, data) => {
    if (error) failed = error;
    if (!pending) return;
    clearTimeout(pending.timer);
    if (error) pending.reject(error);
    else pending.resolve(data);
    pending = undefined;
  };
  worker.onerror = worker.onmessageerror = e => finish(new Error(e.message || 'Helper failed'));
  worker.onmessage = ({ data }) => finish(data.error ? new Error(data.error) : null, data);
  return {
    send(data, timeout) {
      return new Promise((resolve, reject) => {
        if (failed) return reject(failed);
        const timer = setTimeout(() => finish(new Error('Helper timeout')), timeout);
        pending = { resolve, reject, timer };
        try { worker.postMessage(data); } catch (err) { finish(err); }
      });
    },
    close() {
      worker.terminate();
      finish(new Error('Helper closed'));
    }
  };
}

export async function initPool(threads) {
  if (threads > 1 && self.crossOriginIsolated === true &&
      typeof SharedArrayBuffer === 'function' && typeof Worker === 'function') {
    try {
      const memory = new WebAssembly.Memory({ initial: 64, maximum: 64, shared: true });
      const response = await fetch(new URL('./wasm/gma_shared.wasm', import.meta.url),
        { signal: AbortSignal.timeout(3500) });
      if (!response.ok) throw new Error('Shared module missing');
      const module = await WebAssembly.compile(await response.arrayBuffer());
      // Initialize memory before releasing helpers. Binding must precede initWasm.
      shared = attach(module, memory);
      for (let i = 1; i < threads; i++) helpers.push(createHelper());
      await Promise.all(helpers.map((helper, i) => helper.send({ id: i + 1, module, memory }, 5000)));
    } catch { disable(); }
  }
  await initWasm();
  return { threads: 1 + helpers.length, nnue: nnue_loaded() };
}

export async function runSearch({ fen, historyFens, depth, movetime, nodes = 8_000_000, wdl = '', targetElo, useBook = false, random = 0 }) {
  const start = performance.now();
  const budget = movetime || 10000;
  const deadline = performance.timeOrigin + start + budget;
  shared?.reset(nodes);
  const jobs = helpers.map(h => h.send({ fen, historyFens, depth, deadline, nodes, wdl }, budget + 600));
  let main, counts;
  try {
    main = search_worker(fen, historyFens, depth,
      Math.max(1, Math.floor(start + budget - performance.now())), nodes, 0, !!shared, wdl, targetElo, useBook, random);
  } finally {
    shared?.stop();
    const replies = await Promise.allSettled(jobs);
    if (replies.some(r => r.status === 'rejected')) disable();
    counts = replies.map(r => r.status === 'fulfilled' ? r.value.count : 0);
  }
  const elapsedMs = Math.max(0.001, performance.now() - start);
  // A Polyglot hit never publishes speculative helper work as search nodes.
  const threadNodes = main.scoreCp === null && main.mateIn === null ?
    [0, ...counts.map(() => 0)] : [main.nodes, ...counts];
  const total = threadNodes.reduce((a, b) => a + b, 0);
  return { ...main, nodes: total, nps: Math.round(total * 1000 / elapsedMs),
    elapsedMs, threads: 1 + helpers.length, threadNodes };
}
