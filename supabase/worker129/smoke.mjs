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
const {sample,exchange,compare}=await import("./engine.mjs");
const moves=("e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 "+
  "f1e1 b7b5 a4b3 d7d6 c2c3 e8g8 h2h3 c6a5 b3c2 c7c5 d2d4 d8c7 b1d2").split(" ");
const {prepare}=await import("./plan130.mjs");
const original=prepare({moves,plan:null},sample);
const {rows}=prepare({moves,...original.checkpoint},()=>assert.fail("Replayed a planned position"));
assert.deepEqual(rows,original.rows.map(({fen,...row})=>row));
assert.deepEqual(rows.map(row=>row.ply),[21,22,23]);
const worker=makeWorker();
try {
  await exchange(worker,["uci"],line=>line==="uciok");
  await exchange(worker,["setoption name MultiPV value 2","isready"],line=>line==="readyok");
  report("ready");
  const results=[];
  for(const row of rows) {
    results.push(await compare(worker,moves,row));
    report("ply "+row.ply);
  }
  assert.equal(await compare(worker,moves,rows[0],undefined,500),null,"Never count a truncated search");
  // Exercise both sides and an excluded position with the bundled engine.
  assert.deepEqual(results.map(choice=>choice?.best ?? null),["d2d4","d8c7",null]);
  assert.ok(results.slice(0,2).every(choice=>choice.matched && choice.gap>=15));
} finally {
  worker.terminate();
}
worker.onmessage=()=>assert.fail("Terminated engine still responded.");
worker.postMessage("isready");
assert.equal(globalThis.onmessage,before);
