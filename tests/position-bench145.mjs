// Measure the real validator against its predecessor on identical legal histories.
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
import {createPositionCache} from '../supabase/functions/academy-public/position-cache145.js';
function legacy(history,side,move){
  const board=new Chess();
  for(const u of history)board.move(u);
  assert.equal(board.turn(),side);
  const m=board.moves({verbose:true,square:move.slice(0,2)}).find(x=>x.lan===move);
  assert.ok(m);board.move(m);return board.isGameOver();
}
const games=[];
let rng=145;
const random=n=>((rng=Math.imul(rng,1664525)+1013904223)>>>0)%n;
for(let j=0;j<15;j++){
 const g=new Chess(),sequence=[];
 for(let i=0;i<100&&!g.isGameOver();i++){
   const moves=g.moves({verbose:true}),p=moves[random(moves.length)];
   sequence.push({history:sequence.map(x=>x.move),side:g.turn(),move:p.lan});g.move(p);
 }
 games.push(sequence);
}
let oldMs=0,newMs=0,count=0;
const cache=createPositionCache();
for(let ply=0;ply<100;ply++)for(let j=0;j<games.length;j++){
  const row=games[j][ply];if(!row)continue;
  let a=performance.now();const end=legacy(row.history,row.side,row.move);oldMs+=performance.now()-a;
  a=performance.now();const actual=cache.validate(Chess,String(j),row.history,row.side,row.move);newMs+=performance.now()-a;
  assert.equal(Boolean(actual.outcome),end);count++;
}
console.log(JSON.stringify({checked:count,legacyMs:Math.round(oldMs),cachedMs:Math.round(newMs),ratio:Number((oldMs/newMs).toFixed(2)),scope:'isolated local chess validation only, not HTTP or database latency'}));
