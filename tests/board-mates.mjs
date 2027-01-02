import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Chess} from '../assets/chess.mjs';
import {initSync} from '../src/engine/wasm/gma_engine.js';
import {protocol} from '../src/engine/uci.js';
import {bareKingMate} from '../src/engine/bareKing.js';
import {searchBoardMate,searchLines} from '../src/engine/engineAdapter.js';
import {isMateFinish,scoreLabel} from '../src/engine/variations.js';

initSync({module:readFileSync(new URL('../src/engine/wasm/gma_engine_bg.wasm',import.meta.url))});

// Exercise the real UCI processor and WASM search without a browser.
function workerFactory(){
  const worker={postMessage:command=>queueMicrotask(()=>handle(command)),terminate(){}};
  const handle=protocol(data=>worker.onmessage?.({data}));
  return worker;
}

const cases=[
  ['7k/8/5K2/8/8/8/8/5Q2 w - - 0 1',2],
  ['7k/8/8/5K2/8/8/8/5Q2 w - - 0 1',3],
  ['7k/8/8/8/5K2/8/8/5Q2 w - - 0 1',4],
  ['7k/8/8/8/8/5K2/8/5Q2 w - - 0 1',5],
  ['7k/8/8/8/8/5K2/P7/5Q2 w - - 0 1',5],
  ['r7/8/8/5k2/8/8/8/7K b - - 0 1',5],
  ['7k/8/8/8/8/8/5K2/6Q1 b - - 1 1',-5],
  ['5rk1/6pp/8/4Q1N1/8/8/8/6K1 w - - 0 1',5]
];
for(const [fen,value] of cases){
  test('Crownforge mate '+value+' with full legal continuation: '+fen,async()=>{
    const game=new Chess(fen);
    const count=Math.min(10,game.moves().length);
    const result=await searchBoardMate(fen,{count,workerFactory});
    const top=result?.lines[0];
    assert.ok(isMateFinish(top));
    assert.equal(top.value,value);
    assert.equal(result.evaluation.bestMove,top.pv[0]);
    assert.equal(result.evaluation.scoreCp,null);
    const white=(game.turn()==='w')===(value>0);
    assert.equal(scoreLabel(top,game.turn()),(white?'White':'Black')+' mates in '+Math.abs(value));
    for(const san of top.san){
      assert.equal(game.isGameOver(),false);
      game.move(san,{strict:true});
    }
    assert.ok(game.isCheckmate());
    assert.equal(game.turn(),white?'b':'w');
  });
}

test('ordinary analysis stays shallow, a mate scan respects draws and its horizon',async()=>{
  const fen=cases[3][0];
  const quick=await searchLines(fen,{depth:4,count:10,workerFactory});
  assert.equal(quick.depth,4);
  assert.equal(quick.lines.length,10);
  assert.equal(quick.lines[0].kind,'cp');
  for(const position of [
    fen.replace('0 1','92 55'), // the draw comes one ply before mate
    '7k/8/8/8/8/8/5K2/5Q2 w - - 0 1', // six moves required
    '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', // stalemate
  ])assert.equal(await searchBoardMate(position,{workerFactory}),null);
});

test('the short endgame search allows promotion, captures, stalemate and draw defenses',()=>{
  const promotion=new Chess('7k/4P3/6K1/8/8/8/8/3R4 w - - 0 1');
  const proof=bareKingMate(promotion,900);
  assert.equal(proof.mateIn,1);
  assert.equal(promotion.move(proof.bestMove).san,'e8=Q#');
  for(const fen of [
    '7k/6Q1/8/8/8/8/4B3/5K2 b - - 0 1', // the king takes the hanging queen
    '7k/5Q2/6K1/8/8/8/P7/8 b - - 0 1', // stalemate
    '7k/8/8/8/8/5K2/B7/5Q2 w - - 99 55', // one ply until a draw
    '7k/8/8/8/8/5K2/p7/5Q2 w - - 0 1', // both sides have material
    '7k/8/8/8/8/8/P7/4K2R w K - 0 1', // leave castling to WASM
  ])assert.equal(bareKingMate(new Chess(fen),900),null);
});

test('require the correct sign, length, score type and final checkmate',()=>{
  const line={kind:'mate',value:2,san:['Qg1','Kh7','Qg7#']};
  assert.ok(isMateFinish(line));
  for(const change of [{value:-2},{value:1},{value:3},{kind:'cp'},{san:['Qg1','Kh7','Qg6+']}])
    assert.equal(isMateFinish({...line,...change}),false);
});

test('an aborted scan releases the worker without starting another search',async()=>{
  const controller=new AbortController();
  let opened=0,closed=0;
  const pending=searchBoardMate(cases[2][0],{signal:controller.signal,workerFactory(){
    opened++;
    return {postMessage(){},terminate(){closed++}};
  }});
  controller.abort();
  await assert.rejects(pending,{name:'AbortError'});
  assert.deepEqual([opened,closed],[1,1]);
});
