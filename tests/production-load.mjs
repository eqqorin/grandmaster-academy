// Real loopback sockets and deployed validation. Auth and RPCs use disposable fixtures.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes, createRequire} from "node:module";
import {runInNewContext} from "node:vm";
import {once} from "node:events";
import {command,academyEvent} from "../supabase/functions/academy-public/rules.js";
import {Chess} from "../assets/chess.mjs";
import {movePipe} from "../live-stream.js";
const {WebSocketServer}=createRequire(import.meta.url)("ws");
const server=new WebSocketServer({host:"127.0.0.1",port:0,backlog:2048});
await once(server,"listening");
const url="ws://127.0.0.1:"+server.address().port;
let serve, current, opened=0;
const games=new Set(), commits=new Set();
const Deno={
  env:{get:k=>k==="SUPABASE_URL"?"https://fixture.invalid":"fixture"},
  serve:handler=>serve=handler,
  upgradeWebSocket:()=>({socket:current,response:{status:101}})
};
async function fetch(url,options){
  if(url.endsWith("/auth/v1/user")){
    const id=options.headers.Authorization.slice(7);
    assert(games.has(id));
    return Response.json({id,email_confirmed_at:"ok"});
  }
  const a=JSON.parse(options.body);
  const id=a.actor.slice(2);
  assert(games.has(id));
  if(url.endsWith("/rpc/academy_live_read")){
    assert.equal(a.target,id);
    return Response.json({id,version:8,side:"w",moves:[]});
  }
  assert(url.endsWith("/rpc/academy_play"));
  assert.deepEqual(a.args,{id,version:8,move:"e2e4"});
  assert(!commits.has(id));
  commits.add(id);
  return Response.json({id,version:9,moves:["e2e4"]});
}
const code=readFileSync("supabase/functions/academy-public/index.ts","utf8").replace(/^import .*$/gm,"");
runInNewContext(stripTypeScriptTypes(code),{Error,Deno,Chess,command,academyEvent,Response,Request,Headers,TextEncoder,crypto,fetch});
server.on("connection",socket=>{
  current=socket;
  serve(new Request("https://fixture.invalid/academy-public",{headers:{origin:"https://gmacademy.app",upgrade:"websocket"}}));
  current=null;
  opened++;
});
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
try {
  for(const count of [100,500,1000]){
    const clients=[];
    opened=0;
    games.clear();
    commits.clear();
    try {
      const start=performance.now();
      for(let i=0;i<count;i++){
        const id=crypto.randomUUID(), pipe=movePipe(url);
        games.add(id);
        clients.push({id,pipe});
        pipe.warm(id);
        if(i%100===99)await sleep(20);
      }
      while(opened<count && performance.now()-start<4500)await sleep(10);
      assert.equal(opened,count);
      const latencies=await Promise.all(clients.map(async({id,pipe})=>{
        const begin=performance.now();
        let response;
        const body={op:"move",id,guest:"a".repeat(64),version:8,move:"e2e4"};
        while(!(response=pipe.send(body,id))){
          assert(performance.now()-begin<1500,"socket not ready");
          await sleep(5);
        }
        assert.deepEqual(await response,{id,version:9,moves:["e2e4"]});
        return performance.now()-begin;
      }));
      assert.equal(commits.size,count);
      latencies.sort((a,b)=>a-b);
      console.log("confirmed",count,"p50/p95/p99/max ms",...[.5,.95,.99,1].map(q=>Math.round(latencies[Math.ceil(q*count)-1])));
    }finally{
      for(const {pipe} of clients)pipe.close();
      for(const socket of server.clients)socket.terminate();
      await sleep(100);
    }
  }
}finally{server.close()}
