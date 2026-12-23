import {test} from "node:test";
import assert from "node:assert/strict";
import {compareTen,recurring,splits,readGhost,ghostScore} from "../metrics200.js";

test("weighted rates, two distinct windows, no invented baseline",()=>{
  const games=Array.from({length:23},(_,i)=>({all:{n:i<10?40:20},blunders:1}));
  assert.deepEqual(compareTen(games).map(x=>x.rate),[2.5,5]);
  assert.equal(compareTen(games.slice(0,9))[1].rate,null);
});
test("repeated motifs require distinct games and respect recall intervals",()=>{
  const c={source:"a",theme:"Fork",fen:"pos1",bestU:"f3g5"};
  assert.equal(recurring([c,c],55),undefined);
  const due={...c,source:"b",fen:"pos2",solved:1,dueDay:56};
  assert.deepEqual(recurring([c,c,due],55).cards,[c]);
  assert.deepEqual(recurring([c,due],56).cards,[c,due]);
});
test("opening splits follow side, actual clock and prefix",()=>{
  const g={clock:"5 + 0",side:"Black",moves:["e4","c5"],outcome:"W"};
  const all=[g,{...g,outcome:"D"},{...g,side:"White"},{...g,clock:"1 + 0"}];
  assert.deepEqual(splits(all,g.clock,g.side,["e4"]),[{move:"c5",W:1,D:1,L:0,n:2,win:50}]);
  assert.deepEqual(splits(all,"","",["d4"]),[]);
});
test("timed ghost replays exact splits, discards damaged data",()=>{
  assert.deepEqual(readGhost("[99,42]"),[]);
  assert.deepEqual(readGhost("bad"),[]);
  const run=readGhost("[110,420,600]");
  assert.deepEqual([0,110,419,420,800].map(ms=>ghostScore(run,ms)),[0,1,1,2,3]);
});
