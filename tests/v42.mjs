import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync,statSync} from "node:fs";
import {Chess} from "../assets/chess.mjs";
const read=p=>readFileSync(p,"utf8");
const g=new Chess();
assert.equal(g.perft(3),8902);
for(const m of "e4 a6 e5 d5".split(" ")) g.move(m);
assert(g.move("exd6").isEnPassant());
assert(!g.get("d5"));
assert(new Chess("4k3/8/8/8/8/8/8/4K2R w K - 0 1").move("O-O").isKingsideCastle());
assert.throws(()=>new Chess("k4r2/8/8/8/8/8/8/4K2R w K - 0 1").move("O-O"));
assert.equal(new Chess("7k/P7/8/8/8/8/8/7K w - - 0 1").move("a8=N").promotion,"n");
assert(new Chess("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1").isStalemate());
assert(new Chess("7k/8/8/8/8/8/8/7K w - - 0 1").isInsufficientMaterial());
assert(new Chess("7k/8/8/8/8/8/R7/7K w - - 100 51").isDrawByFiftyMoves());
g.reset();
for(const m of "Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8".split(" ")) g.move(m);
assert(g.isThreefoldRepetition());
console.log("PASS move generation and special rules");
const scope="https://example.org/academy/", events={}, removed=[];
const cache={match:async url=>url};
let navigationSignal;
const context={URL,Request,Response,Headers,AbortController,clearTimeout,
 setTimeout:fn=>setTimeout(fn,10),
 fetch:(_url,{signal})=>{navigationSignal=signal;return new Promise(()=>{});},
 self:{registration:{scope},addEventListener:(k,f)=>events[k]=f,
 clients:{claim(){}},skipWaiting(){}},caches:{open:async()=>cache,keys:async()=>["other","gm-academy:"+scope+":94","gm-academy:"+scope+":95"],delete:n=>removed.push(n)}};
const urls=vm.runInNewContext(read("sw.js")+";urls",context);
let bytes=0;
for(const u of urls){
 assert(u.startsWith(scope));
 const file=decodeURIComponent(new URL(u).pathname.slice(9));
 bytes+=statSync(file.endsWith("/")?file+"index.html":file||"index.html").size;
}
for(const [,link] of read("index.html").matchAll(/(?:href|src)="([^"]+)"/g))assert(link==="https://gmacademy.app/"||urls.has(new URL(link,scope).href),link);
for(const icon of JSON.parse(read("app.webmanifest")).icons){
 const b=readFileSync(icon.src);
 assert.equal(b.readUInt32BE(16)+"x"+b.readUInt32BE(20),icon.sizes);
}
let response;
events.fetch({request:{method:"GET",mode:"navigate",url:scope+"?account=1"},respondWith:p=>response=p});
assert.equal(await response,scope+"index.html");
assert.equal(navigationSignal.aborted,true);
context.fetch = async () => new Response("Fresh page",{headers:{"Content-Encoding":"gzip","Content-Length":"44","Content-Type":"text/html"}});
events.fetch({request:{method:"GET",mode:"navigate",url:scope},respondWith:p=>response=p});
const fresh=await response;
assert.equal(await fresh.text(),"Fresh page");
assert.equal(fresh.headers.get("content-type"),"text/html");
assert.equal(fresh.headers.has("content-length"),false);
assert.equal(fresh.headers.has("content-encoding"),false);
context.fetch = async () => ({status:200,arrayBuffer:()=>new Promise(()=>{})});
events.fetch({request:{method:"GET",mode:"navigate",url:scope},respondWith:p=>response=p});
assert.equal(await response,scope+"index.html");
context.fetch = async () => { throw new TypeError("Offline"); };
await new Promise(resolve=>events.activate({waitUntil:resolve}));
assert.deepEqual(removed,["gm-academy:"+scope+":94"]);
console.log("PASS offline shell, icons, scoped upgrade",urls.size,bytes);
const data=new Map([["gm-academy-v1",'{"xp":93}']]);
function tab(id){
 class Storage {
   constructor(map=new Map()){this.map=map}
   getItem(k){return this.map.get(k)??null}
   setItem(k,v){this.map.set(k,v)}
   removeItem(k){this.map.delete(k)}
 }
 const localStorage=new Storage(data),sessionStorage=new Storage();
 if(id) sessionStorage.setItem("gm-auth-tab-v1",JSON.stringify({access_token:"fixture",user:{id}}));
 vm.runInNewContext(read("profile-storage.js"),{window:{localStorage},Storage,sessionStorage});
 return localStorage;
}
const id="11111111-1111-1111-1111-111111111111",key="gm-academy-v1";
const a=tab(id);
assert.equal(a.getItem(key),null);
a.setItem(key,"{}");
assert.equal(tab().getItem(key),null);
assert.equal(tab(id).getItem(key),"{}");
assert.equal(tab(id.replaceAll("1","2")).getItem(key),null);
assert.equal(data.get(key),'{"xp":93}');
console.log("PASS beta separation and profile isolation");
if(process.argv[2]){
 const {command}=await import(process.argv[2]);
 const state={version:4,moves:["f2f3","e7e5","g2g4"],side:"b"};
 const rpc=async(actor,op,args)=>op==="read"?state:args;
 const play=(move,version=4)=>command(Chess,rpc,"u:test",{op:"move",id,version,move});
 assert.equal((await play("d8h4")).outcome,"0-1");
 await assert.rejects(play("d8h4",3),/Stale/);
 await assert.rejects(play("d8h5"),/Invalid/);
 state.side="w";
 await assert.rejects(play("d8h4"),/turn/);
 await assert.rejects(command(Chess,rpc,"g:test",{op:"queue",rated:true}),/Sign in/);
 console.log("PASS multiplayer command with mock RPC");
}

// Exercise account handlers without making network requests.
async function account(mode) {
 const values=new Map(), fields={}, writes=[];
 const saved=JSON.stringify({user:{id},access_token:"fixture",refresh_token:"fixture"});
 values.set("gm-auth-tab-v1",saved);
 const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v),removeItem:k=>values.delete(k)};
 const ui=k=>fields[k]??={closest:()=>null,after(){},append(){},before(){}};
 let tick, reloads=0;
 const study={wins:{unit1:"2026-12-17"},tries:{},days:{},rating:1020,bonus:20,migrated:true};
 const cloud={"gm-study":study,"gm-academy-v1":{},"gm-tactics-v3":{},"gm-daily-plan":{}};
 const existing=["returning","fresh","diverged","foreign"].includes(mode);
 if(existing){
   if(mode==="returning")values.set("gm-recovery","previous backup");
   if(mode!=="fresh") values.set("gm-sync-owner",mode==="foreign"?"another":id);
   values.set("gm-study",JSON.stringify(mode==="diverged"?{...study,bonus:40}:
     {wins:{},tries:{},days:{},rating:1000,bonus:0,migrated:true}));
 }
 const ctx={verifyProfile:async()=>{},startAcademy:async()=>{},lockScreen(){},loginRoute:()=>'/account',project:"https://example.supabase.co",publishable:"sb_publishable_test",registrationEnabled:true,
  document:{getElementById:ui,createElement:ui,querySelectorAll:()=>[]},window:{academyLocalProfile:id,dispatchEvent(){},addEventListener(){}},
  setInterval:f=>{tick=f},sessionStorage:storage,localStorage:storage,Event,URLSearchParams,
  navigator:{onLine:true},location:{hash:"",search:"",origin:"https://example.org",pathname:"/",replace(){},reload(){reloads++}},confirm:()=>false,
  fetch:async(url,opts)=>{
   if(mode==="offline")throw Error("offline");
   if(mode==="expired")return new Response("{}",{status:401});
   if(url.includes("save_academy")){
    writes.push(JSON.parse(opts.body));
    if(writes.length>1)return new Response("{}",{status:409});
    return Response.json(1);
   }
   if(existing && url.includes("academy_progress"))return Response.json([{revision:3,payload:cloud}]);
   if(url.includes("academy_progress"))return Response.json(writes.length?[{revision:1,payload:writes[0].snapshot}]:[]);
   return Response.json({id});
  }};
 vm.runInNewContext(read("account.js").replace(/^import .*$/gm,"").replace(/^export /gm,""),ctx);
 await new Promise(resolve=>setImmediate(resolve));
 if(existing){
    await tick();
    assert.equal(writes.length,0);
    const loaded=JSON.parse(values.get("gm-study"));
    if(mode==="returning"||mode==="fresh"){
      assert.equal(reloads,1,mode);
      assert.deepEqual(loaded,study);
      assert.equal(values.get("gm-sync-owner"),id);
      assert(values.has("gm-recovery"));
      if(mode==="returning")assert.equal(values.get("gm-recovery"),"previous backup");
    }else{
      assert.equal(reloads,0);
      assert.equal(loaded.bonus,mode==="diverged"?40:0);
      assert.equal(ui("cloudRecovery").hidden,false);
    }
    return;
 }
 if(mode==="offline"){
   assert.equal(storage.getItem("gm-auth-tab-v1"),saved);
   assert.match(ui("cloudInfo").textContent,/paused|verify/);
 }else if(mode==="expired")assert.equal(storage.getItem("gm-auth-tab-v1"),null);
 else{
   assert.equal(writes[0].expected,0);
   await ui("pushData").onclick();
   storage.setItem(key,'{"1":{"level":2}}');
   await tick();
   assert.equal(writes[1].expected,1);
   assert.equal(storage.getItem(key),'{"1":{"level":2}}');
   assert.match(ui("cloudInfo").textContent,/paused|verify/);
   await tick();
   assert.equal(writes.length,2);
 }
}
for(const mode of ["offline","expired","conflict","returning","fresh","diverged","foreign"])await account(mode);
console.log("PASS mocked session restoration, canceled upload and revision conflict");
const lines=[];
const engine={postMessage:s=>lines.push(s),importScripts(){},self:{location:{href:scope+"assets/stockfish.js"}},performance,setTimeout,clearTimeout,console};
vm.runInNewContext(read("assets/stockfish.js"),engine,{timeout:10000});
for(const data of ["uci","isready","position startpos moves f2f3 e7e5 g2g4","go depth 5"])engine.onmessage({data});
for(let i=0;i<100 && !lines.some(s=>s.startsWith("bestmove"));i++)await new Promise(r=>setTimeout(r,40));
assert(lines.includes("uciok")&&lines.includes("readyok"));
assert(lines.some(s=>s.startsWith("bestmove d8h4")));
console.log("PASS Stockfish UCI mate in one");

// Count expensive image reads across a board redraw with a small synthetic sheet.
let reads=0;
const mockCanvas=()=>({
 style:{},setAttribute(){},getContext(){return {
 drawImage(){},putImageData(){},
 getImageData(x,y,w,h){reads++;return {data:new Uint8ClampedArray(w*h*4).fill(255)}}
 };}
});
const source=read("appearance.js");
const render=vm.runInNewContext(source.slice(source.indexOf("const tiles ="),source.indexOf("function paint(b)"))+";renderedPiece",
 {document:{createElement:mockCanvas},royalSheet:{complete:true,naturalWidth:65,naturalHeight:32}});
for(let pass=0;pass<2;pass++)for(let i=0;i<12;i++)render(i);
assert.equal(reads,12);
console.log("PASS 12 sprite reads for 24 draws");
for (const suffix of ["","?play=guest","index.html?account=1"]) {
 let shell;
 events.fetch({request:{method:"GET",mode:"navigate",url:scope+suffix},respondWith:p=>shell=p});
 assert.equal(await shell,scope+"index.html");
}
for (const path of ["https://example.net/","https://example.org/other/","https://example.org/academy/api"]) {
 events.fetch({request:{method:"GET",mode:"navigate",url:path},respondWith(){assert.fail(path)}});
}
console.log("PASS launch scope and network exclusions");
