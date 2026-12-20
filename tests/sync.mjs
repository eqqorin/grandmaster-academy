// Two independent browser stores, one revision-checked mock server.
import { readFileSync } from "node:fs";
import vm from "node:vm";
import assert from "node:assert/strict";
const source=readFileSync("account.js","utf8").replace(/^import .*$/gm,"").replace(/^export /gm,"");
const owner="aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa";
const study="gm-study";
const server={row:null,writes:0};
function device(){
  const data=new Map();
  data.set("gm-auth-tab-v1",JSON.stringify({user:{id:owner},access_token:"fixture",refresh_token:"fixture"}));
  data.set(study,JSON.stringify({wins:{},tries:{},days:{},rating:1000,migrated:true,bonus:0}));
  const storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
  const api={data,read:()=>JSON.parse(data.get(study)),reloads:0,
    complete(n){const state=api.read();state.wins["unit"+n]="today";data.set(study,JSON.stringify(state))},
    async start(){
      const fields={};
      const ui=k=>fields[k]??={closest:()=>null,after(){},append(){},before(){}};
      api.status=()=>ui("cloudInfo").textContent;
      const ctx={verifyProfile:async()=>{},startAcademy:async()=>{},lockScreen(){},loginRoute:()=>'/account',project:"https://example.supabase.co",publishable:"sb_publishable_test",registrationEnabled:true,
        document:{getElementById:ui,createElement:ui,querySelectorAll:()=>[],addEventListener(k,f){if(k==="visibilitychange")api.resume=f}},
        window:{academyLocalProfile:owner,dispatchEvent(){},addEventListener(){}},
        setInterval:f=>{api.tick=f},sessionStorage:storage,localStorage:storage,Event,URLSearchParams,
        navigator:{onLine:true},location:{hash:"",search:"",origin:"https://example.org",pathname:"/",replace(){},reload(){api.reloads++}},confirm:()=>false,
        fetch:async(url,opts)=>{
          if(url.includes("save_academy")){
            const {expected,snapshot}=JSON.parse(opts.body);
            if(expected!==(server.row?.revision??0))return new Response("{}",{status:409});
            server.row={revision:expected+1,payload:snapshot};server.writes++;
            return Response.json(server.row.revision);
          }
          if(url.includes("academy_progress"))return Response.json(server.row?[server.row]:[]);
          return Response.json({id:owner});
        }};
      vm.runInNewContext(source,ctx);
      await new Promise(resolve=>setImmediate(resolve));
    }};
  return api;
}
const pc=device(),phone=device();
await pc.start();
assert.equal(server.writes,1);
pc.complete(1);
await pc.tick();
assert.equal(server.writes,2);
await phone.start();
assert.deepEqual(phone.read(),pc.read());
await phone.start();
pc.complete(2);
await pc.start(); // local training across restart
assert.equal(server.writes,3);
await phone.resume();
assert.deepEqual(phone.read(),pc.read());
assert.equal(server.writes,3);
await phone.start();
phone.complete(3);
await phone.tick();
await pc.start();
assert.deepEqual(pc.read(),phone.read());
assert.equal(server.writes,4);
pc.data.set("gm-coach-v1",JSON.stringify({daily:{day:"tomorrow",base:{},weakest:0}}));
await pc.start();
assert.match(pc.status(),/synced/);
assert.equal(server.writes,4);
pc.complete(4);
phone.complete(5);
await phone.tick();
await pc.start();
assert.match(pc.status(),/paused/);
assert.equal(server.writes,5);
assert(pc.read().wins.unit4 && !pc.read().wins.unit5);
assert(server.row.payload[study].wins.unit5 && !server.row.payload[study].wins.unit4);
console.log("PASS PC and phone restore, resume, offline edits, daily rollover and divergent lessons");
