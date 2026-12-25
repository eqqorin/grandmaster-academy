import React,{useEffect,useState} from 'react'
import {Chess} from 'chess.js'
import {db} from './client.ts'
import {Board} from './Board.tsx'
type Content={lessons:{id:number,title:string,content:string}[],puzzles:{id:number,fen:string,solution:string[]}[]}
export function Training({user}:{user:string}){
 const key='arena:'+user
 const [data,set]=useState<Content>(()=>JSON.parse(localStorage.getItem('training')||'{"lessons":[],"puzzles":[]}'))
 const [done,mark]=useState<string[]>(()=>JSON.parse(localStorage.getItem(key)||'[]'))
 const [note,say]=useState('')
 function complete(item:string){
   localStorage.setItem(key+':pending:'+item,'1')
   mark(old=>[...new Set([...old,item])])
   void flush()
 }
 async function flush(){
   const prefix=key+':pending:'
   for(const k of Object.keys(localStorage).filter(k=>k.startsWith(prefix))){
     const {error}=await db.from('arena_progress').insert({item:k.slice(prefix.length)})
     if(!error||error.code==='23505')localStorage.removeItem(k)
   }
   say(Object.keys(localStorage).some(k=>k.startsWith(prefix))?'Waiting to sync':'')
 }
 useEffect(()=>localStorage.setItem(key,JSON.stringify(done)),[key,done])
 useEffect(()=>{
   async function refresh(){
     const {data}=await db.from('arena_progress').select('item')
     if(data)mark(old=>[...new Set([...old,...data.map(r=>String(r.item))])])
   }
   async function load(){
     const [a,b]=await Promise.all([db.from('arena_lessons').select(),db.from('arena_puzzles').select()])
     if(a.data&&b.data){
       const next={lessons:a.data,puzzles:b.data} as Content
       set(next);localStorage.setItem('training',JSON.stringify(next))
     }
     await flush();await refresh()
   }
   void load()
   const channel=db.channel(key).on('postgres_changes',{event:'INSERT',schema:'public',table:'arena_progress',
     filter:'player=eq.'+user},refresh).subscribe(status=>{if(status==='SUBSCRIBED')void refresh()})
   window.addEventListener('online',load)
   return ()=>{window.removeEventListener('online',load);void db.removeChannel(channel)}
 },[user])
 return <section><h2>Practice</h2>{data.lessons.map(l=><details key={l.id}>
   <summary>{done.includes('lesson:'+l.id)?'✓ ':''}{l.title}</summary><p>{l.content}</p>
   <button onClick={()=>complete('lesson:'+l.id)}>Complete</button></details>)}
 {data.puzzles.map(p=><details key={p.id}><summary>{done.includes('puzzle:'+p.id)?'✓ ':''}Find the best move · {p.id}</summary>
 <Board chess={new Chess(p.fen)} flip={new Chess(p.fen).turn()==='b'} play={m=>{
   if(m===p.solution[0])complete('puzzle:'+p.id)
   else say('Try again')
 }}/></details>)}<p role="status">{note}</p></section>
}
