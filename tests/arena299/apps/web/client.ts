import {createClient} from '@supabase/supabase-js'
import {useState,useEffect,useRef} from 'react'
import type {Packet,Position,Request} from '../../packages/shared.ts'
export const db=createClient(import.meta.env.VITE_URL,import.meta.env.VITE_KEY)
export function useMatch(token:string){
 const socket=useRef<WebSocket|null>(null)
 const [game,set]=useState<Position>()
 const [online,connect]=useState(false)
 const [queued,queue]=useState(false)
 const [offset,adjust]=useState(0)
 const [note,notify]=useState('')
 function send(m:Request){
   if(socket.current?.readyState===1)socket.current.send(JSON.stringify(m))
 }
 useEffect(()=>{
   let stop=false,retry=500,timer:number
   function dial(){
     const ws=socket.current=new WebSocket(import.meta.env.VITE_SOCKET)
     ws.onopen=()=>ws.send(JSON.stringify({type:'auth',token}))
     ws.onmessage=e=>{
       if(stop)return
       const m:Packet=JSON.parse(e.data)
       connect(true);retry=500;adjust(m.now-Date.now())
       if(m.type==='error'){notify(m.message||'Retry');return}
       if(m.game)set(m.game)
       queue(Boolean(m.queued))
       if(m.type==='state')notify('')
       if(m.rating)notify('Pool rating '+m.rating)
     }
     ws.onclose=e=>{
       if(stop)return
       connect(false)
       if(e.code===4001)void db.auth.refreshSession()
       timer=window.setTimeout(dial,retry)
       retry=Math.min(10000,retry*2)
     }
   }
   dial()
   const sync=()=>send({type:'sync'})
   window.addEventListener('focus',sync)
   document.addEventListener('visibilitychange',sync)
   return ()=>{stop=true;clearTimeout(timer);socket.current?.close()
     window.removeEventListener('focus',sync);document.removeEventListener('visibilitychange',sync)}
 },[token])
 return {game,online,queued,offset,note,send}
}
