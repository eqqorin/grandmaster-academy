import {sample,initialize133,compare,engineId} from "./engine.mjs";
import {prepare} from "./plan130.mjs";
import {makeWorker} from "./crownforge.mjs";

const counts=()=>({checked:0,matched:0,critical:0,criticalMatched:0});

// Only one instance at a time in each isolate. Every instance is fresh,
// including its position history. Concurrent leases wait for their turn.
let ready=Promise.resolve();
function withEngine(task) {
  const run=ready.then(async()=>{
    const worker=makeWorker();
    try {
      await initialize133(worker);
      return await task(worker);
    } finally {
      worker.terminate();
    }
  });
  ready=run.then(()=>{},()=>{});
  return run;
}

// A privileged, one-use database ticket authorizes this fixed test only.
// It has no game ID, player data, score submission, or result callback.
export async function probe133() {
  const moves="e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6 f1e2 e7e5 d4b3 f8e7 g2g4 h7h6 h2h4 c8e6 c1e3 b8d7 e2f3".split(" ");
  const [row]=sample(moves);
  const choice=await withEngine(worker=>compare(worker,moves,row));
  if(!choice?.matched || choice.best!=="e2f3" || choice.ply!==21 || choice.critical)
    throw Error("Unexpected depth 4 comparison.");
}

export async function scan133(job) {
  const {moves,offset,limit,budget}=job;
  if(job.engine!==engineId || limit!==1 || !Number.isInteger(offset) || offset<0 ||
     ![0,32000,16000,8000].includes(budget) || (!job.plan && offset!==0))
    throw Error("Invalid review lease.");
  const {rows,checkpoint}=prepare(job,sample);
  if(offset>rows.length)throw Error("Invalid offset.");
  const row=rows[offset], white=counts(), black=counts();
  if(row){
    const choice=await withEngine(worker=>compare(worker,moves,row,undefined,budget));
    if(choice){
      const stats=row.side==="w"?white:black;
      stats.checked=1;
      stats.matched=Number(choice.matched);
      stats.critical=Number(choice.critical);
      stats.criticalMatched=Number(choice.critical&&choice.matched);
    }
  }
  return {...checkpoint,white,black,depth:4,total:rows.length,processed:row?1:0};
}
