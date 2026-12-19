import {Chess} from "../assets/chess.mjs";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import vm from "node:vm";
const src=readFileSync("sprint.js","utf8").replace(/^import .*$/gm,"");
const html=readFileSync("index.html","utf8"), fields={}, events={}, doc={};
function make(tag){
 return {tag,children:[],dataset:{},classList:{toggle(){},add(){}},setAttribute(){},scrollIntoView(){},append(n){this.children.push(n)},replaceChildren(){this.children=[]}};
}
function el(id){assert(html.includes('id="'+id+'"'),id);return fields[id]??=make('div')}
el("sprintPeriod").value="day";
const player={handle:"Alpha",place:1,average:1800,percentile:100,solves:1,code:"US",medal:1,mine:true};
let token=null, selected, sent=[],open=false,fail=false,clock=0,tick;
const fen="7k/8/6K1/8/8/8/Q7/8 w - - 0 1";
const ctx={Chess,performance:{now:()=>clock},setInterval(fn){tick=fn},clearInterval(){tick=null},
 document:{getElementById:el,createElement:make,addEventListener:(k,f)=>doc[k]=f},
 window:{addEventListener:(k,f)=>events[k]=f,openAcademyPlayer:name=>selected=name},
 access:async()=>token,flag:()=>"🇺🇸 ",rpc:async(n,b,t)=>{
   if(n==="sprint_board"){
     assert(["day","week","all"].includes(b.span));
     return {day:"2026-12-19",account:!!token,named:!!token,ready:true,attempts:sent.map((m,i)=>({slot:i+1,status:"solved",elapsed:1800})),mine:token?player:null,leaders:[player],entrants:1,medal:token?1:null,profile:player,profileMedal:1};
   }
   assert.equal(t,"session");assert.equal(n,"sprint_play");
   assert.deepEqual(Object.keys(b).sort(),["event_date","played","puzzle_no"]);
   if(fail)throw Error("offline");
   if(!b.played){
     if(open&&clock>=30000)return {status:"expired",elapsed:30000};
     open=true;return {fen,remaining:30000,status:"open"};
   }
   open=false;sent.push(b.played);return {status:"solved",elapsed:1800};
 }};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
vm.runInNewContext(src,ctx);
events.visit({detail:"sprint"});await flush();
assert.equal(el("sprintStart").textContent,"Sign in");
el("sprintLeaders").children[0].onclick();assert.equal(selected,"Alpha");
token="session";events.identityChanged();await flush();
assert.equal(el("sprintMine").dataset.podium,"1");
assert.match(el("sprintMine").children[0].textContent,/100 percentile/);
await el("sprintStart").onclick();
assert.equal(el("sprintBoard").children.length,64);
assert.equal(el("sprintClock").textContent,"0:30");
const click=s=>el("sprintBoard").children.find(b=>b.dataset.square===s).onclick();
click("a2");click("b4");assert.equal(sent.length,0);
click("a8");click("a8");await flush();
assert.deepEqual(sent,["a2a8"]);assert.equal(el("sprintStart").textContent,"Start puzzle 2 of 5");
await el("sprintStart").onclick();
clock=30000;tick();await flush();assert.match(el("sprintStatus").textContent,/expired/);
fail=true;await el("sprintStart").onclick();assert.match(el("sprintStatus").textContent,/unconfirmed/);
fail=false;await el("sprintRefresh").onclick();assert(!el("sprintStart").hidden);
for(const span of ["week","all"]){el("sprintPeriod").value=span;await el("sprintPeriod").onchange()}
const root=make("div");root.isConnected=true;
await events.sprintProfile({detail:{handle:"Alpha",root}});
assert.equal(root.dataset.podium,"1");
events.visit({detail:"home"});assert.equal(tick,null);
console.log("PASS guest, verified start, board, one submission, expiry, recovery, rankings, medals and profile links");
