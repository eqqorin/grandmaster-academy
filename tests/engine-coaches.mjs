import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Chess, DEFAULT_POSITION} from '../assets/chess.mjs';
import * as wasm from '../src/engine/wasm/gma_engine.js';
import {protocol} from '../src/engine/uci.js';
import * as adapter from '../src/engine/engineAdapter.js';
wasm.initSync({module:readFileSync(new URL('../src/engine/wasm/gma_engine_bg.wasm',import.meta.url))});

test('Only Crownforge can be selected', async () => {
  assert.equal(wasm.nnue_loaded(),true);
  assert.equal(wasm.coach_move,undefined);
  assert.equal(adapter.getAvailableBots,undefined);
  await assert.rejects(adapter.init({engineId:'stockfish'}),/Unknown engine/);
});

test('Replay all root lines, verify position history, forced moves and rank order', () => {
  const board = new Chess(), moves = [];
  const out = [];
  const run = protocol(line => out.push(line));
  run('uci');
  assert.equal(out[0],'id name Crownforge WASM');
  run('setoption name MultiPV value 10');
  for (const move of ['e2e4','d7d5','e4d5','d8d5','b1c3','d5d8','g1f3','g8f6']) {
    board.move(move); moves.push(move);
    run('position startpos moves '+moves.join(' '));
    out.length = 0;
    run('go depth 3');
    assert.equal(out.length,11);
    let previous = Infinity;
    for (const line of out.slice(0,-1)) {
      const match = /^info depth 3 multipv (\d+) score cp (-?\d+) nodes \d+ pv (.+)/.exec(line);
      assert.ok(match,line);
      assert.ok(Number(match[2]) <= previous);
      previous = Number(match[2]);
      const replay = new Chess(board.fen());
      for (const uci of match[3].split(' ')) assert.equal(replay.move(uci).lan,uci);
    }
    const line = out[3], forced = line.split(' pv ')[1].split(' ')[0];
    out.length=0;
    run('go depth 3 searchmoves '+forced);
    assert.deepEqual(out,[line.replace('multipv 4','multipv 1'),'bestmove '+forced]);
  }
});

test('Cancelling an engine request rejects it and stale moves cannot resolve the next request',async t=>{
  const workers=[];
  const old=globalThis.Worker;
  t.after(()=>{adapter.terminate();globalThis.Worker=old;});
  globalThis.Worker=class {constructor(){workers.push(this);} postMessage(data){this.data=data;} terminate(){}};
  const reply=(w,result)=>w.onmessage({data:{id:w.data.id,result}});
  const init=adapter.init();reply(workers[0],{});await init;
  const a=adapter.analyzePosition(DEFAULT_POSITION);
  adapter.terminate();
  await assert.rejects(a,{name:'AbortError'});
  const restart=adapter.init();reply(workers[1],{});await restart;
  const b=adapter.analyzePosition(DEFAULT_POSITION);
  reply(workers[0],{bestMove:'a2a3'});
  reply(workers[1],{bestMove:'e2e4'});
  assert.equal((await b).bestMove,'e2e4');
});
