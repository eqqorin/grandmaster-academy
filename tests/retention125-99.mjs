import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {test} from "node:test";
import assert from "node:assert/strict";


const source=["signals125.js","analytics115.js"].map(file=>
  readFileSync(new URL("../"+file,import.meta.url),"utf8")).join("\n")
  .replace(/^import .*$/gm,"").replace(/^export /gm,"");

function fixture({optOut=false,gpc=false,dnt="0",open=true,member=true}={}){
  const sent=[],window=new EventTarget(),document=new EventTarget();
  let clock=Date.UTC(2026,11,21,10);
  class UtcClock extends Date {static now(){return clock;}}
  document.getElementById=()=>null;
  const state={window,document,queueMicrotask,Date:UtcClock,
    signedIn:()=>member,localStorage:{getItem:()=>optOut?"1":null},
    navigator:{globalPrivacyControl:gpc,doNotTrack:dnt},
    rpc:async (name,body)=>{sent.push(JSON.parse(JSON.stringify({name,body})));return {open};},
    startHealth123:()=>()=>{}};
  runInNewContext(source+"\ninitAnalytics115();",state);
  const event=(type,detail)=>window.dispatchEvent(Object.assign(new Event(type),{detail}));
  event("academyReady");
  return {event,document,sent,advance:n=>clock+=n,stop:()=>{optOut=true;}};
}

test("retention respects device choice, browser privacy, sign-in, visibility and logout",()=>{
  for(const settings of [{gpc:true},{optOut:true},{dnt:"1"},{dnt:"yes"},{member:false}]){
    const t=fixture(settings);
    t.event("solved123");
    t.event("visit","online");
    assert.deepEqual(t.sent,[]);
  }
  const t=fixture();
  t.document.hidden=true;
  t.event("sprintSolved125");
  t.document.hidden=false;
  t.event("identityChanged");
  t.event("liveStart");
  assert.equal(t.sent.length,1);
  const p=fixture();
  p.stop();
  p.event("trioSolved125");
  assert.equal(p.sent.length,1);
});

test("only activity codes are sent, with deduplication and no inferred idle time",async()=>{
  const t=fixture();
  await new Promise(resolve=>setImmediate(resolve));
  t.event("visit","lab");
  t.event("solved123",{name:"private",moves:["a2a3"]});
  t.event("solved123");
  t.advance(120000);
  assert.equal(t.sent.length,4);
  t.document.dispatchEvent(new Event("pointerdown"));
  t.document.dispatchEvent(new Event("keydown"));
  assert.deepEqual(t.sent,["active","puzzlelist","puzzles","completed","active"].map(feature=>({
    name:"academy_retention125",body:{op:"track",payload:{feature}}
  })));
  const old=fixture({open:false});
  await new Promise(resolve=>setImmediate(resolve));
  old.advance(1800000);
  old.document.dispatchEvent(new Event("pointerdown"));
  old.event("visit","lab");
  old.event("rushSolved125");
  assert.deepEqual(old.sent.map(r=>r.body.payload.feature),["active","rush"]);
  old.advance(86400000);
  old.document.dispatchEvent(new Event("pointerdown"));
  assert.equal(old.sent.at(-1).body.payload.feature,"active");
});

test("revisiting a category updates a first session, idle repeats and stale tabs do not",async()=>{
  const t=fixture();
  await new Promise(resolve=>setImmediate(resolve));
  for(const page of ["online","online","lab","online"])t.event("visit",page);
  t.document.hidden=true;
  t.event("visit","lab");
  t.advance(90000);
  t.document.dispatchEvent(new Event("keydown"));
  t.document.hidden=false;
  t.event("identityChanged");
  t.document.dispatchEvent(new Event("pointerdown"));
  assert.deepEqual(t.sent.map(row=>row.body.payload.feature),["active","online","puzzlelist","online"]);
});

test("study, timed starts and Double Take use generic activity signals",async()=>{
  const t=fixture();
  const option={dataset:{solved:"false"}};
  t.document.closest=selector=>selector==="#double97 .dtOption"?option:null;
  t.document.dispatchEvent(new Event("click"));
  await Promise.resolve();
  assert.deepEqual(t.sent.map(r=>r.body.payload.feature),["active","puzzles"]);
  t.document.dispatchEvent(new Event("click"));
  option.dataset.solved="true";
  await Promise.resolve();
  assert.equal(t.sent.at(-1).body.payload.feature,"completed");
  const r=fixture();
  for(const event of ["sprintMenu125","sprintStarted125","rushStarted125","studySolved66"]) r.event(event);
  assert.deepEqual(r.sent.map(row=>row.body.payload.feature),["active","puzzlelist","youtube","rush","lessons","completed"]);
});
