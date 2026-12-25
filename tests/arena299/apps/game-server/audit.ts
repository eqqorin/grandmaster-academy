import {createRequire} from 'node:module'
import postgres from 'postgres'
import {Chess} from 'chess.js'
import type {Position} from '../../packages/shared.ts'
const require=createRequire(import.meta.url)
const db=postgres(process.env.DATABASE_URL!,{prepare:false,max:1,
 ssl:process.env.DB_LOCAL==='1'?false:'require'})
const id=process.argv[2]
if(!id)throw Error('Supply one finished game ID')
const [row]=await db`select state from arena.games where id=${id} and finished is not null`
if(!row)throw Error('Finished game required')
const g:Position=row.state
let callback:(s:string)=>void=()=>{}
const engine=require('stockfish')('lite-single',(s:string)=>callback(s))
function best(fen:string){
 return new Promise<string>((resolve,reject)=>{
   const t=setTimeout(()=>reject(Error('Engine timed out')),30000)
   callback=s=>{if(s.startsWith('bestmove ')){clearTimeout(t);resolve(s.split(' ')[1])}}
   engine.processCommand('position fen '+fen)
   engine.processCommand('go depth 12')
 })
}
try{
 const c=new Chess(),count=[0,0],hits=[0,0]
 for(const [i,move] of g.moves.entries()){
   if(i>=12&&c.moves().length>=3){
     count[i%2]++
     if(await best(c.fen())===move)hits[i%2]++
   }
   c.move(move)
 }
 for(const side of [0,1]){
   const evidence={depth:12,eligible:count[side],matches:hits[side]}
   console.log(side?'Black':'White',evidence)
   if(count[side]>=20&&hits[side]/count[side]>=.95){
     const player=side?g.black:g.white
     await db`insert into arena.reviews(game,player,evidence) values
       (${id},${player},${db.json(evidence)}) on conflict(game,player) do update
       set evidence=arena.reviews.evidence||excluded.evidence`
   }
 }
}finally{engine.terminate();await db.end()}
