import {Chess} from "../assets/chess.mjs";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";
const source=readFileSync("academy.js","utf8");
const timer=readFileSync("campaign-clock.js","utf8").replace("export ","");
const pool=JSON.parse(readFileSync("assets/problems.json"));
const first=pool.find(r=>r[2].length===3);
const second=pool.find(r=>r[2].length===1);
const fields={},el=k=>fields[k]??={};
el("campaignClock").dataset={};
el("campaignClock").querySelector=el;
const state={wins:{},tries:{},days:{},bonus:15,rating:1000,questClaims:{"older":true}};
let ms=0,wall=0,id=0;
const jobs=new Map();
const context=vm.createContext({el,Chess,state,first,second,window:{},document:{addEventListener(){}},
  performance:{now:()=>ms},Date:{now:()=>wall},setInterval:fn=>{jobs.set(++id,fn);return id},
  clearInterval:n=>jobs.delete(n),requestAnimationFrame(){},persist(){},unlock(){},draw(){},day:()=>"today",
  title:t=>t,tips:{},page(){},xp:()=>Object.keys(state.wins).length*10+state.bonus});
const run=s=>vm.runInContext(s,context);
const section=(a,b)=>source.slice(source.indexOf(a),source.indexOf(b,source.indexOf(a)));
run(timer+"\n"+section("let exam =","const attempts =")+"\nlet battle=null;\n"+
 section("function bookmark85","window.resumeLesson85")+section("window.reward =","const tips =")+section("function restart(","function draw()")+
 section("function submit(","el(\"spar\").onclick")+section('el("again").onclick','el("motif").onchange')+
 'exam=[first,second];item=first;restart("trial:0");');
const advance=n=>{ms+=n;wall+=n;for(const fn of jobs.values())fn()};
const submit=i=>run("submit(game.moves({verbose:true}).find(m=>m.lan===item[2]["+i+"]))");
assert.equal(el("time").textContent,"0:30");
advance(25000);submit(0);
assert.equal(el("time").textContent,"0:05");
assert.equal(el("campaignClock").dataset.urgent,"true");
advance(4999);submit(2);
assert.equal(state.bonus,20);
assert.equal(jobs.size,0);
assert.equal(state.wins[first[0]],"today");
const saved = id=>state.questClaims["speed:trial:0:"+id];
assert.equal(saved(first[0]).ms,29999);
assert.equal(saved(first[0]).bonus,5);
el("again").onclick();
assert.match(el("[role=status]").textContent,/Practice only/);
assert.equal(jobs.size,0);
advance(500);submit(0);submit(2);
assert.equal(saved(first[0]).ms,29999);
assert.equal(el("time").textContent,"29.999s");
assert.equal(state.bonus,20);
el("continue").onclick();
assert.equal(el("time").textContent,"0:30");
ms+=30000;submit(0);
assert.equal(saved(second[0]).ms,30000);
assert.equal(saved(second[0]).bonus,0);
assert.equal(state.wins[second[0]],"today");
el("again").onclick();advance(300);submit(0);
assert.equal(saved(second[0]).ms,30000);
assert.equal(state.bonus,20);
// Reload the saved study state. The lock must survive serialization.
const copy=JSON.parse(JSON.stringify(state));
context.copy=copy;
run('const restored=campaignClock(el("campaignClock"),copy);restored.begin("trial:0",second[0])');
assert.equal(run("restored.finish(false)"),false);
assert.equal(copy.bonus,20);
assert.equal(jobs.size,0);
run('restart("guardian:0")');el("tip").onclick();advance(1200);submit(0);
el("again").onclick();advance(100);submit(0);
assert.equal(state.questClaims["speed:guardian:0:"+second[0]].ms,1200);
assert.equal(state.bonus,20);
run('restart("weekly:2026-12-14")');
run('submit(game.moves({verbose:true}).find(m=>m.lan!==item[2][0]&&!m.san.endsWith("#")))');
submit(0);assert.equal(state.bonus,20);
assert.equal(state.questClaims["speed:weekly:2026-12-14:"+second[0]].assisted,true);
run('restart("weekly:2026-12-21");speed.visibility(false)');wall+=35000;
run("speed.visibility(true)");submit(0);assert.equal(state.bonus,20);
assert.equal(state.questClaims["speed:weekly:2026-12-21:"+second[0]].ms,35000);
run('restart("weekly:2026-12-28")');advance(600);submit(0);
assert.equal(state.bonus,25);
assert.equal(saved(second[0]).ms,30000);
assert.equal(state.questClaims.older,true);
assert.equal(state.rating,1000);
run("restart()");assert(el("campaignClock").hidden);assert.equal(jobs.size,0);
console.log("PASS first-finish lock, faster replay, reload, expired time, assisted solves, mastery, new events and weekly rollover");
