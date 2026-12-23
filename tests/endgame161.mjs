import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
import {canTrain,preservingMove,tablebaseTurn} from '../tablebase-drill161.js';
const mate='7k/8/5KQ1/8/8/8/8/8 w - - 0 1';
const data=(fen,category,choose)=>({category,claim:false,moves:new Chess(fen).moves({verbose:true}).map(m=>({uci:m.lan,san:m.san,category:choose(m)}))});
test('only verified wins and draws are trained; wrong moves are not applied',async()=>{
 const initial=data(mate,'win',m=>m.san.endsWith('#')?'win':'draw');
 assert.equal(canTrain(initial),true);assert.equal(canTrain({...initial,claim:true}),false);assert.equal(canTrain({...initial,category:'loss'}),false);
 const bad=initial.moves.find(m=>m.category==='draw');
 const win=initial.moves.find(m=>m.category==='win');
 assert.equal(preservingMove(initial,bad.uci).accepted,false);
 assert.deepEqual(await tablebaseTurn(mate,initial,bad.uci,()=>assert.fail('network called')),{accepted:false,category:'draw'});
 assert.deepEqual(await tablebaseTurn(mate,initial,win.uci,()=>assert.fail('network called')),{accepted:true,line:[win.uci],terminal:true});
});
test('the opponent response preserves its verified outcome; inconsistent data cannot advance',async()=>{
 const fen='7k/8/8/8/8/4K3/5PP1/1R6 w - - 0 1';
 const initial=data(fen,'win',()=> 'win'),chosen=initial.moves.find(m=>m.san==='Rb2');
 assert.ok(chosen);
 let n=0;
 const result=await tablebaseTurn(fen,initial,chosen.uci,async f=>data(f,++n===1?'loss':'win',()=>n===1?'loss':'win'));
 assert.equal(result.accepted,true);assert.equal(result.line.length,2);assert.equal(result.next.category,'win');
 await assert.rejects(tablebaseTurn(fen,initial,chosen.uci,async f=>data(f,'draw',()=> 'draw')),/could not be verified/);
});
