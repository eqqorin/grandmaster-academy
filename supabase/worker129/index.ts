// Only the private scheduler can lease a game. The caller supplies no moves,
// side, game id, or results. Neither game data nor a receipt is returned.
import {sample,exchange,compare} from "./engine.mjs";
import {prepare} from "./plan130.mjs";
import {makeWorker} from "./stockfish.mjs";

async function rpc(ticket:string, result:object|null=null) {
  const base=Deno.env.get("SUPABASE_URL")!;
  const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const r=await fetch(base+"/rest/v1/rpc/fair_worker129",{
    method:"POST", redirect:"error", signal:AbortSignal.timeout(8000),
    headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},
    body:JSON.stringify({ticket,result})
  });
  if(!r.ok)throw Error("Worker database call failed.");
  return await r.json();
}

const counts=()=>({checked:0,matched:0,critical:0,criticalMatched:0});
const response=(status:number)=>new Response(null,{status,headers:{"Cache-Control":"no-store"}});
Deno.serve(async request=>{
  if(request.method!=="POST")return response(405);
  const ticket=request.headers.get("x-academy-dispatch")||"";
  if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(ticket))return response(401);
  try {
    const job=await rpc(ticket);
    if(!job?.receipt)return response(403);
    const {moves,offset,limit,receipt,budget}=job;
    const {rows,checkpoint}=prepare(job,sample);
    if(offset>rows.length)throw Error("Invalid offset.");
    const chunk=rows.slice(offset,offset+limit);
    const white=counts(),black=counts();
    if(chunk.length){
      const worker=makeWorker();
      try{
        await exchange(worker,["uci"],(line:string)=>line==="uciok");
        await exchange(worker,["setoption name MultiPV value 2","isready"],(line:string)=>line==="readyok");
        for(const row of chunk) {
          const choice=await compare(worker,moves,row,undefined,budget);
          if(!choice)continue;
          const stats=row.side==="w"?white:black;
          stats.checked++;
          stats.matched+=Number(choice.matched);
          stats.critical+=Number(choice.critical);
          stats.criticalMatched+=Number(choice.critical&&choice.matched);
        }
      }finally{worker.terminate();}
    }
    const saved=await rpc(receipt,{...checkpoint,white,black,depth:9,total:rows.length,processed:chunk.length});
    return response(saved===true?204:409);
  }catch{
    // The database retains the last completed checkpoint and retries after expiry.
    return response(503);
  }
});
