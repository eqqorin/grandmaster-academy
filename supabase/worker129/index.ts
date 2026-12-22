// Only the private scheduler can lease a game. The caller supplies no moves,
// side, game id, or results. Neither game data nor a receipt is returned.
import {engineId} from "./engine.mjs";
import {probe133,scan133} from "./scan133.mjs";

async function rpc(ticket:string, result:object|null=null) {
  const base=Deno.env.get("SUPABASE_URL")!;
  const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const r=await fetch(base+"/rest/v1/rpc/fair_worker129",{
    method:"POST", redirect:"error", signal:AbortSignal.timeout(8000),
    headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},
    body:JSON.stringify({ticket,result,engine:engineId})
  });
  if(!r.ok)throw Error("Worker database call failed.");
  return await r.json();
}

const response=(status:number)=>new Response(null,{status,headers:{"Cache-Control":"no-store"}});
Deno.serve(async request=>{
  if(request.method!=="POST")return response(405);
  const ticket=request.headers.get("x-academy-dispatch")||"";
  if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(ticket))return response(401);
  try {
    const job=await rpc(ticket);
    if(job?.probe===true) {
      await probe133();
      return response(204);
    }
    if(!job?.receipt || job.engine!==engineId)return response(403);
    const saved=await rpc(job.receipt,await scan133(job));
    return response(saved===true?204:409);
  }catch{
    // The database retains the last completed checkpoint and retries after expiry.
    return response(503);
  }
});
