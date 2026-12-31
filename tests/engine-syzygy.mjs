import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess, DEFAULT_POSITION } from '../assets/chess.mjs';
import { GMA, init, terminate, analyzePosition } from '../src/engine/engineAdapter.js';
import { cachedOutcomes } from '../src/engine/syzygy.js';

const fen = '1K6/1P2k3/7p/8/8/8/r7/3R4 w - - 0 1';
const win = { fen, category:'win', dtz:5, moves:[{ uci:'d1h1', category:'loss', dtz:-4 }] };

function mock(t) {
  const oldWorker = globalThis.Worker, oldFetch = globalThis.fetch;
  const messages = [], urls = [];
  globalThis.Worker = class {
    postMessage(data) {
      messages.push(data);
      queueMicrotask(() => this.onmessage({data:{ id:data.id, result:{ local:true } }}));
    }
    terminate() {}
  };
  globalThis.fetch = async (url, options) => {
    urls.push([url, options]);
    return Response.json(win);
  };
  t.after(() => { terminate(); globalThis.Worker = oldWorker; globalThis.fetch = oldFetch; });
  return { messages, urls };
}

test('six pieces, perspective, canonical FEN and DTZ bypass the search', async t => {
  const { messages, urls } = mock(t);
  await init({engineId:'gma-engine-v1.0-nnue', threads:4});
  assert.equal(messages[0].threads, 1);
  const hit = await analyzePosition(fen.replace(/ 1$/, ' 80'));
  assert.equal(hit.engineId, GMA);
  assert.equal(hit.bestMove, 'd1h1');
  assert.equal(hit.nodes, 0);
  assert.deepEqual(hit.pv, [hit.bestMove]);
  assert.equal(hit.dtz, 5);
  assert.equal(hit.mateIn, null);
  assert.equal(hit.scoreCp, null);
  assert.ok(new Chess(fen).move(hit.bestMove));
  assert.equal(urls[0][0].searchParams.get('fen'), fen);
  assert.equal(urls[0][1].credentials, 'omit');
  assert.equal(messages.length, 1);
});

test('draw, legal promotions and optional child cache', async t => {
  const { messages } = mock(t);
  await init();
  const draw = '1K6/1P3k2/8/8/8/8/2r4p/3R4 w - - 0 1';
  globalThis.fetch = async () => Response.json({ fen:draw, category:'draw', dtz:0,
    moves:[{uci:'d1a1', category:'draw', dtz:0}] });
  const r = await analyzePosition(draw);
  assert.equal(r.bestMove, 'd1a1');
  assert.equal(r.scoreCp, 0);
  const promo = '8/P6k/8/8/8/8/8/K7 w - - 0 1';
  globalThis.fetch = async () => Response.json({ fen:promo, category:'win', dtz:1,
    moves:[{uci:'a7a8q', category:'loss', dtz:-10}] });
  assert.equal((await analyzePosition(promo)).bestMove, 'a7a8q');
  assert.match(cachedOutcomes(), /-1 Q7\/7k/);
  await analyzePosition(DEFAULT_POSITION, {interiorWdl:true});
  assert.match(messages.at(-1).wdl, /-1 Q7\/7k/);
});

test('ineligible positions, invalid replies, timeout and cancellation', async t => {
  const { messages, urls } = mock(t);
  await init();
  for (const f of [DEFAULT_POSITION, '4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1',
    fen.replace('0 1', '100 70'), '7k/6Q1/6K1/8/8/8/8/8 b - - 0 1']) {
    assert.ok((await analyzePosition(f)).local);
  }
  await analyzePosition(fen, { tablebase:false });
  assert.equal(urls.length, 0);
  for (const bad of [{dtz:null}, {fen:'other'}, {category:'unknown'},
    {moves:[{uci:'d1d8',category:'win'}]}, {moves:[{uci:'a1a2',category:'loss'}]}]) {
    globalThis.fetch = async () => Response.json({...win,...bad});
    assert.ok((await analyzePosition(fen)).local);
  }
  globalThis.fetch = async () => new Response(null,{status:503});
  assert.ok((await analyzePosition(fen)).local);
  globalThis.fetch = (_, {signal}) => new Promise((_, reject) =>
    signal.addEventListener('abort', () => reject(signal.reason), {once:true}));
  assert.ok((await analyzePosition(fen,{movetime:30})).local);
  const before = messages.length;
  const pending = analyzePosition(fen);
  terminate();
  await assert.rejects(pending, { name:'AbortError' });
  assert.equal(messages.length,before);
});
