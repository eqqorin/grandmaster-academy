// Run against the compiled browser module. No book, skill, or network I/O.
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { parseArgs } from 'node:util';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { Chess, DEFAULT_POSITION } from '../../assets/chess.mjs';

const {values} = parseArgs({options:{
  depth:{type:'string',default:'6'}, ms:{type:'string',default:'250'},
  'per-theme':{type:'string',default:'10'}, parity:{type:'string'},
  'wasm-dir':{type:'string'}, 'require-nnue':{type:'boolean'}, misses:{type:'boolean'}
}});
const depth=Number(values.depth), ms=Number(values.ms), sample=Number(values['per-theme']);
assert.ok(Number.isInteger(depth) && depth>=1 && depth<=64);
assert.ok(Number.isInteger(ms) && ms>=0 && ms<=10000);
assert.ok(Number.isInteger(sample) && sample>0);
const read = path => readFileSync(new URL('../../' + path, import.meta.url));
const base = values['wasm-dir'] ? pathToFileURL(resolve(values['wasm-dir']) + '/')
  : new URL('../../src/engine/wasm/', import.meta.url);
const {initSync, search_position, nnue_loaded = () => false, static_eval} =
  await import(new URL('gma_engine.js', base));
const bytes = readFileSync(new URL('gma_engine_bg.wasm', base));
const gzip = gzipSync(bytes,{level:9}).length;
initSync({module:bytes});
assert.ok(gzip < 3_000_000);
console.log({node:process.version, depth, ms, nnue:nnue_loaded(), raw:bytes.length, gzip});
if (values['require-nnue']) assert.ok(nnue_loaded(), 'Network is missing or invalid');
if (values.parity) {
  assert.ok(nnue_loaded());
  const refs = JSON.parse(readFileSync(values.parity));
  assert.ok(refs.length > 0);
  for (const [fen, cp] of refs) assert.equal(static_eval(fen), cp, fen);
  console.log('Matched PyTorch centipawn scores', refs.length);
}
const rows = JSON.parse(read('assets/problems.json'));
const groups = new Map();
for (const row of rows) {
  const theme = row[4];
  if (!groups.has(theme)) groups.set(theme, []);
  const selected = groups.get(theme);
  if (selected.length < sample) selected.push(row);
}
// Warm up JIT before timing. Include search initialization and WASM boundary,
// exclude parsing the puzzle bank and replaying lines.
for (let i=0; i<3; i++) search_position(DEFAULT_POSITION, [], 5, 200);
let correct=0, count=0, nodes=0, elapsed=0, depthSum=0;
for (const [theme, puzzles] of groups) {
  let solved=0;
  for (const [id, fen, line] of puzzles) {
    const start = performance.now();
    const result = search_position(fen, [], depth, ms);
    elapsed += performance.now() - start;
    nodes += result.nodes;
    depthSum += result.depth;
    const game = new Chess(fen);
    assert.ok(result.bestMove && result.bestMove===result.pv[0],id);
    for (const move of result.pv) assert.equal(game.move(move).lan, move, id);
    if (line[0] === result.bestMove) solved++;
    else if (values.misses) console.log({id, expected:line[0], actual:result.bestMove});
  }
  correct+=solved;
  count+=puzzles.length;
  console.log(theme, solved+'/'+puzzles.length);
}
console.log(JSON.stringify({firstMoveMatches:correct, positions:count,
  accuracyPct:+(100*correct/count).toFixed(2), nodes, searchMs:Math.round(elapsed),
  nps:Math.round(nodes*1000/elapsed), meanDepth:+(depthSum/count).toFixed(2)}));
