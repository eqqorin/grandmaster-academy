import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { Chess, DEFAULT_POSITION } from '../assets/chess.mjs';
import { initSync, nnue_loaded, play_position, search_position, static_eval }
  from '../src/engine/wasm/gma_engine.js';
import { GMA, init, terminate, getMoveForRating, analyzePosition } from '../src/engine/engineAdapter.js';

const bytes = readFileSync(new URL('../src/engine/wasm/gma_engine_bg.wasm', import.meta.url));
initSync({module: bytes});
const fen = DEFAULT_POSITION;
test('WASM size, model availability and STM symmetry', () => {
  const compressed = gzipSync(bytes, {level:9}).length;
  console.log({bytes:bytes.length, gzip:compressed, nnue:nnue_loaded()});
  assert.ok(compressed < 3_000_000);
  if (process.env.GMA_NNUE_FILE === 'none') assert.equal(nnue_loaded(), false);
  if (process.env.REQUIRE_NNUE === '1') assert.equal(nnue_loaded(), true);
  assert.equal(static_eval('4k3/8/8/8/8/8/3Q4/4K3 w - -'),
               static_eval('4k3/3q4/8/8/8/8/8/4K3 b - -'));
  assert.ok(static_eval('4k3/8/8/8/8/8/3Q4/4K3 w - -') > 0);
  assert.throws(() => static_eval('bad'));
});
test('Polyglot bypasses search only on eligible play requests', () => {
  const moves = new Set();
  for (const seed of [0, 0x80000000, 0xe0000000, 0xffffffff]) {
    const r = play_position(fen, [], 12, 600, undefined, true, seed);
    moves.add(r.bestMove);
    assert.equal(r.engineId, GMA);
    assert.equal(r.nodes, 0);
    assert.equal(r.depth, 0);
    assert.deepEqual(r.pv, [r.bestMove]);
    assert.equal(r.scoreCp, null);
    assert.equal(r.mateIn, null);
    assert.ok(new Chess().move(r.bestMove));
  }
  assert.ok(moves.size >= 3);
  assert.ok(search_position(fen, [], 2, 0).nodes > 0);
  assert.ok(play_position(fen.replace(/ 1$/, ' 13'), [], 1, 0, 1500, true, 0).nodes > 0);
  assert.equal(play_position(fen.replace(' 0 1',' 100 51'), [], 1, 0, 800, true, 0).bestMove, null);
  assert.throws(() => play_position(fen, ['invalid'], 2, 0, 800, true, 0));
});
test('root alternatives use exact legal lines and bounded depths', () => {
  const choices = new Set();
  for (const elo of [800, 1000, 1500, 2300, 2800]) {
    for (const seed of [0, 0xffff0000, 0xffffffff]) {
      const r = play_position(fen, [], 3, 0, elo, false, seed);
      const game = new Chess();
      assert.equal(r.depth, Math.min(3, 1 + Math.floor((elo - 800) / 200)));
      assert.equal(r.bestMove, r.pv[0]);
      for (const m of r.pv) assert.equal(game.move(m).lan, m);
      if (elo === 800) choices.add(r.bestMove);
    }
  }
  assert.ok(choices.size > 1);
  for (const invalid of [799, 2801]) {
    assert.throws(() => play_position(fen, [], 1, 0, invalid, true, 0));
  }
});
test('public adapter validates options before passing them to the worker', async t => {
  const original = globalThis.Worker;
  const messages = [];
  globalThis.Worker = class {
    postMessage(data) {
      messages.push(data);
      queueMicrotask(() => this.onmessage({data: { id: data.id, result: {} }}));
    }
    terminate() {}
  };
  t.after(() => {terminate(); globalThis.Worker = original;});
  await init({engineId:'gma-engine-v0.4'});
  for (const elo of [null, 799, 2801, 800.5, '1500']) {
    await assert.rejects(getMoveForRating(fen, elo), /targetElo/);
  }
  await assert.rejects(analyzePosition(fen, {useBook:1}), /useBook/);
  assert.equal(messages.length,1);
  await getMoveForRating(fen, 1500);
  assert.equal(messages.at(-1).targetElo,1500);
  assert.equal(messages.at(-1).useBook,true);
  await analyzePosition(fen);
  assert.equal(messages.at(-1).useBook,false);
  assert.equal(messages.at(-1).targetElo,undefined);
});
