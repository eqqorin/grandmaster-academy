import test from "node:test";
import assert from "node:assert/strict";
import {startHealth123} from "../health123.js";
import {project} from "../config.js";

test("Health batches honor privacy and visibility, avoid match traffic and exclude raw client data", async t=>{
  const originals=new Map();
  const mock=(key,value)=>{
    originals.set(key,Object.getOwnPropertyDescriptor(globalThis,key));
    Object.defineProperty(globalThis,key,{value,configurable:true});
  };
  t.after(()=>{for(const [key,entry] of originals){
    if(entry)Object.defineProperty(globalThis,key,entry);
    else delete globalThis[key];
  }});
  const events=new EventTarget(),doc=new EventTarget(), observers={}, timers=new Set(),sent=[];
  const tick=()=>{for(const fn of Array.from(timers)){timers.delete(fn);fn();}};
  mock("window",events);
  mock("document",doc);
  mock("navigator",{onLine:true});
  mock("setTimeout",fn=>{timers.add(fn);return fn;});
  mock("clearTimeout",fn=>timers.delete(fn));
  mock("PerformanceObserver",class{
    static supportedEntryTypes=["resource","longtask"];
    constructor(cb){this.run=cb;}
    observe({type}){this.type=type;observers[type]=list=>this.run({getEntries:()=>list});}
    disconnect(){delete observers[this.type];}
  });
  let consent=false;
  const sync=startHealth123(()=>consent,async(op,payload)=>sent.push({op,payload}));
  events.dispatchEvent(new Event("academyReady"));
  events.dispatchEvent(new Event("error"));
  tick();
  assert.deepEqual(sent,[]);
  consent=true;sync();
  const startTime=performance.now()+1;
  const visit=new Event("visit");
  visit.detail="private string";events.dispatchEvent(visit);
  const entry={startTime,duration:1756.1,responseStatus:503};
  observers.resource([
    {...entry,name:project+"/rest/v1/rpc/academy_health123"},
    {...entry,name:"https://invalid.example/private"},
    {...entry,name:project+"/rest/v1/rpc/academy_chat113?text=private"}
  ]);
  observers.longtask([{startTime,duration:51},{startTime,duration:357.2}]);
  events.dispatchEvent(new Event("error"));
  events.dispatchEvent(new Event("unhandledrejection"));
  events.inMatch=true;tick();assert.equal(sent.length,0);
  events.inMatch=false;doc.hidden=true;tick();assert.equal(sent.length,0);
  doc.hidden=false;tick();assert.equal(sent.length,1);
  const {op,payload}=sent[0];
  assert.equal(op,"batch");
  assert.doesNotMatch(JSON.stringify(payload),/private|http|chat|text|\.co/);
  assert.deepEqual(payload.rows[0],{area:"other",metric:"rpc",count:1,ms:1756,peak:1756});
  assert.deepEqual(payload.rows.map(x=>x.metric),["rpc","slow","failure","stall","error","rejection"]);
  events.dispatchEvent(new Event("error"));
  consent=false;sync();tick();
  assert.equal(sent.length,1);
  assert.deepEqual(observers,{});
  consent=true;sync();
  events.dispatchEvent(new Event("error"));
  events.dispatchEvent(new Event("identityChanged"));tick();
  assert.equal(sent.length,1);
});
