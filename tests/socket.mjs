// Run the deployed handler with disposable WebSocket, auth and SQL adapters.
import {readFileSync} from "node:fs";
import {stripTypeScriptTypes} from "node:module";
import {runInNewContext} from "node:vm";
import {command,academyEvent} from "../supabase/functions/academy-public/rules.js";
import {Chess} from "../assets/chess.mjs";
import assert from "node:assert/strict";
const id=crypto.randomUUID(), guest="a".repeat(64), origin="https://gmacademy.app";
let serve, socket, limited=false, commit, closed, reply, verified=0, snapshots=0;
const Deno={
  env:{get:key=>key==="SUPABASE_URL"?"https://invalid.local":"fixture"},
  serve:f=>serve=f,
  upgradeWebSocket:()=>{
    socket={readyState:1,close:()=>closed=true,send:msg=>reply=JSON.parse(msg)};
    return {socket,response:{status:101}};
  },
};
async function fetch(url, opts){
  if(url.endsWith("/auth/v1/user")){
    verified++;
    if(opts.headers.Authorization!=="Bearer valid")return Response.json({},{status:401});
    return Response.json({id,email_confirmed_at:"ok"});
  }
  const args=JSON.parse(opts.body);
  if(url.endsWith("/rpc/academy_live_read")){
    snapshots++;
    assert.equal(args.target,id);
    assert.match(args.network_key,/^[a-f0-9]{64}$/);
    assert.match(args.player_key,/^[a-f0-9]{64}$/);
    if(limited)return Response.json({limited:true});
    return Response.json({id,version:8,side:"w",moves:[],stream73:{mac:"private"}});
  }
  assert(url.endsWith("/rpc/academy_play"));
  assert.equal(args.op,"move");
  commit=args;
  return Response.json({id,moves:[args.args.move],version:9});
}
const code=readFileSync("supabase/functions/academy-public/index.ts","utf8").replace(/^import .*$/gm,"");
runInNewContext(stripTypeScriptTypes(code),{Error,Deno,Chess,command,academyEvent,Response,Request,Headers,TextEncoder,crypto,fetch});
const start=site=>serve(new Request("https://invalid.local/academy-public",{headers:{origin:site,upgrade:"websocket"}}));
assert.equal((await start("https://invalid.local")).status,403);
assert.equal((await start(origin)).status,101);
const send=async(fields,token="valid")=>{
  reply=commit=null;
  const body={op:"move",id,guest,version:8,move:"e2e4",...fields};
  await socket.onmessage({data:JSON.stringify({n:"7",token,body})});
  assert(!JSON.stringify(reply).includes("private"));
};
await send({},null);
assert.equal(reply.error,"Sign in to continue");assert(!commit);
await send({move:"e2e5"});
assert.equal(reply.error,"Invalid move");assert(!commit);
await send({version:7});
assert.equal(reply.error,"Stale game");assert(!commit);
limited=true;await send({});
assert.match(reply.error,/limit/);assert(!commit);limited=false;
await send({},"bad");
assert.equal(reply.error,"Sign in again");assert(!commit);
await send({actor:"forged",outcome:"1-0",stamp:0,stream:73});
assert.equal(commit.actor,"u:"+id);
assert.deepEqual(commit.args,{id,version:8,move:"e2e4"});
assert.equal(reply.data.version,9);
await send({},"valid");
assert.equal(commit.actor,"u:"+id);
assert.equal(verified,6);
assert.equal(snapshots,5);
await send({op:"resign"});
assert(closed);assert(!commit);
console.log("PASS WebSocket origin, single-game protocol, replay, rate budget, fresh identity and server-only move adjudication");
