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
const games=new Set(), commits=new Set(), positions=new Map();
const lines=[
  ['e2e4','e7e5','g1f3','b8c6','f1b5'],
  ['d2d4','d7d5','c2c4','e7e6','b1c3','g8f6'],
  ['a2a4','h7h5','a4a5','h5h4','a5a6','h4h3','a6b7','h3g2','b7a8n','g2h1q'],
  ['e2e4','a7a6','e4e5','d7d5','e5d6'],
  ['e2e4','e7e5','g1f3','b8c6','f1c4','f8c5','e1g1']
];
for(const line of lines){const board=new Chess();for(const uci of line)board.move(uci)}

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
  const line=positions.get(id),moves=line.slice(0,-1),move=line.at(-1);
  if(url.endsWith("/rpc/academy_live_read")){
    assert.equal(a.target,id);
    return Response.json({id,version:8,side:moves.length%2?"b":"w",moves});
  }
  assert(url.endsWith("/rpc/academy_play"));
  assert.deepEqual(a.args,{id,version:8,move});
  assert(!commits.has(id));
  commits.add(id);
  return Response.json({id,version:9,moves:line});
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
  for(const mixed of [false,true])for(const count of [100,500,1000]){
    positions.clear();
    const clients=[];
    opened=0;
    games.clear();
    commits.clear();
    try {
      const start=performance.now();
      for(let i=0;i<count;i++){
        const id=crypto.randomUUID(), pipe=movePipe(url);
        games.add(id);
        positions.set(id,mixed?lines[i%lines.length]:["e2e4"]);
        clients.push({id,pipe});
        pipe.warm(id);
        if(i%100===99)await sleep(20);
      }
      while(opened<count && performance.now()-start<4500)await sleep(10);
      assert.equal(opened,count);
      const latencies=await Promise.all(clients.map(async({id,pipe})=>{
        const begin=performance.now();
        let response;
        const body={op:"move",id,guest:"a".repeat(64),version:8,move:positions.get(id).at(-1)};
        while(!(response=pipe.send(body,id))){
          assert(performance.now()-begin<1500,"socket not ready");
          await sleep(5);
        }
        assert.deepEqual(await response,{id,version:9,moves:positions.get(id)});
        return performance.now()-begin;
      }));
      assert.equal(commits.size,count);
      latencies.sort((a,b)=>a-b);
      console.log(mixed?"mixed":"confirmed",count,"p50/p95/p99/max ms",...[.5,.95,.99,1].map(q=>Math.round(latencies[Math.ceil(q*count)-1])));
    }finally{
      for(const {pipe} of clients)pipe.close();
      for(const socket of server.clients)socket.terminate();
      await sleep(100);
    }
  }
}finally{server.close()}
