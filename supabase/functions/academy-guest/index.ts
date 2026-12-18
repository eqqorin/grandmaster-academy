import {Chess} from 'npm:chess.js@1.4.0'
import {command} from '../academy-play/rules.js'
const base=Deno.env.get('SUPABASE_URL')!
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const headers={'Access-Control-Allow-Origin':'https://eqqorin.github.io','Access-Control-Allow-Headers':'apikey,content-type','Access-Control-Allow-Methods':'POST,OPTIONS','Cache-Control':'no-store'}
const reply=(data:unknown,status=200)=>Response.json(data,{status,headers})
async function hash(value:string){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))),b=>b.toString(16).padStart(2,'0')).join('')
}
async function call(name:string,body:object){
 const r=await fetch(base+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:service,Authorization:'Bearer '+service,'Content-Type':'application/json'},body:JSON.stringify(body)})
 const value=await r.json()
 if(!r.ok)throw Error(value.code==='P0001'?value.message:'Game service unavailable')
 return value
}
const allowed=new Set(['lobby','friend','join','read','move','resign','cancel','offer','accept','decline','rematch'])
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers})
 if(req.method!=='POST'||req.headers.get('origin')!==headers['Access-Control-Allow-Origin'])return reply({error:'Forbidden'},403)
 try{
 if(Number(req.headers.get('content-length'))>1500)return reply({error:'Request too large'},413)
 const raw=await req.text()
 if(raw.length>1500)return reply({error:'Request too large'},413)
 const input=JSON.parse(raw)
 if(!allowed.has(input.op))return reply({error:'Private guest games only'},403)
 if(typeof input.guest!=='string'||!/^[a-f0-9]{64}$/.test(input.guest))return reply({error:'Guest key required'},401)
 const player=await hash('academy-guest-v1:'+input.guest)
 const ip=req.headers.get('cf-connecting-ip')||req.headers.get('x-forwarded-for')?.split(',')[0].trim()||'unknown'
 const network=await hash(service+'|guest-limit|'+ip)
 const ok=await call('guest_budget',{network_key:network,player_key:player,creating:['friend','rematch'].includes(input.op)})
 if(ok!==true)return reply({error:'Guest limit reached. Please try again later.'},429)
 const rpc=async(actor:string,op:string,args:object)=>{
 const data=await call('academy_play',{actor,op,args})
 if(op==='lobby')data.leaders=[]
 return data
 }
 return reply(await command(Chess,rpc,'g:'+player,input))
 }catch(e){
 const message=e instanceof Error?e.message:''
 return reply({error:['Invalid game code','Invalid move','Wait for your turn','Stale game','Game unavailable','Invite unavailable','Resume your existing game','No completed game','Action unavailable','Waiting for opponent','Unknown time control','Please wait a minute','Game service unavailable'].includes(message)?message:'Request rejected'},400)
 }
})
