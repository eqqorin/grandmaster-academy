// After build, run node --disallow-code-generation-from-strings supabase/worker129/smoke.mjs
// This is a local integration test. Timing varies by machine and is diagnostic.
import assert from "node:assert/strict";
const start=performance.now(),cpu=process.cpuUsage();
function report(step) {
  const {user,system}=process.cpuUsage(cpu);
  console.log(step,{wallMs:Math.round(performance.now()-start),cpuMs:Math.round((user+system)/1000)});
}
const before=globalThis.onmessage;
const {makeWorker}=await import("./crownforge.mjs");
const {sample,initialize133,compare,engineId}=await import("./engine.mjs");
const moves="d2d4 g8f6 c2c4 e7e6 g2g3 d7d5 f1g2 f8e7 g1f3 e8g8 d1c2 b8d7 e1g1 a7a5 f1d1 d5c4 f3e5 d7e5 d4e5 f6d5 e2e4 a8b8 e4d5".split(" ");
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
  console.log("Crownforge baseline",results);
  assert.deepEqual(results.map(choice=>choice?.best ?? null),["e2e4","d5b4",null]);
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
assert.equal(first.depth,4);
const next=await scan133({...job,plan:first.plan,offset:1});
assert.equal(next.processed,1);
assert.equal(next.total,first.total);
assert.equal(next.white.checked+next.black.checked,1);
assert.equal(next.black.matched,0);
assert.equal("plan" in next,false);
await assert.rejects(scan133({...job,engine:"legacy"}));
await assert.rejects(scan133({...job,offset:1}));
await assert.rejects(scan133({...job,budget:-1}));
await Promise.all([probe133(),probe133()]);
report("verification finished");
