// Optional, authenticated prompt selection. The model receives only SAN pairs.
// No model-authored moves, HTML, identities, PGN metadata or arbitrary prose.
const headers = {
  "Access-Control-Allow-Origin":"https://gmacademy.app",
  "Access-Control-Allow-Headers":"authorization, apikey, content-type",
  "Access-Control-Allow-Methods":"POST, OPTIONS", "Cache-Control":"no-store"
};
const reply = (status:number, body:unknown = {}) => Response.json(body,{status,headers});
const topics = ["checks","exchanges","safety","plan"];
const san = /^(?:O-O(?:-O)?|[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?)[+#]?$/;
export async function handle(req:Request) {
  if (req.headers.get("origin") && req.headers.get("origin") !== headers["Access-Control-Allow-Origin"]) return reply(403);
  if (req.method === "OPTIONS") return new Response(null,{status:204,headers});
  if (req.method !== "POST") return reply(405);
  const authorization = req.headers.get("authorization") || "";
  if (!/^Bearer \S+$/.test(authorization)) return reply(401);
  const key = Deno.env.get("OPENAI_API_KEY");
  if (!key) return reply(503);
  try {
    const reader = req.body?.getReader();
    if (!reader) return reply(400);
    const buffer = new Uint8Array(1024);
    let offset = 0;
    while (true) {
      const {value,done} = await reader.read();
      if (done) break;
      if (offset + value.length > buffer.length) { await reader.cancel(); return reply(413); }
      buffer.set(value,offset); offset += value.length;
    }
    const pairs = JSON.parse(new TextDecoder().decode(buffer.subarray(0,offset)));
    if (!Array.isArray(pairs) || !pairs.length || pairs.length > 3 ||
        !pairs.every(p=>Array.isArray(p) && p.length === 2 && p.every(s=>typeof s === "string" && san.test(s)))) return reply(400);
    // PostgREST validates the member JWT and atomically reserves a daily call.
    const keys = Deno.env.get("SUPABASE_PUBLISHABLE_KEYS");
    const apikey = (keys && JSON.parse(keys).default) || Deno.env.get("SUPABASE_ANON_KEY");
    if (!apikey) return reply(503);
    const quota = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/reserve_review_coach",{
      method:"POST",headers:{authorization,apikey,"Content-Type":"application/json"},
      body:"{}",signal:AbortSignal.timeout(5000)
    });
    if (!quota.ok) return reply(403);
    if (await quota.json() !== true) return reply(429);
    const result = await fetch("https://api.openai.com/v1/chat/completions", {
      method:"POST", headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
      body:JSON.stringify({
        model:Deno.env.get("REVIEW_COACH_MODEL") || "gpt-4.1-mini",store:false,max_completion_tokens:100,
        messages:[{role:"system",content:"For each [played, engine suggestion] chess SAN pair, choose the most relevant practice topic in order. Use checks for forcing checks or mate, exchanges for captures, safety for king safety, plan for quiet moves."},
          {role:"user",content:JSON.stringify(pairs)}],
        response_format:{type:"json_schema",json_schema:{name:"review",strict:true,schema:{
          type:"object",additionalProperties:false,required:["topics"],
          properties:{topics:{type:"array",items:{type:"string",enum:topics}}}
        }}}
      }),signal:AbortSignal.timeout(9000)
    });
    if (!result.ok) return reply(502);
    const selected = JSON.parse((await result.json()).choices[0].message.content).topics;
    if (!Array.isArray(selected) || selected.length !== pairs.length || !selected.every(t=>topics.includes(t))) return reply(502);
    return reply(200,{topics:selected});
  } catch { return reply(503); }
}
if (import.meta.main) Deno.serve(handle);
