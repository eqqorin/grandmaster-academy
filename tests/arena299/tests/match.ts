import WebSocket from 'ws'
import {createClient} from '@supabase/supabase-js'
import type {Packet} from '../packages/shared.ts'
import assert from 'node:assert/strict'
const env=process.env
async function seat(email:string){
 const db=createClient(env.SUPABASE_URL!,env.SUPABASE_KEY!,{auth:{persistSession:false,autoRefreshToken:false}})
 const {data,error}=await db.auth.signInWithPassword({email,password:env.TEST_PASSWORD!})
 if(error)throw error
 const ws=new WebSocket('ws://localhost:'+(env.PORT||8080),{origin:env.ORIGIN})
 const packets:Packet[]=[]
 ws.on('message',m=>packets.push(JSON.parse(m.toString())))
 function send(m:object){ws.send(JSON.stringify(m))}
 async function wait(ok:(p:Packet)=>boolean){
   for(let i=0;i<500;i++){
     const j=packets.findIndex(ok)
     if(j>=0)return packets.splice(j,1)[0]
     await new Promise(r=>setTimeout(r,20))
   }
   throw Error('Socket timeout')
 }
 ws.on('open',()=>send({type:'auth',token:data.session.access_token}))
 const first=await wait(p=>p.type!=='error')
 return {ws,send,wait,id:first.user,first}
}
if(env.ALLOW_ISOLATED_TEST!=='yes')throw Error('Requires isolated, empty staging queue')
const a=await seat(env.TEST_A!),b=await seat(env.TEST_B!)
assert.notEqual(a.id,b.id)
for(const p of [a,b]){
 assert.ok(!p.first.game||p.first.game.outcome)
 p.send({type:'queue',seconds:60,rated:false})
}
const g=(await a.wait(p=>p.type==='state')).game!
assert.equal((await b.wait(p=>p.type==='state')).game?.id,g.id)
assert.deepEqual(new Set([a.id,b.id]),new Set([g.white,g.black]))
const [w,k]=a.id===g.white?[a,b]:[b,a]
const m={type:'move',id:g.id,version:0,move:'e2e4'}
k.send(m)
await k.wait(p=>p.type==='error')
w.send(m)
await k.wait(p=>p.game?.moves[0]==='e2e4')
k.ws.terminate()
const back=await seat(k===a?env.TEST_A!:env.TEST_B!)
assert.equal(back.first.game?.version,1)
back.send({type:'resign',id:g.id,version:1})
await w.wait(p=>p.game?.outcome==='1-0')
back.ws.close();w.ws.close()
console.log('Two-player game and reconnect OK')
