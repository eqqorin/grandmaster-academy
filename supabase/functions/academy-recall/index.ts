// Forward the student's JWT. No elevated key or model calls.
const headers = {
 "Access-Control-Allow-Origin":"https://gmacademy.app",
 "Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info",
 "Access-Control-Allow-Methods":"POST, OPTIONS",
 "Cache-Control":"no-store"
};
Deno.serve(async (req: Request) => {
 const fail=(status:number)=>Response.json({error:"Lesson unavailable"},{status,headers});
 if(req.method==="OPTIONS")return new Response(null,{headers});
 if(req.method!=="POST")return fail(405);
 const auth=req.headers.get("Authorization");
 if(!auth?.startsWith("Bearer "))return fail(401);
 try{
  const raw=await req.text();
  if(raw.length>512)return fail(413);
  const {focus="",rating=800,card_id=null,choice=null}=JSON.parse(raw);
  if(typeof focus!=="string"||focus.length>60||!Number.isInteger(rating)||rating<100||rating>4000||
     (card_id!==null&&(!Number.isInteger(card_id)||card_id<1||card_id>24||![1,2].includes(choice))))return fail(400);
  const key=JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS")||"{}").default||Deno.env.get("SUPABASE_ANON_KEY");
  if(!key)return fail(503);
  const r=await fetch(Deno.env.get("SUPABASE_URL")+"/rest/v1/rpc/academy_recall258",{
    method:"POST",headers:{Authorization:auth,apikey:key,"Content-Type":"application/json"},
    body:JSON.stringify({focus,rating,card_id,choice}),signal:AbortSignal.timeout(7000)
  });
  if(!r.ok)return fail(r.status);
  return Response.json(await r.json(),{headers});
 }catch{return fail(400)}
});