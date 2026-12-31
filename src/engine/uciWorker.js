// Legacy pages create classic workers. Start imports once and preserve FIFO.
const ready = Promise.all([import('./wasm/gma_engine.js'), import('./uci.js')])
  .then(async ([wasm, {protocol}]) => {
    await wasm.default();
    if (!wasm.nnue_loaded()) throw Error('Missing Crownforge network');
    return protocol(message => self.postMessage(message));
  });
self.onmessage = ({data}) => ready.then(handle => handle(data))
  .catch(error => setTimeout(() => { throw error; }, 0));
