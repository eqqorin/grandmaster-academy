// Run after building NNUE. Pass a separate M4 WASM directory as the first argument.
// Alternate order on the same positions. Report timing separately from hit rates.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEFAULT_POSITION, Chess } from '../../assets/chess.mjs';

const [dir, requested='5'] = process.argv.slice(2);
const depth = Number(requested);
if (!dir || !Number.isInteger(depth) || depth < 1 || depth > 64) {
  throw Error('Usage: node engine-core/scripts/compare.mjs BASELINE_WASM_DIR [DEPTH]');
}
async function load(base) {
  const api = await import(new URL('gma_engine.js', base));
  api.initSync({module:readFileSync(new URL('gma_engine_bg.wasm', base))});
  const search = api.search_position;
  for (let i=0; i<3; i++) search(DEFAULT_POSITION, [], 4, 0);
  return { search, nnue: api.nnue_loaded?.() ?? false, correct:0, nodes:0, wallMs:0, cpuUs:0, incomplete:0 };
}
const engines = [
  await load(pathToFileURL(resolve(dir) + '/')),
  await load(new URL('../../src/engine/wasm/', import.meta.url))
];
assert.notEqual(engines[0].search, engines[1].search);
assert.equal(engines[1].nnue, true);
const bank = JSON.parse(readFileSync(new URL('../../assets/problems.json', import.meta.url)));
const themes = new Map();
let count=0, both=0, neither=0;
for (const [id, fen, line,, theme] of bank) {
  const used = themes.get(theme) ?? 0;
  if (used >= 10) continue;
  themes.set(theme, used+1);
  let hits=0;
  for (const side of [count%2,1-count%2]) {
    const e = engines[side];
    const start = performance.now();
    const before = process.cpuUsage();
    const r = e.search(fen, [], depth, 0);
    const cpu = process.cpuUsage(before);
    e.wallMs += performance.now() - start;
    e.cpuUs += cpu.user + cpu.system;
    e.nodes += r.nodes;
    if (r.depth < depth && r.mateIn === null) e.incomplete++;
    const game = new Chess(fen);
    assert.equal(game.move(r.bestMove).lan, r.bestMove, id);
    if (r.bestMove === line[0]) { e.correct++; hits++; }
  }
  count++;
  if (hits===2) both++;
  if (hits===0) neither++;
}
console.log({depth, positions:count, both, neither});
for (const e of engines) {
  console.log(JSON.stringify({nnue:e.nnue, firstMoveMatches:e.correct, positions:count,
    incomplete:e.incomplete, nodes:e.nodes, wallMs:Math.round(e.wallMs),
    wallNps:Math.round(e.nodes*1000/e.wallMs), nodesPerCpuSecond:Math.round(e.nodes*1e6/e.cpuUs)}));
}
