import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess, DEFAULT_POSITION as start } from '../assets/chess.mjs';
import { initSync, coach_move } from '../src/engine/wasm/gma_engine.js';
import { getAvailableBots, getBotMove, cancelBot } from '../src/engine/engineAdapter.js';

initSync({module:readFileSync(new URL('../src/engine/wasm/gma_engine_bg.wasm',import.meta.url))});

test('Five coach presets, legal book moves, pacing and custom limits', async () => {
  const bots = getAvailableBots();
  assert.deepEqual(bots.map(p=>[p.id,p.minElo,p.maxElo]),[
    ['guide',800,1200],['tactical',1400,1800],['positional',1600,2100],
    ['professor',1800,2300],['boss',2900,2900]]);
  for (const {id,defaultElo} of bots) {
    const move = coach_move(start,[],id,defaultElo,1234567);
    assert.equal(move.source,'book');
    assert.equal(new Chess().move(move.bestMove).lan,move.bestMove);
    assert.ok(id==='boss' ? move.simulatedThinkMs===0 : move.simulatedThinkMs<500);
  }
  for (const elo of [599,2501,null,NaN,'1500',800.5]) await assert.rejects(getBotMove(start,[],'guide',elo));
  await assert.rejects(getBotMove(start,[],'boss',1000));
  await assert.rejects(getBotMove(start,[],'typo',800));
  await assert.rejects(getBotMove(start,[null],'guide',800));
  assert.throws(()=>coach_move(start,['bad'],'guide',900,0));
  assert.equal(coach_move(start,[start,start,start],'guide',900,0).bestMove,null);
});

test('replay positions and all PV moves with independent chess.js', () => {
  const game=new Chess();
  const history=[];
  for (const uci of ['e2e4','d7d5','e4d5','d8d5','b1c3','d5d8','g1f3','g8f6']) {
    history.push(game.fen());
    game.move(uci);
    for (const elo of [600,1200,1600,2000]) {
      const line=coach_move(game.fen(),history,'guide',elo,0x6a09e667);
      const replay=new Chess(game.fen());
      assert.equal(line.bestMove,line.pv[0]);
      for (const move of line.pv) assert.equal(replay.move(move).lan,move);
      assert.ok(line.simulatedThinkMs>=200 && line.simulatedThinkMs<2500);
    }
  }
});

test('a cancelled reply cannot resolve a new request',async t=>{
  const saved=globalThis.Worker;
  t.after(()=>{cancelBot();globalThis.Worker=saved;});
  const workers=[];
  globalThis.Worker=class {constructor(){workers.push(this);} postMessage(data){this.data=data;} terminate(){}};
  const a=getBotMove(start,[],'guide',1000);
  await assert.rejects(getBotMove(start,[],'guide',1000),/thinking/);
  cancelBot();
  await assert.rejects(a,{name:'AbortError'});
  const b=getBotMove(start,[],'guide',1000);
  for (const w of workers) w.onmessage({data:{id:w.data.id,result:{bestMove:'e2e4',pv:['e2e4']}}});
  assert.equal((await b).bestMove,'e2e4');
  const c=getBotMove(start,[],'guide',1000);
  const w=workers.at(-1);
  w.onmessage({data:{id:w.data.id,result:{bestMove:'e2e7',pv:['e2e7']}}});
  await assert.rejects(c,/Invalid coach reply/);
});
