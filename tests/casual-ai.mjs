import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
import {Chess} from "../assets/chess.mjs";
const src=readFileSync("online.js","utf8");
const fields={},timers=new Map();
let serial=0,resets=0;
const el=id=>fields[id]??={textContent:"",setAttribute(){},scrollIntoView(){},click(){this.onclick()}};
const ctx={Chess,el,window:{},game:null,selected:"",paint(){},visible:true,busy:false,
  page:p=>assert.equal(p,"arena"),setTimeout(f,ms){timers.set(++serial,{f,ms});return serial},clearTimeout:k=>timers.delete(k)};
vm.runInNewContext(src.slice(src.indexOf("let practice ="),src.indexOf("function paint()"))+
  ";this.position=()=>practice;",ctx);
el("autoWarm").checked=true;
const game=ctx.game={id:"test",waiting:true,rated:false,kind:"queue"};
function fire(ms){
 const entry=[...timers.entries()].find(([,v])=>v.ms===ms);
 assert(entry);timers.delete(entry[0]);entry[1].f();
}
ctx.scheduleWarmup({...game,rated:true});
ctx.scheduleWarmup({...game,kind:"friend"});
el("autoWarm").checked=false;
ctx.scheduleWarmup(game);
assert.equal(timers.size,0);
el("autoWarm").checked=true;
ctx.scheduleWarmup(game);fire(8000);
ctx.practiceMove("e4");fire(320);
assert.equal(ctx.position().history().length,2);
ctx.practiceMove(ctx.position().moves()[0]);
game.waiting=false;
ctx.stopPractice();
assert.equal(ctx.position(),null);
assert.equal(timers.size,0);
ctx.game=null;
el("areset").onclick=()=>resets++;
el("instantAI").click();
assert.equal(el("amode").value,"engine");
assert.equal(resets,1);
ctx.window.inMatch=true;el("galleryAI").click();
assert.equal(resets,1);
console.log("PASS casual AI delay, move, handoff, opt-out, rated and private exclusion, Stockfish shortcut");
