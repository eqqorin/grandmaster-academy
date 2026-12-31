// Deploy with the repository's assets/chess.mjs at the same relative path.
// The browser runs Crownforge. No generative service, service-role key or model bill.
import {Chess} from "../../../assets/chess.mjs";
const headers={"Access-Control-Allow-Origin":"https://gmacademy.app",
 "Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info",
 "Access-Control-Allow-Methods":"POST, OPTIONS","Cache-Control":"no-store"};
const reply=(status:number,error:string)=>Response.json({error},{status,headers});

export function validate(args:any){
 const d=args?.data,f=d?.feedback;
 if(typeof args?.key!=="string" || args.key.length>120 || !args.key ||
    !["white","black"].includes(d?.side)|| !["1-0","0-1","1/2-1/2"].includes(d.result) ||
    typeof d.pgn!=="string" || typeof d.start!=="string" || d.start.length>100 ||
    typeof d.summary!=="string" || !d.summary.trim() || d.summary.length>3000 ||
    !Array.isArray(d.moves)||!d.moves.length||d.moves.length>600 ||
    f?.version!==1||!Array.isArray(f.moments)||f.moments.length>4 ||
    ![f.range,f.skill,f.summary,f.drill].every(x=>typeof x==="string"&&x.length>0&&x.length<800))return false;
 const game=new Chess(d.start);
 const seen=new Set();
 for(const m of f.moments){
  if(!Number.isInteger(m.ply)||m.ply<1||m.ply>d.moves.length||seen.has(m.ply)||
   ![m.san,m.best,m.question,m.lesson].every(x=>typeof x==="string"&&x.length>0&&x.length<800))return false;
  seen.add(m.ply);
 }
 for(let i=0;i<d.moves.length;i++){
  const item=d.moves[i],m=f.moments.find((x:{ply:number})=>x.ply===i+1);
  if(m && (game.turn()!==d.side[0] || item.san!==m.san || !game.moves().includes(m.best)))return false;
  if(!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(item.uci))return false;
  const played=game.move(item.uci);
  if(played.lan!==item.uci||played.san!==item.san)return false;
 }
 return game.pgn()===d.pgn;
}

export async function handle(req:Request){
 const origin=req.headers.get("origin");
 if(origin && origin!==headers["Access-Control-Allow-Origin"])return reply(403,"origin");
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return reply(405,"post_only");
 const authorization=req.headers.get("authorization")||"";
 if(!/^Bearer \S+$/i.test(authorization))return reply(401,"sign_in");
 if(!req.headers.get("content-type")?.startsWith("application/json"))return reply(415,"json_only");
 const url=Deno.env.get("SUPABASE_URL")!;
 const apikey=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}").default||Deno.env.get("SUPABASE_ANON_KEY")!;
 const auth={apikey,authorization,"Content-Type":"application/json"};
 try{
  const user=await fetch(url+"/auth/v1/user",{headers:auth,signal:AbortSignal.timeout(5000)});
  if(!user.ok)return reply(user.status>=500?503:401,"sign_in");
  const account=await user.json();
  if(!account.id||account.is_anonymous)return reply(403,"account_required");
  const reader=req.body?.getReader();
  if(!reader)return reply(400,"empty");
  const buffer=new Uint8Array(65536);
  let used=0,args;
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   if(used+value.length>buffer.length){await reader.cancel();return reply(413,"size")}
   buffer.set(value,used);used+=value.length;
  }
  try{
   args=JSON.parse(new TextDecoder().decode(buffer.subarray(0,used)));
   if(args?.owner!==account.id)return reply(403,"owner");
   if(!validate(args))return reply(422,"invalid_review");
  }catch{return reply(422,"invalid_review")}
  // Private, user-supplied coaching only. The existing RPC rechecks ownership,
  // deduplicates retries and saves both the JSON and the readable note atomically.
  const saved=await fetch(url+"/rest/v1/rpc/academy_sync246",{method:"POST",headers:auth,
   body:JSON.stringify({op:"review",args}),signal:AbortSignal.timeout(7000)});
  if(!saved.ok || (await saved.json()).ack!==args.key)return reply(503,"save_failed");
  return Response.json({ack:args.key},{headers});
 }catch{return reply(503,"unavailable")}
}
if(import.meta.main)Deno.serve(handle);
