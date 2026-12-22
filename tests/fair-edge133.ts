// Run offline under deno test. No listening socket, database or network.
import assert from "node:assert/strict";
Deno.test("versioned leases, one-use probe and score checkpoint via the real entrypoint", async () => {
  const save = {
    deno: Object.getOwnPropertyDescriptor(globalThis, "Deno")!,
    fetch: Object.getOwnPropertyDescriptor(globalThis, "fetch")!
  };
  let dispatch!: (r:Request)=>Promise<Response>;
  const ticket=crypto.randomUUID(), receipt=crypto.randomUUID(), probe=crypto.randomUUID();
  const engine="stockfish-19.0.2-lite-single";
  const moves=("e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 "+
    "f1e1 b7b5 a4b3 d7d6 c2c3 e8g8 h2h3 c6a5 b3c2 c7c5 d2d4 d8c7 b1d2").split(" ");
  let used=false, claimed=false;
  const calls: {ticket:string;result:unknown;engine:string}[]=[];
  const fakeDeno=Object.create(Deno, {
    serve:{value:(h:typeof dispatch)=>{dispatch=h;}},
    env:{value:{get:(name:string)=>name==="SUPABASE_URL"?"https://example.invalid":"fake"}}
  });
  try {
    Object.defineProperty(globalThis, "Deno", {value:fakeDeno,configurable:true});
    Object.defineProperty(globalThis, "fetch", {configurable:true,value:(url:string,init:RequestInit)=>{
      assert.equal(url,"https://example.invalid/rest/v1/rpc/fair_worker129");
      assert.equal(init.method,"POST");
      const args=JSON.parse(String(init.body));
      calls.push(args);
      assert.equal(args.engine,engine);
      if(args.ticket===probe && !used && args.result===null) {
        used=true;
        return Response.json({probe:true});
      }
      if(args.ticket===ticket && !claimed && args.result===null) {
        claimed=true;
        return Response.json({moves,receipt,engine,plan:null,offset:0,limit:1,budget:0});
      }
      return Response.json(args.ticket===receipt && !!args.result);
    }});
    await import("../supabase/worker129/index.ts");
    async function status(token:string,method="POST") {
      const r=await dispatch(new Request("https://example.invalid/",{method,headers:{"x-academy-dispatch":token}}));
      assert.equal(await r.text(),"");
      return r.status;
    }
    assert.equal(await status(ticket,"GET"),405);
    assert.equal(await status("invalid"),401);
    assert.equal(calls.length,0);
    assert.equal(await status(probe),204);
    assert.equal(await status(probe),403);
    assert.equal(await status(ticket),204);
    assert.equal(calls.length,4);
    assert.equal(calls[3].ticket,receipt);
    const empty={checked:0,matched:0,critical:0,criticalMatched:0};
    assert.deepEqual(calls[3].result,{plan:[21,22,23],white:{...empty,matched:1,checked:1},black:empty,depth:9,total:3,processed:1});
    assert.equal(await status(ticket),403);
  } finally {
    Object.defineProperty(globalThis,"Deno",save.deno);
    Object.defineProperty(globalThis,"fetch",save.fetch);
  }
});
