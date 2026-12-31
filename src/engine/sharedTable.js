// The generated WASM imports these live bindings at instantiation time.
// Single-thread builds never call them and need no SharedArrayBuffer.
function unavailable() { throw new Error('Shared table is unavailable'); }
export let tt_read = unavailable, tt_write = unavailable, claim = unavailable;
export function attach(module, memory) {
  const { exports } = new WebAssembly.Instance(module, { env: { memory } });
  ({ tt_read, tt_write, claim } = exports);
  return exports;
}
