import {explain_position,version} from './engine.mjs';
import {engineLesson,generate,type Answer,type Facts,type Tier} from './coach.ts';

const origins=new Set(['https://gmacademy.app','https://www.gmacademy.app','http://localhost:54321','http://127.0.0.1:8130','http://localhost:8130']);
class Invalid extends Error {}
type Point={fen:string;playedMove?:string};
type Payload={mode:'game_review'|'comeback_hint';skillTier:Tier;level?:number;points?:Point[];fen?:string};
async function readBody(req:Request):Promise<Payload>{
  if(!req.headers.get('content-type')?.toLowerCase().startsWith('application/json') || !req.body)throw new Invalid();
  const reader=req.body.getReader(),decoder=new TextDecoder();
  let size=0,text='';
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>32768){await reader.cancel();throw new Invalid();}
    text+=decoder.decode(value,{stream:true});
  }
  try{return JSON.parse(text+decoder.decode());}catch{throw new Invalid();}
}
function verify(body:Payload):Facts[] {
  if(!body || !['Beginner','Intermediate','Advanced'].includes(body.skillTier))throw new Invalid();
  const hint=body.mode==='comeback_hint';
  if(hint ? ![1,2,3].includes(body.level??0) : body.mode!=='game_review')throw new Invalid();
  const points=hint?[{fen:body.fen,playedMove:''}]:body.points;
  if(!Array.isArray(points)||points.length<1||points.length>5) throw new Invalid();
  // The browser can send the complete diagnostics object. Never trust its
  // scores, PVs or narrative fields. Recompute using the bundled binary.
  const unique=new Set<string>();
  return points.map(p=>{
    if(typeof p?.fen!=='string'||p.fen.length>160||typeof p.playedMove!=='string'||
       (!hint&&!/^[a-h][1-8][a-h][1-8][nbrq]?$/.test(p.playedMove))) throw new Invalid();
    let d:Facts;
    try{d=explain_position(p.fen,p.playedMove);}catch{throw new Invalid();}
    const key=d.fen+' '+d.playedMove;
    if(unique.has(key))throw new Invalid();
    unique.add(key);
    return d;
  });
}
function serverKey(name:string,legacy:string){
  const keys=JSON.parse(Deno.env.get(name)??'{}');
  return keys.default??Deno.env.get(legacy);
}
async function handle(req:Request){
  const origin=req.headers.get('origin');
  const headers=new Headers({'Cache-Control':'no-store','Vary':'Origin',
    'Access-Control-Allow-Methods':'POST, OPTIONS',
    'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info'});
  const send=(status:number,data:unknown)=>Response.json(data,{status,headers});
  if(origin&&!origins.has(origin))return send(403,{error:'Origin denied'});
  if(origin)headers.set('Access-Control-Allow-Origin',origin);
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return send(405,{error:'POST required'});
  const auth=req.headers.get('authorization')??'';
  if(!/^Bearer [^\s]+$/i.test(auth))return send(401,{error:'Sign in required'});
  try {
    const url=Deno.env.get('SUPABASE_URL')!;
    const api=serverKey('SUPABASE_PUBLISHABLE_KEYS','SUPABASE_ANON_KEY');
    const service=serverKey('SUPABASE_SECRET_KEYS','SUPABASE_SERVICE_ROLE_KEY');
    if(!url||!api||!service)throw Error('Configuration');
    const user=await fetch(url+'/auth/v1/user',{headers:{apikey:api,Authorization:auth},
      signal:AbortSignal.timeout(5000),redirect:'error'});
    if(!user.ok)return send(401,{error:'Sign in required'});
    const identity=await user.json();
    if(!identity.id||identity.is_anonymous||identity.role!=='authenticated')
      return send(403,{error:'Member account required'});
    async function rpc(name:string, args:Record<string,unknown>){
      const headers:Record<string,string>={apikey:service,'Content-Type':'application/json'};
      if(!service.startsWith('sb_secret_'))headers.Authorization='Bearer '+service;
      const res=await fetch(url+'/rest/v1/rpc/'+name,{method:'POST',headers,redirect:'error',
        body:JSON.stringify(args),signal:AbortSignal.timeout(5000)});
      if(!res.ok)throw Error('Database unavailable');
      return res.json();
    }
    if(await rpc('coach_quota',{p_user:identity.id})!==true)
      return send(429,{error:'Coach limit reached. Try again later.'});
    const body=await readBody(req),facts=verify(body);
    const key=Deno.env.get("OPENAI_API_KEY")?.trim();
    if(!key){
      if(body.mode==='comeback_hint'){
        const level=body.level!;
        return send(200,{source:'Crownforge',level,hint:engineLesson(facts[0],body.skillTier).hints[level-1],
          ...(level===3?{pvSan:facts[0].pvSan.best}:{})});
      }
      return send(200,{source:'Crownforge',points:facts.map(d=>({
        playedMove:d.playedMove,bestMove:d.bestMove,pvSan:d.pvSan,
        takeaway:engineLesson(d,body.skillTier).takeaway
      }))});
    }
    const answers:Answer[]=[];
    const claims=facts.map((d,i)=>({i,args:{p_fen:d.fen,p_move:d.playedMove,p_tier:body.skillTier,p_lease:crypto.randomUUID()}}));
    const owned:typeof claims=[];
    // Acquire keys in stable order. Never generate for another worker's lease.
    try{
      for(const claim of claims.sort((a,b)=>(a.args.p_fen+a.args.p_move).localeCompare(b.args.p_fen+b.args.p_move))){
        const r=await rpc('coach_claim',{...claim.args,p_version:version});
        if(r.state==='hit') answers[claim.i]=r.answer;
        else if(r.state==='claimed')owned.push(claim);
        else {headers.set('Retry-After','2');return send(409,{error:'Coach is preparing this position.'});}
      }
      if(owned.length){
        const generated=await generate(owned.map(x=>facts[x.i]),body.skillTier,key);
        await Promise.all(owned.map(async({i,args},j)=>{
          if(!await rpc('coach_complete',{...args,p_answer:generated[j]}))throw Error('Lease expired');
          answers[i]=generated[j];
        }));
      }
    } finally {
      await Promise.allSettled(owned.filter(x=>!answers[x.i]).map(x=>rpc('coach_complete',{...x.args,p_answer:null})));
    }
    if(body.mode==='comeback_hint'){
      const level=body.level!;
      return send(200,{level,hint:answers[0].hints[level-1],...(level===3?{pvSan:facts[0].pvSan.best}:{})});
    }
    return send(200,{points:facts.map((d,i)=>({playedMove:d.playedMove,bestMove:d.bestMove,
      takeaway:answers[i].takeaway,pvSan:d.pvSan}))});
  }catch(e){
    return e instanceof Invalid?send(400,{error:'Invalid coaching position or request'}):
      send(503,{error:'Coach unavailable. Use the engine line for now.'});
  }
}
Deno.serve(handle);
