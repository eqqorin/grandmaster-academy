// Fixed-budget comparison. Pass the baseline branch's src/engine/wasm directory.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Chess, DEFAULT_POSITION } from '../assets/chess.mjs';

if (!process.argv[2]) throw new Error('Supply the baseline WASM directory');
async function load(dir) {
  const api = await import(new URL('gma_engine.js', dir));
  api.initSync({ module: readFileSync(new URL('gma_engine_bg.wasm', dir)) });
  return api.search_position;
}
const engines = [
  await load(pathToFileURL(resolve(process.argv[2]) + '/')),
  await load(new URL('../src/engine/wasm/', import.meta.url))
];
assert.notEqual(engines[0], engines[1], 'Choose a different baseline');
const opening = line => {
  const game = new Chess();
  for (const san of line.split(' ')) game.move(san);
  return game.fen();
};
const positions = [
  DEFAULT_POSITION,
  'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
  opening('e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6'),
  opening('d4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3'),
  opening('e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3'),
  '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'
];
const results = [[], []];
for (const search of engines) search(DEFAULT_POSITION, [], 12, 300);
for (let round = 0; round < 2; round++) {
  for (const [index, fen] of positions.entries()) {
    for (const side of (index + round) % 2 ? [0, 1] : [1, 0]) {
      const before = performance.now();
      const r = engines[side](fen, [], 12, 650);
      const elapsed = performance.now() - before;
      const game = new Chess(fen);
      assert.ok(r.bestMove);
      assert.equal(r.pv[0], r.bestMove);
      for (const move of r.pv) assert.equal(game.move(move).lan, move);
      results[side].push({ id: r.engineId, depth: r.depth, elapsed });
      console.log(round, index, r.engineId, r.depth, elapsed.toFixed(2), r.nodes, r.bestMove);
    }
  }
}
for (const group of results) {
  const mean = key => (group.reduce((sum, row) => sum + row[key], 0) / group.length).toFixed(2);
  console.log(group[0].id, group.length, 'searches, mean depth', mean('depth'), 'mean ms', mean('elapsed'));
}
