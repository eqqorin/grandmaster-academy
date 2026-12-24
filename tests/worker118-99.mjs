// Local Web Push regression suite. No real subscriptions or network calls.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const code=file=>readFileSync(new URL("../"+file,import.meta.url),"utf8");
const scope="https://academy.invalid/chess/";
const uuid=()=>crypto.randomUUID(), owner=uuid(), device=uuid();
function worker(storage=new Map()){
  const handlers={},shown=[],badges=[],clients=[],opened=[],received=[];
  const caches={
    async open(name){
      assert.ok(!name.startsWith("gm-academy:"));
      return {
        match:()=>storage.has(name)?new Response(storage.get(name)):undefined,
        put:async(key,value)=>storage.set(name,await value.text())
      };
    },
    delete:async name=>storage.delete(name)
  };
  const self={
    addEventListener:(type,fn)=>{handlers[type]=fn;},
    navigator:{setAppBadge:n=>badges.push(n),clearAppBadge:()=>badges.push(0)},
    registration:{
      scope,getNotifications:async()=>shown.filter(n=>!n.closed),
      showNotification:async(title,options)=>shown.push({title,...options,close(){this.closed=true;}})
    },
    clients:{matchAll:async()=>clients,openWindow:async url=>{opened.push(url);}}
  };
  runInNewContext(code("worker118.js"),{self,caches,URL,Response,setTimeout,clearTimeout,MessageChannel});
  async function fire(type,event){
    let job;
    handlers[type]({...event,waitUntil:promise=>{job=promise;}});
    await job;
  }
  function client(profile,url=scope){
    return {url,focus(){this.focused=true;},postMessage(data,ports){
      if(data.type==="profile118")ports[0].postMessage(profile);
      else received.push(data);
    }};
  }
  const message=(data,source=client(owner))=>fire("message",{data,source});
  const bind=(override={})=>message({type:"push118",owner,device,admin:false,...override});
  const push=(override={})=>fire("push",{data:{json:()=>({
    id:uuid(),device,kind:"match",ref:"",title:"Academy",body:"Game ready",tag:uuid(),
    expires:Date.now()+60000,...override
  })}});
  const click=(notification=shown.at(-1))=>fire("notificationclick",{notification});
  const claim=(id,who=owner)=>message({type:"claim118",owner:who,id});
  return {clients,client,shown,opened,received,storage,badges,message,bind,push,click,claim,fire,self};
}
test("only enabled devices receive valid, unexpired and unique notifications",async()=>{
  const w=worker();
  await w.push();
  await w.bind();
  for(const bad of [{device:uuid()},{expires:Date.now()-1},{expires:"later"},{kind:"__proto__"},
                    {kind:"ticket"},{id:"/admin"},{device:null}])await w.push(bad);
  await w.fire("push",{data:null});
  assert.equal(w.shown.length,0);
  const id=uuid();
  await Promise.all([w.push({id}),w.push({id}),w.push()]);
  assert.equal(w.shown.length,2);
  assert.deepEqual(w.badges.slice(-2),[1,2]);
  await w.message({type:"seen118",owner:uuid()});
  assert.equal(w.badges.at(-1),2);
  await w.message({type:"seen118",owner});
  assert.equal(w.badges.at(-1),0);
  await w.push();
  assert.equal(w.badges.at(-1),1);
  await w.bind({owner:null,device:null});
  assert.ok(w.shown.every(n=>n.closed));
  assert.equal(w.storage.size,0);
  await w.push();
  assert.equal(w.shown.length,3);
});
test("logout and account switches invalidate old clicks, deliveries and admin privileges",async()=>{
  const w=worker();
  await w.bind({admin:true});
  await w.push({kind:"ticket",body:"PRIVATE"});
  assert.doesNotMatch(w.shown[0].body,/PRIVATE/);
  await w.bind();
  await w.click();
  assert.equal(w.opened.length,0);
  await w.push({kind:"ticket"});
  assert.equal(w.shown.length,1);
  const next=uuid();
  await w.push();
  await w.bind({device:next,owner:uuid()});
  await w.click();
  await w.push();
  assert.equal(w.shown.length,2);
  assert.equal(w.opened.length,0);
  await w.fire("pushsubscriptionchange",{});
  await w.push({device:next});
  assert.equal(w.shown.length,2);
});
test("a cold start carries only a one-use id and survives worker restarts",async()=>{
  const w=worker(),id=uuid();
  await w.bind();
  await w.push({kind:"dm",ref:"Knight",id,title:"PRIVATE",body:"PRIVATE"});
  assert.equal(w.shown.length,0);
  assert.doesNotMatch([...w.storage.values()].join(""),/Knight|PRIVATE/);
  await w.push({kind:"support",ref:"Knight",id,title:"PRIVATE",body:"PRIVATE",tag:"PRIVATE",url:"https://outside.invalid"});
  assert.doesNotMatch(JSON.stringify(w.shown[0]),/PRIVATE|Knight|outside/);
  assert.doesNotMatch([...w.storage.values()].join(""),/PRIVATE/);
  const next=worker(w.storage);
  await next.claim(id);
  assert.equal(next.received.length,0);
  await next.click(w.shown[0]);
  assert.deepEqual(next.opened,[scope+"?go=alert-"+id]);
  assert.equal(next.badges.at(-1),0);
  const app=worker(w.storage);
  await app.claim(id,uuid());
  await app.claim(uuid());
  assert.equal(app.received.length,0);
  await app.claim(id);
  await app.claim(id);
  assert.equal(app.received.length,1);
  assert.equal(app.received[0].kind,"support");
  assert.equal(app.received[0].ref,"");
  assert.equal(app.received[0].owner,owner);
  assert.equal(app.received[0].type,"route118");
});
test("an existing member tab is focused, unrelated windows and hostile refs are ignored",async()=>{
  const w=worker(),id=uuid();
  w.clients.push(w.client(uuid()),w.client(owner,scope+"puzzle/"),w.client(owner,scope+"index.html?go=home"));
  await w.bind();
  await w.push({id,ref:"https://outside.invalid",kind:"challenge"});
  await w.click();
  assert.equal(w.opened.length,0);
  assert.deepEqual(w.clients.map(c=>!!c.focused),[false,false,true]);
  assert.equal(w.received[0].type,"open118");
  await w.claim(id);
  assert.equal(w.received[1].ref,"");
});
test("same-tag replacements invalidate stale clicks and badges are optional",async()=>{
  const w=worker();
  w.self.navigator={};
  await w.bind();
  await w.push({tag:"latest"});
  await w.push({tag:"latest"});
  await w.click(w.shown[0]);
  assert.equal(w.opened.length,0);
  await w.click();
  assert.equal(w.opened.length,1);
});
test("only a clicked public announcement carries its plain display text",async()=>{
  const w=worker(),id=uuid();
  await w.bind();
  await w.push({id,kind:"announcement",title:"Tournament",body:"<b>Sunday</b>"});
  await w.click();
  await w.claim(id);
  assert.equal(w.received[0].title,"Tournament");
  assert.equal(w.received[0].body,"<b>Sunday</b>");
});

function app(){
  const id=uuid(), calls=[],sent=[],listeners={},windows={},nodes={};
  let signed=true,observe;
  const element=key=>nodes[key]??={
    style:{},append(){},remove(){},focus(){},before(){},querySelector(){return null;},
    classList:{add(){},contains:name=>name==="ready79"},
    click(){calls.push(key);},scrollIntoView(){},parentElement:{scrollIntoView(){},prepend(){}}
  };
  const worker={controller:{postMessage:m=>sent.push(m)},addEventListener:(key,fn)=>{listeners[key]=fn;}};
  const window={academyLocalProfile:owner,addEventListener:(key,fn)=>{windows[key]=fn;},
    page:name=>{windows.visit();calls.push(name);},dispatchEvent:e=>calls.push(e.detail),
    lobby85:{openNotification:key=>calls.push(["openGame",key])}
  };
  const context={window,document:{getElementById:element,createElement:element,querySelector:element,
      addEventListener(){}},navigator:{serviceWorker:worker},URLSearchParams,
    location:{hash:"",pathname:"/",search:"?go=alert-"+id},history:{replaceState:(_,__,path)=>calls.push(path)},
    signedIn:()=>signed,messages112:name=>calls.push(name),CustomEvent,
    MutationObserver:class {constructor(cb){observe=cb;}observe(){}disconnect(){observe=null;}},
    setTimeout(){},clearTimeout(){}};
  runInNewContext(code("routes118.js").replace(/^import .*$/gm,""),context);
  const route=(kind,extra={})=>listeners.message({source:worker.controller,data:{
    type:"route118",kind,owner,id,expires:Date.now()+60000,...extra
  }});
  const open=id=>listeners.message({source:worker.controller,data:{type:"open118",id}});
  return {id,window,windows,calls,sent,route,element,open,replaceWorker:()=>listeners.controllerchange(),
    flush:()=>observe?.(),logout:()=>{signed=false;}};
}
test("cold-start claims wait for verified member startup and are ignored for a stale or different session",()=>{
  const a=app();
  a.route("support");
  assert.deepEqual(a.calls,[]);
  a.windows.academyReady();
  assert.equal(a.sent[1].type,"claim118");
  assert.equal(a.sent[1].id,a.id);
  assert.equal(a.sent[1].owner,owner);
  assert.deepEqual(a.calls,["/"]);
  a.route("dm",{owner:uuid()});
  a.route("friend",{expires:Date.now()-1});
  a.window.inMatch=true;
  a.route("support");
  a.window.inMatch=false;
  a.windows.identityChanged();
  a.route("ticket");
  assert.deepEqual(a.calls,["/"]);
});
test("early taps wait for sign-in, retry worker handoff and reject stale game routes",()=>{
  const a=app(),id=uuid(),ref=uuid();
  a.open(id);
  assert.equal(a.sent.length,0);
  a.windows.academyReady();
  assert.equal(a.sent.at(-1).id,id);
  a.replaceWorker();
  assert.equal(a.sent.at(-1).id,id);
  a.calls.length=0;
  a.route("turn",{id,ref,owner:uuid()});
  a.route("turn",{id,ref,expires:Date.now()-1});
  a.window.inMatch=true;
  a.route("turn",{id,ref});
  a.window.inMatch=false;
  a.route("turn",{id,ref:"invalid"});
  assert.deepEqual(a.calls,[]);
  a.open(id);
  a.route("turn",{id,ref});
  assert.deepEqual(a.calls,[["openGame",ref]]);
  const n=a.sent.length;
  a.replaceWorker();
  assert.equal(a.sent.length,n);
});
test("all topic destinations use existing in-app controls and read-only game lookup",()=>{
  const a=app();
  a.windows.academyReady();
  for(const [kind,target] of Object.entries({
    search:"activityBell",challenge:"online",match:"online",turn:"online",dm:"circle",friend:"circle",
    support:"support",founder:"session",youtube:"lab",
    report:"training",
    registration:'[data-open115="analytics"]',
    ticket:"inboxTab116",announcement:"home"
  })){
    a.calls.length=0;
    const ref=kind==="dm"?"Knight":uuid();
    a.route(kind,{ref,title:"Today",body:"<b>Hello</b>"});
    if(kind==="match"||kind==="turn"){
      assert.deepEqual(a.calls,[["openGame",ref]],kind);
    }else assert.equal(a.calls.at(-1),target,kind);
    if(kind==="announcement")assert.equal(a.element("p").textContent,"<b>Hello</b>");
    if(kind==="challenge")assert.equal(a.element("roomCode").value,ref);
  }
  for(const kind of ["application","test","chest","streak","overtaken"]){
    a.calls.length=0; a.route(kind); assert.deepEqual(a.calls,[],kind);
  }
  a.element("adminPanel").hidden=true;
  a.calls.length=0;
  a.route("ticket");
  a.windows.visit();
  a.element("adminPanel").hidden=false;
  a.flush();
  assert.deepEqual(a.calls,["account"],"late admin response cannot steal focus");
});
test("an in-flight push cannot bypass a changed selection of topics",async()=>{
  const w=worker();
  await w.bind({topics:["support","friend"]});
  await w.push({kind:"support"});
  await w.bind({topics:["friend"]});
  assert.ok(w.shown[0].closed);
  await w.push({kind:"support"});
  assert.equal(w.shown.length,1);
  await w.push({kind:"friend"});
  assert.equal(w.shown.length,2);
});

test("Private board invitations keep only a scoped match ID and reject malformed destinations",async()=>{
  for(const valid of [true,false]){
    const w=worker(),id=uuid(),ref="custom:"+(valid?uuid():"../../admin");
    await w.bind();
    await w.push({id,kind:"challenge",ref});
    await w.click();
    assert.deepEqual(w.opened,[scope+"?go=alert-"+id]);
    await w.claim(id);
    assert.equal(w.received[0].ref,valid?ref:"");
  }
});
