import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const out = new URL('../src/engine/wasm/', import.meta.url);
mkdirSync(out, { recursive: true });
const file = fileURLToPath(new URL('gma_shared.wasm', out));
execFileSync('rustc', [
  '--cfg=gma_sidecar', '--edition=2021', '--target=wasm32-unknown-unknown', '--crate-type=cdylib',
  '-O', '-Clto', '-Cpanic=abort', '-Cstrip=symbols',
  '-Ctarget-feature=+atomics,+bulk-memory,+mutable-globals',
  '-Clink-arg=--shared-memory', '-Clink-arg=--import-memory',
  '-Clink-arg=--initial-memory=4194304', '-Clink-arg=--max-memory=4194304',
  fileURLToPath(new URL('src/shared.rs', import.meta.url)), '-o', file
], { stdio: 'inherit' });
const module = new WebAssembly.Module(readFileSync(file));
const memory = new WebAssembly.Memory({ initial:64, maximum:64, shared:true });
const create = () => new WebAssembly.Instance(module, { env: { memory } }).exports;
const a = create(), b = create();
a.reset(65);
a.tt_write(5n, 1n << 32n);
if (b.tt_read(5n) !== 1n << 32n || b.claim() !== 64 || a.claim() !== 1 || b.claim() !== 0)
  throw new Error('Shared table or node budget failed');
