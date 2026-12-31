import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { Chess, DEFAULT_POSITION } from "../assets/chess.mjs";
import { books } from "../books.js?v=65";

globalThis.window={academyLocalProfile:"local-test"};
const {personalGames117,dailyPick117,report117}=await import("../training117.js");
const monday=Date.UTC(2026,11,21)/86400000;
const game=(id,day=monday,score=80)=>({
  source:"game."+id,side:"b",day,all:{n:10,score},opening:{n:8,score:90},
  endgame:{n:2,score:45},blunders:1,coach99:{capture:[1,1],check:[2,0],mate:[0,0]},
  start:DEFAULT_POSITION,moves:"f2f3 e7e5 g2g4 b8c6"
});
function saved(id){
  const chess=new Chess();
  for(const move of ["f3","e5","g4"])chess.move(move);
  return {source:"game."+id,fen:chess.fen(),san:"Nc6",bestU:"d8h4",best:"Qh4#",loss:100};
}
test("the daily drill is a real blunder for the reviewed side with a legal Crownforge answer",()=>{
  const review=game(1),card=saved(1);
  const pick=dailyPick117([review],[card],monday);
  assert.equal(pick.card,card);
  assert.equal(pick.review,review);
  for(const bad of [{source:"mismatch"},{san:"Nf6"},{loss:2.49},{loss:NaN},
    {bestU:"d8a7"},{best:"Qh2"},{fen:"invalid"},{bestU:"b8c6",best:"Nc6"}]){
    assert.equal(dailyPick117([review],[{...card,...bad}],monday),undefined);
  }
  for(const bad of [{side:"w"},{blunders:0},{moves:"f2f3 g7g5"},{moves:"illegal"}]){
    assert.equal(dailyPick117([{...review,...bad}],[card],monday),undefined);
  }
});
test("same-day lock survives a solve and additional reviews, then rotates",()=>{
  const games=[game(1),game(2)],cards=[saved(1),saved(2)];
  const picked=dailyPick117(games,cards,monday);
  const last={key:picked.key,day:monday};
  picked.card.solved=12345;
  assert.equal(dailyPick117(games.concat(game(3)),cards.concat(saved(3)),monday,last).key,picked.key);
  assert.notEqual(dailyPick117(games,cards,monday+1,last).key,picked.key);
  assert.equal(dailyPick117(games,[],monday,last),undefined);
});
test("reports deduplicate main lines, ignore the historical example and date by Monday UTC",()=>{
  const chess=new Chess();
  const moves=books[0].line.split(" ").map(san=>chess.move(san).lan).join(" ");
  const all=[game(1),game(1),game(2),game(3),game(4,monday-1,60),game(5,monday-7,70),
    game(6,monday-4,80),game(7,monday-8,40),game(8,monday+1),{...game(9),moves}];
  const games=personalGames117(all,monday);
  assert.equal(games.length,7);
  const {now,previous,delta,strength,weakness}=report117(games,monday);
  assert.equal(now.games,3);
  assert.equal(previous.games,3);
  assert.deepEqual(report117(games,monday,true).now,previous,"Last week includes Sunday even when viewed Monday");
  assert.equal(delta,10);
  assert.match(strength,/Checks/);
  assert.match(weakness,/Captures/);
  assert.equal(report117([],monday).now.accuracy,null);
  assert.equal(report117([game(1)],monday).delta,null);
});
test("accuracy is weighted by move count",()=>{
  const {now}=report117([game(1),{...game(2),all:{n:30,score:40}}],monday);
  assert.equal(now.accuracy,50);
});
test("three clean recall drills unlock one permanent opening badge, including restored streaks",()=>{
  const source=readFileSync(new URL("../openings.js",import.meta.url),"utf8");
  const elements=new Map(), events=[];
  const element=id=>{
    if(!elements.has(id))elements.set(id,{id,style:{},value:"",classList:{toggle(){},contains(){return false;}},querySelectorAll(){return [];}});
    return elements.get(id);
  };
  let stored={1:{level:3,attempts:3,due:0}};
  const context={
    document:{getElementById:element,querySelectorAll:()=>[],addEventListener(){}},
    window:{scrollTo(){},dispatchEvent:e=>events.push(e.type)},
    localStorage:{getItem:()=>JSON.stringify(stored),setItem:(key,value)=>{stored=JSON.parse(value);}},
    Event,CustomEvent,clearTimeout(){},setTimeout(){}
  };
  runInNewContext(source,context);
  const lines=()=>context.window.openingMastery117();
  const drill=(flags="")=>{
    lines()[0].drill();
    runInNewContext(flags+";while(!finished)advance();",context);
  };
  assert.equal(lines()[1].earned,true);
  drill();
  drill("mistakes=1");
  drill("hints=1");
  assert.equal(lines()[0].streak,0);
  drill();drill();
  assert.equal(lines()[0].earned,false);
  drill();
  assert.match(element("feedback").textContent,/badge earned/);
  assert.equal(lines()[0].earned,true);
  drill("mistakes=1");
  assert.equal(stored[0].level,0);
  assert.equal(stored[0].mastered117,true);
  assert.equal(lines()[0].earned,true);
  assert.equal(lines()[2].earned,false);
  assert.ok(events.includes("save85"));
});
