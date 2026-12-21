// node tests/dna97.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Chess } from "../assets/chess.mjs";
globalThis.window={academyLocalProfile:"guest"};
const {normalizeDNA,measure,focus,noteDefense,buildTrack,grant}=await import("../dna97.js");
const bank=JSON.parse(readFileSync(new URL("../assets/problems.json",import.meta.url),"utf8"));
const state=normalizeDNA();
assert.deepEqual(state,{passed:[],goal:null,equipped:null,defense:[]});
assert.deepEqual(normalizeDNA({passed:[1000,1000,999],equipped:1500,goal:999,defense:[null]}),
  {passed:[1000],goal:null,equipped:null,defense:[]});
const fresh=measure({state});
assert.ok(Object.values(fresh).every(x=>!x.n&&x.percent===null));
assert.equal(focus(fresh),null);
const choice={side:"w",fen:"4r1k1/8/8/8/8/8/8/4K3 w - - 0 1",loss:0.1};
const forced={side:"w",fen:"6k1/8/8/8/8/7P/5PP1/4r1K1 w - - 0 1",loss:0.1};
assert.deepEqual(new Chess(forced.fen).moves(),["Kh2"]);
assert.equal(noteDefense(state,{source:"forced",rows:[forced]}),false);
assert.equal(noteDefense(state,{source:"x",rows:[choice]}),true);
assert.equal(noteDefense(state,{source:"x",rows:[choice,{...choice,loss:.65},forced,{...choice,loss:2}]}),true);
assert.deepEqual(state.defense,[{source:"x",side:"w",n:3,good:1}]);
const game={white:true,result:"0-1",seconds:600,reason:"Timeout",rated:false};
const stats=measure({state,reviews:[
  {source:"x",side:"w",opening:{n:1,score:0},endgame:{n:5,score:80}},
  {source:"y",side:"b",opening:{n:3,score:100},endgame:{n:0,score:0}}
],history:[{...game,id:1},{...game,id:2,white:false,result:"1-0"},
  {...game,id:3,result:"1-0"},{...game,id:4,seconds:86400},{...game,id:5,bot:true},
  {...game,id:6,result:"cancelled"},{...game,id:7,result:"1/2-1/2"}],
  attempts:[{theme:"mateIn3",clean:1,total:4},{theme:"fork",clean:3,total:4},
    {theme:"pin",clean:0,total:2},{theme:"courses",clean:1,total:1}]});
assert.deepEqual(stats.opening,{percent:75,n:4});
assert.deepEqual(stats.endgame,{percent:80,n:5});
assert.deepEqual(stats.tactics,{percent:50,n:6});
assert.deepEqual(stats.calculation,{percent:25,n:4});
assert.deepEqual(stats.defense,{percent:33,n:3});
assert.deepEqual(stats.clock,{n:4,losses:2,percent:50});
assert.equal(focus(stats)[0],"King safety");
assert.equal(focus({...stats,defense:fresh.defense})[0],"Find a forcing check");
assert.equal(noteDefense(state,{source:"x",rows:[{side:"b",fen:new Chess().fen(),loss:.2}]}),true);
assert.deepEqual(state.defense,[]);
for(let i=0;i<26;i++)noteDefense(state,{source:"s"+i,rows:[choice]});
assert.equal(state.defense.length,20);
assert.equal(state.defense[0].source,"s25");
for(const goal of [1000,1500,2000]){
  const wins={};
  const track=buildTrack(goal,bank,wins);
  assert.equal(track.ready,false);
  assert.equal(grant(state,track,new Set()),false);
  const play=r=>{
    const game=new Chess(r[1]);
    for(const move of r[2])game.move(move);
    assert.ok(Math.abs(r[3]-goal)<=300);
    assert.equal(wins[r[0]],undefined);
    wins[r[0]]="2026-12-21";
  };
  for(const topic of track.topics){
    assert.equal(topic.practice.length,track.count);
    topic.practice.forEach(play);
  }
  const ready=buildTrack(goal,bank,wins);
  assert.equal(ready.ready,true);
  const solved=new Set();
  for(const topic of ready.topics) {
    assert.equal(grant(state,ready,solved),false);
    play(topic.exam);
    solved.add(topic.exam[0]);
  }
  assert.equal(grant(state,ready,solved),true);
  assert.equal(grant(state,ready,solved),false);
}
assert.deepEqual(state.passed,[1000,1500,2000]);
assert.equal(state.equipped,1000);
console.log("Chess DNA: weighted samples, clock outcomes, defense, personalization and all three mastery tracks passed.");
