// Evaluate the real worker against a local in-memory origin. No live traffic.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const source=readFileSync(new URL("../sw.js",import.meta.url),"utf8");
const scope="https://academy.invalid/game/";
const url=path=>new URL(path,scope).href;

async function start() {
  const files=new Map(), events={}, calls=[];
  const cache={
    async addAll(requests){
      for(const r of requests){
        assert.equal(r.credentials,"omit");
        files.set(r.url,new Response("installed"));
      }
    },
    async match(request){return files.get(request.url||request)?.clone();},
    async put(request,response){files.set(request.url,response);}
  };
  const self={
    registration:{scope}, skipWaiting:async()=>{},
    addEventListener:(kind,handle)=>{events[kind]=handle;}
  };
  let status=200;
  runInNewContext(source,{
    self,importScripts(){},URL,Request,Response,Headers,AbortController,setTimeout,clearTimeout,
    caches:{open:async()=>cache},
    fetch:async(request,options)=>{
      calls.push({url:request.url,...options});
      return new Response("downloaded",{status});
    }
  });
  let installed;
  events.install({waitUntil:promise=>{installed=promise;}});
  await installed;
  async function get(path,options){
    let delivery,storage;
    events.fetch({
      request:new Request(url(path),options),
      respondWith:promise=>{delivery=promise;},
      waitUntil:promise=>{storage=promise;}
    });
    const response=await delivery;
    await storage;
    return response;
  }
  return {files,calls,get,cache,status:code=>{status=code;}};
}
test("Signed-out installation saves the sign-in shell without game data or the engine",async()=>{
  const {files}=await start();
  assert.ok(files.size>0 && files.size<=40,"Review increases in initial downloads");
  for(const file of ["index.html","puzzle/","account.js","members81.js","puzzle/member.js","config.js"])
    assert.ok([...files.keys()].some(key=>key.split("?")[0]===url(file)),file);
  for(const key of files.keys())
    assert.doesNotMatch(key,/\.(?:tsv|mjs|webp)$|\/(?:stockfish|repertoire|academy|online|library-data|puzzle\/puzzle)\.js\b|\/assets\/.*\.json\b/);
});
test("Only requested, successful public assets enter the offline cache",async()=>{
  const t=await start();
  for(const file of ["assets/sf19/stockfish-19-lite-single.js","assets/sf19/stockfish-19-lite-single.wasm","assets/problems.json","assets/a.tsv"]){
    assert.ok(!t.files.has(url(file)));
    assert.equal(await (await t.get(file)).text(),"downloaded");
    assert.equal(await (await t.get(file)).text(),"downloaded");
    assert.equal(t.calls.filter(r=>r.url===url(file)).length,1);
  }
  t.status(503);
  assert.equal((await t.get("assets/e.tsv")).status,503);
  assert.ok(!t.files.has(url("assets/e.tsv")));
  t.status(200);
  assert.equal((await t.get("assets/e.tsv")).status,200);
  assert.ok(t.files.has(url("assets/e.tsv")));
  t.cache.put=async()=>{throw Error("Quota");};
  assert.equal(await (await t.get("assets/d.tsv")).text(),"downloaded");
  assert.ok(t.calls.every(call=>call.credentials==="omit"));
});
test("Private requests, unknown versions and partial reads bypass the worker",async()=>{
  const t=await start();
  for(const path of ["assets/stockfish.js","rest/v1/rpc/game","assets/problems.json?user=1","https://elsewhere.invalid/game/assets/problems.json"])
    assert.equal(await t.get(path),undefined);
  for(const options of [{method:"POST"},{headers:{authorization:"Bearer test"}},{headers:{range:"bytes=1-2"}},{headers:{apikey:"test"}}])
    assert.equal(await t.get("assets/sf19/stockfish-19-lite-single.js",options),undefined);
  assert.equal(t.calls.length,0);
});
test("Changed modules refresh their HTTP copies on first use after worker upgrade",async()=>{
  const t=await start();
  for(const name of ["online","lounge96","contact"]){
    const path=source.split('"').find(file=>file.startsWith(name+".js?"));
    assert.ok(path);
    await t.get(path);
    assert.equal(t.calls.at(-1)?.cache,"reload");
  }
});
