// Run the production schedulers with a virtual clock, scoped game state and
// fake transports. No external hosts, real timers, member credentials or writes.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";

function block(file,start,end){
  const code=readFileSync(new URL("../"+file,import.meta.url),"utf8");
  const from=code.indexOf(start), to=code.indexOf(end,from+1);
  assert.ok(from>=0&&to>from,file+" scheduler");
  return code.slice(from,to);
}

function virtual(state){
  const timers=new Map();
  let id=0;
  return Object.assign({
    navigator:{onLine:true},document:{hidden:false},timers,
    setTimeout(fn,delay){timers.set(++id,{fn,delay});return id;},
    clearTimeout(n){timers.delete(n);},
    one(){
      assert.equal(timers.size,1);
      return timers.values().next().value;
    }
  },state);
}

test("game polls back off only on a healthy stream and retain fast recovery",()=>{
  const id="match";
  const game={id,white_ms:300000,black_ms:300000,seconds:300,side:"w"};
  const calls=[];
  const s=virtual({
    visible:true,online:true,game,seat:{id},performance:{now:()=>40000},
    lastHeartbeat:30000,displayedAt:39000,board:{turn:()=>"b"},
    live:()=>!game.waiting,trackingSearch:()=>!!game.waiting,
    lastHintRead:-Infinity,poll:null,busy:false,refreshDue:false,
    run:(op,args)=>calls.push([op,args.id])
  });
  runInNewContext(block("online.js","function readHint()","function canSend()"),s);
  s.schedule();
  assert.ok(s.one().delay>=5000&&s.one().delay<5500);
  s.board.turn=()=>"w";
  s.schedule();
  assert.ok(s.one().delay>=12000&&s.one().delay<13200);
  // A hinted change replaces the slow guard timer with a single immediate read.
  s.readHint();s.readHint();
  assert.equal(s.one().delay,0);
  s.one().fn();
  assert.deepEqual(calls,[["read",id]]);
  s.lastHintRead=39900;
  s.readHint();
  assert.equal(s.one().delay,350);
  s.document.hidden=true;
  assert.equal(s.interval(),30000);
  s.document.hidden=false;
  game.white_ms=16000;
  assert.equal(s.interval(),4000);
  s.board.turn=()=>"b";
  game.black_ms=15000;
  assert.equal(s.interval(),2200);
  game.black_ms=300000;
  s.seat=null;
  assert.equal(s.interval(),2200);
  s.lastHeartbeat=10000;
  assert.equal(s.interval(),900);
  s.online=false;
  s.board.turn=()=>"w";
  assert.equal(s.interval(),1200);
  s.online=true;
  game.waiting=true;
  assert.equal(s.interval(),4000);
  game.seconds=86400;
  assert.equal(s.interval(),60000);
  s.navigator.onLine=false;
  s.schedule();
  assert.equal(s.timers.size,0);
});

test("lobby throttles idle tabs, suspends inactive panels and wakes on interaction",()=>{
  const s=virtual({
    timer:null,enabled:true,window:{},lastUse:0,idle:false,connected:true,
    busy:false,active:()=>s.enabled&&!s.document.hidden,room:"global",
    burstUntil:new Map(),failures:0
  });
  runInNewContext(block("lounge96.js","function nextRead()","function reconcile(")+
    block("lounge96.js","function useLobby()","for(const type of"),s);
  s.nextRead();
  assert.ok(s.one().delay>=24000&&s.one().delay<26400);
  s.useLobby();
  assert.equal(s.one().delay,250);
  s.nextRead();
  assert.ok(s.one().delay>=3200&&s.one().delay<3520);
  s.burstUntil.set("global",Date.now()+15000);
  s.nextRead();
  assert.ok(s.one().delay>=1600&&s.one().delay<1760);
  s.document.hidden=true;
  s.nextRead();
  assert.equal(s.timers.size,0);
});

test("match chat pauses hidden reads without cancelling a post or retrying writes",async()=>{
  let pending,aborts=0;
  const ops=[];
  const s=virtual({
    timer:null,room:{id:"match"},view:"off",box:{open:false},readFailures:0,
    reading:null,sending:false,busy:value=>{s.sending=value;},sequence:0,
    pendingLines:new Map(),draw:()=>{},el:()=>({textContent:""}),
    AbortController,request(op,data,controller){
      ops.push(data.task);
      return new Promise((resolve,reject)=>{
        pending=resolve;
        controller?.signal.addEventListener("abort",()=>{aborts++;reject(Error("cancelled"));});
      });
    }
  });
  runInNewContext(block("contact.js","function chatDelay()","function setMatch(")+
    block("contact.js","function refreshChat()","document.addEventListener(\"visibilitychange\""),s);
  assert.equal(s.chatDelay(),20000);
  s.view="open";s.box.open=true;
  assert.equal(s.chatDelay(),1800);
  const waiting=s.sync();
  await s.sync();
  s.document.hidden=true;
  s.refreshChat();
  await waiting;
  assert.equal(aborts,1);
  assert.equal(s.timers.size,0);
  await s.sync();
  assert.deepEqual(ops,["chat_read"]);
  s.document.hidden=false;
  const writing=s.sync("ask");
  s.document.hidden=true;
  s.refreshChat();
  pending({});
  await writing;
  assert.equal(aborts,1);
  assert.equal(s.timers.size,0);
  assert.deepEqual(ops,["chat_read","chat_ask"]);
  s.document.hidden=false;
  s.refreshChat();
  pending({});
  await new Promise(resolve=>setImmediate(resolve));
  assert.deepEqual(ops,["chat_read","chat_ask","chat_read"]);
  assert.ok(s.one().delay>=1800&&s.one().delay<1980);
});
