// Verify the history-sensitive diagram in the WebAssembly worker entry point.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Chess} from '../../../assets/chess.mjs';

const wasm = await import(pathToFileURL(resolve(process.argv[2], 'gma_engine.js')));
await wasm.default({module_or_path: readFileSync(resolve(process.argv[2], 'gma_engine_bg.wasm'))});
assert(wasm.nnue_loaded());

const record = JSON.parse(readFileSync(new URL('guarded/history.json', import.meta.url)));
const board = new Chess(record.from_fen);
const history = [];
for (const move of record.moves) {
  history.push(board.fen());
  board.move(move);
}
assert.equal(board.fen(), record.fen);
const native = record.results.find(row => row.version === 'guarded');
for (const [label, past] of [['fen', []], ['reversible', history]]) {
  const result = wasm.search_worker(record.fen, past, 64, 10000, 20000, 0, false, '', undefined, false, 0);
  assert.equal(result.depth, native[label].depth);
  assert.equal(result.nodes, native[label].nodes);
  assert.equal(new Chess(record.fen).move(result.bestMove).san, native[label].move);
  if (past.length) assert.equal(result.bestMove, 'c7d7');
  console.log(label, result.bestMove, result.depth, result.nodes);
}
