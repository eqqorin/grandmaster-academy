import postgres from 'postgres'
import {createClient} from '@supabase/supabase-js'
import {WebSocketServer,WebSocket} from 'ws'
import {randomInt} from 'node:crypto'
import {type Position,type Packet,type Request,pools,clocks} from '../../packages/shared.ts'
import {pair,start,step,type Ticket} from './rules.ts'
import {review} from './review.ts'

function env(k:string){const v=process.env[k];if(!v)throw Error('Missing '+k);return v}
const origin=env('ORIGIN'),url=env('SUPABASE_URL'),token=env('RATING_TOKEN')
if(token.length<32)throw Error('Use a strong rating token')
const auth=createClient(url,env('SUPABASE_KEY'),{auth:{persistSession:false,autoRefreshToken:false}})
const db=postgres(env('DATABASE_URL'),{prepare:false,ssl:process.env.DB_LOCAL==='1'?false:'require',max:8})
const peers=new Map<string,Set<WebSocket>>()
const games=new Map<string,Position>()
const seats=new Map<string,string>()
const queued=new Set<string>()
const locks=new Map<string,Promise<void>>()
function serial(key:string,job:()=>Promise<void>){
  const after=(locks.get(key)||Promise.resolve()).then(job)
  const done=after.catch(()=>{}).finally(()=>{if(locks.get(key)===done)locks.delete(key)})
  locks.set(key,done)
  return after
}
function send(ws:WebSocket,user:string,data:Omit<Packet,'now'|'user'>){
  if(ws.bufferedAmount>262144)return ws.terminate()
  if(ws.readyState===WebSocket.OPEN)ws.send(JSON.stringify({...data,user,now:Date.now()}))
}
function tell(user:string,data:Omit<Packet,'now'|'user'>){
  for(const ws of peers.get(user)||[])send(ws,user,data)
}
function publish(g:Position){
  for(const u of [g.white,g.black]){
    queued.delete(u)
    if(g.outcome)seats.delete(u)
    else seats.set(u,g.id)
    tell(u,{type:'state',game:g})
  }
  if(g.outcome)games.delete(g.id)
  else games.set(g.id,g)
}
async function sync(user:string){
  const g=games.get(seats.get(user)||'')
  if(g)return tell(user,{type:'state',game:g})
  const [last]=await db`select state from arena.games where white=${user} or black=${user}
    order by created_at desc limit 1`
  if(!seats.has(user))tell(user,{type:'lobby',queued:queued.has(user),game:last?.state})
}
async function match(){
  const now=Date.now()
  const result=await db.begin(async tx=>{
    const expired=await tx`delete from arena.queue where expires<=${now} returning player`
    const rows=await tx`select q.*,r.r from arena.queue q join arena.ratings r using(player,seconds)
      order by entered,player`
    const tickets:Ticket[]=rows.filter(x=>peers.has(x.player)).map(x=>({
      player:x.player,r:x.r,seconds:x.seconds,rated:x.rated,entered:Number(x.entered)
    }))
    const found=pair(tickets)
    if(!found)return {expired,g:undefined}
    const [a,b]=randomInt(2)?found:found.reverse()
    const g=start(a.player,b.player,a.seconds,a.rated,Date.now())
    await tx`insert into arena.games(id,white,black,state) values
      (${g.id},${g.white},${g.black},${tx.json(g)})`
    await tx`insert into arena.seats values(${g.white},${g.id}),(${g.black},${g.id})`
    await tx`delete from arena.queue where player in (${g.white},${g.black})`
    return {expired,g}
  })
  for(const x of result.expired){
    queued.delete(x.player)
    tell(x.player,{type:'lobby',queued:false})
  }
  if(result.g)publish(result.g)
}
async function handle(user:string,m:Request,at:number){
  if(m.type==='auth')throw Error()
  if(m.type==='sync')return sync(user)
  if(m.type==='queue'||m.type==='cancel')return serial('queue',async()=>{
    if(seats.has(user))return sync(user)
    if(m.type==='cancel'){
      await db`delete from arena.queue where player=${user}`
      queued.delete(user)
      return tell(user,{type:'lobby',queued:false})
    }
    if(!pools.some(s=>s===m.seconds)||typeof m.rated!=='boolean')throw Error()
    await db`insert into arena.ratings(player,seconds) values(${user},${m.seconds}) on conflict do nothing`
    const [rating]=await db`select r from arena.ratings where player=${user} and seconds=${m.seconds}`
    await db`insert into arena.queue values(${user},${m.seconds},${m.rated},${at},${at+120000})
      on conflict(player) do nothing`
    queued.add(user)
    tell(user,{type:'lobby',queued:true,rating:Math.round(rating.r)})
    await match()
  })
  if(!('id' in m)||seats.get(user)!==m.id||!['move','draw','decline','resign'].includes(m.type))throw Error()
  return change(m.id,user,m.type,at,m.version,m.move)
}
function change(id:string,user:string,kind:string,at:number,version:number,move?:string){
  return serial(id,async()=>{
    const old=games.get(id)
    if(!old||old.version!==version){if(kind!=='tick')await sync(user);return}
    if(kind==='move'&&typeof move!=='string')throw Error()
    const g=step(old,user,kind,at,move)
    if(g===old)return
    await db.begin(async tx=>{
      const rows=await tx`update arena.games set state=${tx.json(g)},
        finished=case when ${!!g.outcome} then clock_timestamp() else null end
        where id=${id} and finished is null and (state->>'version')::int=${version} returning id`
      if(!rows.length)throw Error('Write conflict')
      if(g.outcome){
        await tx`delete from arena.seats where game=${id}`
        for(const i of [0,1]){
          const flag=review(g,i)
          if(flag)await tx`insert into arena.reviews(game,player,evidence)
             values(${id},${i?g.black:g.white},${tx.json(flag)})`
        }
      }
    })
    publish(g)
    if(g.outcome)void settle()
  })
}
let working=false
async function settle(){
  if(working)return
  working=true
  try{
    const jobs=await db`select id from arena.games where finished is not null and (rated_at is null or archived_at is null) limit 1`
    if(jobs.length){
      const r=await fetch(url+'/functions/v1/update-rating',{method:'POST',
        headers:{'x-arena-token':token},signal:AbortSignal.timeout(10000)})
      if(!r.ok)throw Error()
      await r.text()
    }
  }catch{console.error('Settlement pending retry')}finally{working=false}
}
for(const row of await db`select state from arena.games where finished is null`)publish(row.state)
await db`delete from arena.queue`
const server=new WebSocketServer({port:Number(process.env.PORT||8080),maxPayload:8192,
  perMessageDeflate:false,verifyClient:(info:{origin:string})=>info.origin===origin})
server.on('connection',ws=>{
  let user='',busy=false,alive=true,limit=30,reset=Date.now()
  const deadline=setTimeout(()=>ws.close(4001),10000)
  let expiry:ReturnType<typeof setTimeout>|undefined
  ws.on('error',()=>ws.terminate())
  ws.on('pong',()=>{alive=true})
  const ping=setInterval(()=>{if(!alive)return ws.terminate();alive=false;ws.ping()},20000)
  ws.on('close',()=>{
    clearInterval(ping);clearTimeout(deadline);clearTimeout(expiry)
    const set=peers.get(user)
    set?.delete(ws)
    if(set&&!set.size){
      peers.delete(user)
      void serial('queue',async()=>{
        if(peers.has(user))return
        await db`delete from arena.queue where player=${user}`
        queued.delete(user)
      }).catch(()=>console.error('Queue cleanup failed'))
    }
  })
  ws.on('message',async (raw,binary)=>{
    const at=Date.now()
    if(at-reset>1000){reset=at;limit=30}
    if(binary||--limit<0)return ws.close(1008)
    try{
      const m=JSON.parse(raw.toString()) as Request
      if(!user){
        if(busy||m.type!=='auth'||typeof m.token!=='string')return ws.close(4001)
        busy=true
        const {data,error}=await auth.auth.getUser(m.token)
        if(error||!data.user||data.user.is_anonymous)throw Error()
        const end=JSON.parse(Buffer.from(m.token.split('.')[1],'base64url').toString()).exp*1000
        if(!Number.isFinite(end)||end<=Date.now())throw Error()
        const id=data.user.id
        await db`insert into arena.players(id) values(${id}) on conflict do nothing`
        if(ws.readyState!==WebSocket.OPEN)return
        user=id
        clearTimeout(deadline)
        expiry=setTimeout(()=>ws.close(4001),Math.min(end-Date.now(),3600000))
        if(!peers.has(user))peers.set(user,new Set())
        peers.get(user)!.add(ws)
        if(peers.get(user)!.size>1)tell(user,{type:"error",message:"Another tab or device is connected."})
        await sync(user)
      }else await handle(user,m,at)
    }catch{
      if(!user)return ws.close(4001)
      send(ws,user,{type:'error',message:'Request rejected. Refreshing position.'})
      await sync(user).catch(()=>ws.close(1011))
    }
  })
})
setInterval(()=>{
  const now=Date.now()
  for(const g of games.values())if(!locks.has(g.id)&&!clocks(g,now)[g.moves.length%2])
    void change(g.id,g.white,'tick',now,g.version).catch(()=>console.error('Clock retry'))
},100)
setInterval(()=>{if(queued.size&&!locks.has('queue'))void serial('queue',match).catch(()=>console.error('Matching retry'))},2000)
setInterval(settle,15000)
void settle()
