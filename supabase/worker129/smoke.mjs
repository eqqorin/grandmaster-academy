// After build, run node --disallow-code-generation-from-strings supabase/worker129/smoke.mjs
// This is a local integration test. Timing varies by machine and is diagnostic.
import assert from "node:assert/strict";
const start=performance.now(),cpu=process.cpuUsage();
function report(step) {
  const {user,system}=process.cpuUsage(cpu);
  console.log(step,{wallMs:Math.round(performance.now()-start),cpuMs:Math.round((user+system)/1000)});
}
const before=globalThis.onmessage;
const {makeWorker}=await import("./stockfish.mjs");
const {sample,initialize133,compare,engineId}=await import("./engine.mjs");
const moves=("e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 "+
  "f1e1 b7b5 a4b3 d7d6 c2c3 e8g8 h2h3 c6a5 b3c2 c7c5 d2d4 d8c7 b1d2").split(" ");
const {prepare}=await import("./plan130.mjs");
const original=prepare({moves,plan:null},sample);
const {rows}=prepare({moves,...original.checkpoint},()=>assert.fail("Replayed a planned position"));
assert.deepEqual(rows,original.rows.map(({fen,...row})=>row));
assert.deepEqual(rows.map(row=>row.ply),[21,22,23]);
const worker=makeWorker();
try {
  await initialize133(worker);
  report("ready");
  const results=[];
  for(const row of rows) {
    results.push(await compare(worker,moves,row));
    report("ply "+row.ply);
  }
  assert.equal(await compare(worker,moves,rows[0],undefined,500),null,"Never count a truncated search");
  // Exercise both sides and an excluded position with the bundled engine.
  console.log("Stockfish 19 Lite baseline",results);
  assert.deepEqual(results.map(choice=>choice?.best ?? null),["d2d4",null,null]);
  assert.ok(results.slice(0,1).every(choice=>choice.matched && choice.gap>=15));
} finally {
  worker.terminate();
}
worker.onmessage=()=>assert.fail("Terminated engine still responded.");
worker.postMessage("isready");
assert.equal(globalThis.onmessage,before);

const {scan133,probe133}=await import("./scan133.mjs");
const job={moves,plan:null,engine:engineId,offset:0,limit:1,budget:0};
const first=await scan133(job);
assert.deepEqual(first.plan,original.checkpoint.plan);
assert.equal(first.white.matched,1);
assert.equal(first.black.checked,0);
assert.equal(first.depth,9);
const next=await scan133({...job,plan:first.plan,offset:1});
assert.equal(next.processed,1);
assert.equal(next.total,first.total);
assert.equal(next.white.checked+next.black.checked,0);
assert.equal("plan" in next,false);
await assert.rejects(scan133({...job,engine:"legacy"}));
await assert.rejects(scan133({...job,offset:1}));
await assert.rejects(scan133({...job,budget:-1}));
await Promise.all([probe133(),probe133()]);
report("verification finished");
