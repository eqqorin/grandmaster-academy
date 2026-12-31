import initWasm, { search_worker } from './wasm/gma_engine.js';
import { attach } from './sharedTable.js';

let id;
self.onmessage = async ({ data }) => {
  try {
    if (data.module) {
      id = data.id;
      attach(data.module, data.memory);
      await initWasm();
      self.postMessage({ ready: true });
      return;
    }
    const { fen, historyFens, depth, deadline, nodes, wdl, useBook, random } = data;
    // Worker clocks have different origins. Never restart the time budget.
    const remaining = Math.floor(deadline - performance.timeOrigin - performance.now());
    const count = remaining < 1 ? 0 :
      search_worker(fen, historyFens, depth, remaining, nodes, id, true, wdl, undefined, useBook, random).nodes;
    self.postMessage({ count });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
