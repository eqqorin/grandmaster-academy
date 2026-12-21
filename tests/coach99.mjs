// node --test tests/coach99.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Chess} from "../assets/chess.mjs";
const memory=new Map();
globalThis.window=Object.assign(new EventTarget(),{academyLocalProfile:"test-player"});
globalThis.localStorage={getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)};
globalThis.document={};
const {decisions,history99,summarize,compareWeeks,followUp,indexOpenings,openingGame,openingGroups,workoutRows}=await import("../coach99.js");
const monday=Date.UTC(2026,11,21)/86400000;
const record=(source,extra={})=>({source,day:monday,side:"w",result:"1-0",all:{n:20,score:85},blunders:1,
  opening:{n:10,score:70},endgame:{n:10,score:100},...extra});
const analyses=[
  {turn:2,san:"Nf3",best:"Qxd5",played:"g1f3",bestU:"d1d5",loss:1.3},
  {turn:3,san:"d3",best:"Bxf7+",played:"d2d3",bestU:"c4f7",loss:.2},
  {turn:8,san:"Qh4",best:"Qxf7#",played:"h5h4",bestU:"h5f7",loss:4,fen:"r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 8"},
  {turn:16,san:"Kf1",best:"Re8+",played:"e1f1",bestU:"e2e8",loss:5}
];
test("Review memory classifies checks, captures and mate exactly once per decision",()=>{
  const s=decisions(analyses);
  assert.deepEqual(s.capture,[2,1]);
  assert.deepEqual(s.mate,[1,1]);
  assert.deepEqual(s.check,[1,1]);
  assert.deepEqual(s.problem,[8,"Qh4","h5f7"]);
  const correct=decisions([{...analyses[2],san:"Qg7#"}]);
  assert.deepEqual(correct.mate,[1,0]);
  assert.equal(summarize([]).accuracy,null);
  assert.equal(summarize([record("older")]).captures,null);
});
test("Review event enriches only the matching side, with no writes during live matches",async()=>{
  const key="gm84:test-player:memory85";
  const rows=analyses.map(r=>({...r,side:"w"}));
  const fire=async()=>{
    window.dispatchEvent(new CustomEvent("reviewCardsChanged",{detail:{source:"one",rows}}));
    await Promise.resolve();
  };
  memory.set(key,JSON.stringify([record("one",{all:{n:4,score:76}})]));
  window.inMatch=true;await fire();
  assert.equal(JSON.parse(memory.get(key))[0].coach99,undefined);
  window.inMatch=false;await fire();await fire();
  const entries=JSON.parse(memory.get(key));
  assert.equal(entries.length,1);
  assert.deepEqual(entries[0].coach99.capture,[2,1]);
  memory.set(key,JSON.stringify([record("one",{all:{n:4,score:76},side:"b"})]));
  await fire();assert.equal(JSON.parse(memory.get(key))[0].coach99,undefined);
});
test("Weekly comparison uses the original review day, weighted move counts and matched samples",()=>{
  const games=history99([
    record("first",{all:{n:10,score:50},coach99:decisions(analyses)}),
    record("first",{day:monday-1}),record("second",{all:{n:30,score:100},blunders:2}),
    record("third",{day:monday-1}),record("old",{day:monday-8}),
    record("future",{day:monday+3}),null,{}
  ],monday);
  const [last,now]=compareWeeks(games,monday);
  assert.equal(last.games,1);
  assert.equal(last.captures,null);
  assert.equal(now.games,2);
  assert.equal(now.n,40);
  assert.equal(now.accuracy,87.5);
  assert.equal(now.blunders,7.5);
  assert.equal(now.captures,1);
  assert.equal(now.strength.key,"endgame");
  assert.equal(now.weak.skill,"mate");
});
test("A follow-up excludes the baseline, reruns and games without matching opportunities",()=>{
  const goal={skill:"capture",sources:["a"],n:8,missed:4,day:monday};
  const first=record("a",{coach99:decisions(analyses)});
  const older=record("b",{coach99:decisions(analyses),day:monday-1});
  assert.equal(followUp([first,older,record("c")],goal).current,null);
  const later=record("next",{coach99:{capture:[4,1]}});
  const check=followUp([first,older,later],goal);
  assert.equal(check.prior,50);
  assert.equal(check.current,25);
  assert.equal(check.now.n,4);
  assert.equal(followUp([],{}),null);
});
test("Opening families require completed book lines and distinguish both sides",()=>{
  const book=readFileSync(new URL("../assets/c.tsv",import.meta.url),"utf8").trim().split(/\r?\n/).slice(1)
    .map(row=>{const [eco,name,pgn]=row.split("\t");return {eco,name,pgn};});
  const index=indexOpenings(book),game=new Chess(),start=game.fen();
  const moves=["e4","e5","Nf3","Nc6","Bc4","Bc5","d3"].map(s=>game.move(s).lan).join(" ");
  const a=record("a",{start,moves,coach99:{problem:[4,"d3","c2c3"]}});
  const b=record("b",{start,moves,side:"b",result:"0-1"});
  const groups=openingGroups([a,b,{...a,result:"*"},{...b,result:"1/2-1/2"}],index);
  assert.equal(groups.length,2);
  assert.equal(groups[0].name,"Italian Game");
  assert.equal(groups[0].problem.best,"c3");
  assert.equal(groups[0].problem.number,"4.");
  assert.equal(groups[0].wins,1);assert.equal(groups[0].losses,0);
  assert.equal(groups[1].wins,1);assert.equal(groups[1].draws,1);
  assert.equal(openingGame({...a,start:game.fen()},index),null);
  assert.equal(openingGame({...a,moves:"bad data"},index),null);
  assert.equal(openingGame(a,new Map()).name,"1. e4 e5");
});
test("Workouts use unique verified legal lines and avoid completed puzzles",()=>{
  const bank=JSON.parse(readFileSync(new URL("../assets/problems.json",import.meta.url),"utf8"));
  for(const kind of ["mate","capture","check","blunder"]){
    const first=workoutRows(bank,kind,1000,{},monday,3);
    const won=Object.fromEntries(first.map(row=>[row[0],"done"]));
    const second=workoutRows(bank,kind,1000,won,monday,3);
    assert.equal(new Set([...first,...second].map(row=>row[1])).size,6);
    for(const row of second){
      const game=new Chess(row[1]);
      const sans=row[2].map(m=>game.move(m).san);
      if(kind==="mate")assert.match(sans[0],/#$/);
      if(kind==="capture")assert.match(sans[0],/x/);
      if(kind==="check")assert.match(sans[0],/\+$/);
    }
  }
});
