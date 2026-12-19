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
 section("window.reward =","const tips =")+section("function restart(","function draw()")+
 section("function submit(","el(\"spar\").onclick")+section('el("again").onclick','el("motif").onchange')+
 'exam=[first,second];item=first;restart(true);');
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
el("again").onclick();submit(0);submit(2);
assert.equal(state.bonus,20);
el("continue").onclick();
assert.equal(el("time").textContent,"0:30");
ms+=30000;submit(0); // Deadline applies even when the browser delayed the interval.
assert.equal(el("time").textContent,"0:00");
assert.equal(state.wins[second[0]],"today");
assert.equal(state.bonus,20);
el("again").onclick();el("tip").onclick();submit(0);
assert.equal(state.bonus,20);
el("again").onclick();
run('submit(game.moves({verbose:true}).find(m=>m.lan!==item[2][0]&&!m.san.endsWith("#")))');
submit(0);assert.equal(state.bonus,20);
el("again").onclick();run("speed.visibility(false)");wall+=35000;
run("speed.visibility(true)");submit(0);assert.equal(state.bonus,20);
el("again").onclick();submit(0);
assert.equal(state.bonus,25);
assert.equal(state.questClaims.older,true);
assert.equal(state.rating,1000);
run("restart()");assert(el("campaignClock").hidden);assert.equal(jobs.size,0);
console.log("PASS multi-move deadline, final warning, expiry, mastery, hints, errors, background, retry, unique XP and untimed reset");
