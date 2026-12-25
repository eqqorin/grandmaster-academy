import React,{useEffect,useState} from 'react'
import {Chess} from 'chess.js'
import {Board} from './Board.tsx'
import {db} from './client.ts'
import type {Position} from '../../packages/shared.ts'
function evaluate(worker:Worker,fen:string){
 return new Promise<{score:number,best:string}>((resolve,reject)=>{
   let score=0
   const timer=setTimeout(()=>reject(Error('Engine timed out')),12000)
   worker.onerror=()=>{clearTimeout(timer);reject(Error('Engine unavailable'))}
   worker.onmessage=e=>{
     const s=String(e.data),m=s.match(/score (cp|mate) (-?\d+)/)
     if(m)score=m[1]==='mate'?Math.sign(Number(m[2]))*10000:Number(m[2])
     if(s.startsWith('bestmove ')){clearTimeout(timer);resolve({score,best:s.split(' ')[1]})}
   }
   worker.postMessage('position fen '+fen)
   worker.postMessage('go depth 10')
 })
}
export function Review({game:g,user}:{game:Position,user:string}){
 const [msg,say]=useState(''),[puzzle,set]=useState<{fen:string,best:string}>()
 const [run,go]=useState(false)
 useEffect(()=>{
   if(!run)return
   const w=new Worker('/engine/stockfish-19-lite-single.js')
   let stop=false
   async function analyze(){
     w.postMessage('uci');w.postMessage('isready')
     const c=new Chess()
     let worst=0,focus='',task:{fen:string,best:string}|undefined,previous:{score:number,best:string}|undefined
     for(const [i,u] of g.moves.entries()){
       if(stop)return
       say('Analyzing move '+(i+1)+' of '+g.moves.length)
       const fen=c.fen(),before:{score:number,best:string}=previous||await evaluate(w,fen)
       if(stop)return
       const played=c.move(u)
       const after:{score:number,best:string}=c.isGameOver()?{score:c.isCheckmate()?-10000:0,best:''}:await evaluate(w,c.fen())
       previous=after
       if((i%2?g.black:g.white)!==user||u===before.best)continue
       const loss=before.score+after.score
       if(loss>worst&&loss>=100){
         const alt=new Chess(fen).move(before.best)
         const theme=alt.san.includes('#')?'missed mate':alt.captured?'missed capture':
           alt.san.includes('+')?'forcing check':i<16?'opening development':'candidate selection'
         focus='Move '+(1+Math.floor(i/2))+' · '+played.san+' · '+theme+
           '. Today, compare two alternatives and calculate the strongest reply. Repeat tomorrow without hints.'
         task={fen,best:before.best};worst=loss
       }
     }
     if(!stop){set(task);say(focus||'No large loss detected at depth 10. Revisit the opening and explain each piece move.')}
   }
   analyze().catch(()=>{if(!stop)say('Analysis unavailable. Check engine files.')}).finally(()=>w.terminate())
   return ()=>{stop=true;w.terminate()}
 },[run,g.id,user])
 return <section><h2>My Coach</h2>
 <p>{Math.ceil(g.moves.length/2)} moves · {g.reason}. {g.moves[0]==='e2e4'?
 'King pawn opening · Check who controlled d5 and whether both knights developed before a second queen move.':
 g.moves[0]==='d2d4'?'Queen pawn opening · Compare c4 with a quiet developing move.':'Opening study · Check center control and king safety before attacking.'}</p>
 <a download={g.id+'.pgn'} href={'data:text/plain;charset=utf-8,'+encodeURIComponent(g.pgn)}>Save PGN</a>
 <button disabled={run} onClick={()=>go(true)}>Analyze my game</button><p>{msg}</p>
 {puzzle&&<><p>Replay the critical position. Find the engine choice.</p>
 <Board chess={new Chess(puzzle.fen)} flip={g.black===user} play={move=>{
   if(move===puzzle.best){
     say('Found it. Repeat the position tomorrow.')
     void db.from('arena_progress').insert({item:'review:'+g.id}).then(({error})=>{
       if(error&&error.code!=='23505')say('Solved locally. Progress could not sync.')
     })
   }else say('Try another move. Check forcing replies first.')
 }}/><details><summary>Show suggestion</summary>{puzzle.best}</details></>}
 </section>
}
