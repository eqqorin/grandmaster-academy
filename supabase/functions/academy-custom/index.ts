import { Chess } from "npm:chess.js@1.4.0";
import { command119 } from "./custom-rules119.mjs";

// Deployment bundles the same custom-rules119.mjs used by the browser editor.
const project=Deno.env.get("SUPABASE_URL")!;
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ||
  JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS")||"{}").default;
const origins=["https://gmacademy.app","https://eqqorin.github.io"];
Deno.serve(async(request: Request)=>{
  const origin=request.headers.get("origin")||"";
  const headers={
    "Access-Control-Allow-Origin":origins.includes(origin)?origin:origins[0],
    "Access-Control-Allow-Methods":"POST, OPTIONS",
    "Access-Control-Allow-Headers":"authorization, apikey, content-type",
    "Vary":"Origin","Cache-Control":"no-store"
  };
  const reply=(data:unknown,status=200)=>Response.json(data,{headers,status});
  if(origin&&!origins.includes(origin))return reply({error:"origin"},403);
  if(request.method==="OPTIONS")return new Response(null,{headers,status:204});
  if(request.method!=="POST")return reply({error:"invalid"},405);
  const auth=request.headers.get("authorization");
  if(!auth?.startsWith("Bearer ")||auth.length>10000)return reply({error:"login"},401);
  try{
    const user=await fetch(project+"/auth/v1/user",{
      headers:{apikey:key,Authorization:auth},redirect:"error",signal:AbortSignal.timeout(5000)
    });
    if(!user.ok)return reply({error:"login"},401);
    const identity=await user.json();
    if(!identity.id||!identity.email_confirmed_at||identity.is_anonymous)return reply({error:"login"},403);
    if(Number(request.headers.get("content-length"))>1300)return reply({error:"invalid"},400);
    const raw=await request.text();
    if(raw.length>1300)return reply({error:"invalid"},400);
    const input=JSON.parse(raw);
    async function call(op:string,args:object){
      const server=new Headers({apikey:key,"Content-Type":"application/json"});
      if(!key.startsWith("sb_secret_"))server.set("Authorization","Bearer "+key);
      const result=await fetch(project+"/rest/v1/rpc/academy_custom119",{
        method:"POST",headers:server,redirect:"error",signal:AbortSignal.timeout(5500),
        body:JSON.stringify({actor:"u:"+identity.id,op,args})
      });
      if(!result.ok)throw Error("Unavailable");
      return result.json();
    }
    return reply(await command119(Chess,call,input));
  }catch(error){
    if(error instanceof SyntaxError)return reply({error:"invalid"},400);
    return reply({error:"network"},503);
  }
});
