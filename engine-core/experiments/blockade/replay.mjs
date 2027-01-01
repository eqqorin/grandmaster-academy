// Check the actual game prefix, chosen moves, final results and the fresh WASM build.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Chess} from '../../../assets/chess.mjs';

const read = name => readFileSync(new URL(name, import.meta.url), 'utf8').trim();
const directory = process.argv[2];
const wasm = await import(pathToFileURL(resolve(directory, 'gma_engine.js')));
await wasm.default({module_or_path: readFileSync(resolve(directory, 'gma_engine_bg.wasm'))});
assert(wasm.nnue_loaded());

const retry = JSON.parse(read('retry.json'));
const original = read('../opening_decisions/retry.pgn').split(/\n\s*\n(?=\[Event )/);
const source = new Chess();
source.loadPgn(original[1]);
const moves = b => b.history({verbose: true}).map(m => m.lan);
const sourceMoves = moves(source);
const records = read('retry.pgn').split(/\n\s*\n(?=\[Event )/);
assert.equal(records.length, 10);
assert.equal(retry.games.length, 10);

const signature = retry.sha256;
for (const name of ['10000', '20000']) {
  assert.deepEqual(JSON.parse(read(name + '.json')).sha256, signature.slice(0, 2));
}
assert.deepEqual(JSON.parse(read('archive.json')).sha256, signature);
let plies = 0;
for (const [i, game] of retry.games.entries()) {
  const b = new Chess();
  const prefix = sourceMoves.slice(0, game.ply);
  assert([38, 46].includes(prefix.length));
  const parsed = new Chess();
  parsed.loadPgn(records[i]);
  const tags = parsed.getHeaders();
  assert.equal(tags.White, 'Crownforge ' + game.version);
  assert.equal(tags.Black, 'Stockfish 19');
  assert.equal(Number(tags.ReplayedPlies), prefix.length);
  assert.equal(Number(tags.NodesPerMove), game.budget);
  const played = [...prefix, ...game.moves.split(' ')];
  assert.deepEqual(moves(parsed), played);
  const check = () => assert.equal(wasm.perft_bench(b.fen(), 1), BigInt(b.moves().length));
  for (const [j, token] of played.entries()) {
    if (j === prefix.length && game.version === 'trial' && game.ply === 46) {
      const result = wasm.search_worker(b.fen(), [], 64, 10000, game.budget, 0, false, '', undefined, false, 0);
      assert.equal(result.bestMove, token);
      assert.equal(result.depth, game.search[0][1]);
    }
    assert(!b.isGameOver());
    check();
    b.move(token);
    plies++;
  }
  check();
  assert.equal(b.fen(), parsed.fen());
  assert.equal(tags.Termination, game.termination);
  if (b.isCheckmate()) {
    assert.equal(tags.Result, b.turn() === 'b' ? '1-0' : '0-1');
    assert.equal(game.score, Number(b.turn() === 'b'));
  } else {
    assert(b.isDraw());
    assert.equal(tags.Result, '1/2-1/2');
    assert.equal(game.score, 0.5);
  }
}
console.log(records.length, 'games verified across', plies, 'plies');
