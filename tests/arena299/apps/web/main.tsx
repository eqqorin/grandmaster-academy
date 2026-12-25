import React,{useEffect,useState,useMemo} from 'react'
import {createRoot} from 'react-dom/client'
import type {Session} from '@supabase/supabase-js'
import {Chess} from 'chess.js'
import {clocks,pools,type Position} from '../../packages/shared.ts'
import {db,useMatch} from './client.ts'
import {Review} from './Review.tsx'
import {Board} from './Board.tsx'
import {Training} from './Training.tsx'
import './style.css'
import {themeCSS} from '../../../../theme/tokens.ts'

const theme = document.createElement('style')
theme.textContent = themeCSS
document.head.append(theme)

function Clock({g,side,offset}:{g:Position,side:number,offset:number}){
 const [now,set]=useState(Date.now())
 useEffect(()=>{const timer=setInterval(()=>set(Date.now()),100);return ()=>clearInterval(timer)},[])
 const s=Math.ceil(clocks(g,now+offset)[side]/1000)
 return <time className={g.moves.length%2===side&&!g.outcome?'active':''}>
 {side?'Black':'White'} · {Math.floor(s/60)}:{String(s%60).padStart(2,'0')}</time>
}
function Arena({session}:{session:Session}){
 const {game:g,online,queued,offset,note,send}=useMatch(session.access_token)
 const [seconds,set]=useState(300),[rated,toggle]=useState(true)
 const user=session.user.id,flip=g?.black===user,live=g&&!g.outcome
 const c=useMemo(()=>{const board=new Chess();g?.moves.forEach(u=>board.move(u));return board},[g])
 function act(type:'move'|'draw'|'resign'|'decline',move?:string){
   if(g&&online)send({type,id:g.id,version:g.version,move})
 }
 useEffect(()=>{
   function key(e:KeyboardEvent){
     if(e.key==='Escape'&&queued)send({type:'cancel'})
     if(e.key==='ArrowRight'||e.key==='ArrowLeft'||e.key==='ArrowUp'||e.key==='ArrowDown'){
       const keys=Array.from(document.querySelectorAll<HTMLButtonElement>('article .board button'))
       const i=keys.indexOf(document.activeElement as HTMLButtonElement)
       if(i<0)return
       e.preventDefault()
       keys[i+({ArrowRight:1,ArrowLeft:-1,ArrowUp:-8,ArrowDown:8}[e.key]||0)]?.focus()
     }
   }
   window.addEventListener('keydown',key)
   return ()=>window.removeEventListener('keydown',key)
 },[queued,send])
 return <><header>♞ Grandmaster Academy <button onClick={()=>db.auth.signOut()}>Sign out</button></header>
 <main><article>{g&&<Clock g={g} offset={offset} side={flip?0:1}/>}
 <Board key={g?.id+':'+g?.version} chess={c} flip={flip} last={g?.moves.at(-1)}
 play={live&&online&&c.turn()===(flip?'b':'w')?m=>act('move',m):undefined}/>
 {g&&<Clock g={g} offset={offset} side={flip?1:0}/>}</article>
 <aside><p role="status">{online?'● Connected':'Reconnecting…'} {note}</p>
 {g&&<><h1>{live?(c.turn()===(flip?'b':'w')?'Your move':'Opponent’s move'):g.outcome+' · '+g.reason}</h1>
 <p>{g.rated?'Rated':'Casual'} · You play {flip?'Black':'White'}</p>
 <div className="history">{c.history().map((s,i)=><span key={i}>{i%2?'':(1+i/2)+'. '}{s} </span>)}</div></>}
 {live&&g?<fieldset disabled={!online}>
 <button onClick={()=>act('draw')} disabled={g.offer===user}>{g.offer?g.offer===user?'Offer sent':'Accept draw':'Offer draw'}</button>
 {g.offer&&g.offer!==user&&<button onClick={()=>act('decline')}>Decline</button>}
 <button onClick={()=>{if(confirm('Resign this game?'))act('resign')}}>Resign</button>
 </fieldset>:<>
 <h2>Play online</h2><fieldset disabled={!online||queued}>
 {pools.map(s=><button key={s} aria-pressed={s===seconds} onClick={()=>set(s)}>{s===86400?'1 day':s/60+' min'}</button>)}
 <label><input type="checkbox" checked={rated} onChange={e=>toggle(e.target.checked)}/> Rated</label>
 </fieldset>
 <button className="primary" disabled={!online} onClick={()=>send(queued?{type:'cancel'}:{type:'queue',seconds,rated})}>
 {queued?'Searching · Cancel':'Find opponent'}</button>
 {!queued&&online&&g?.outcome&&<Review key={g.id} game={g} user={user}/>}
 {!queued&&<Training user={user}/>}</>}
 </aside></main></>
}
function App(){
 const [session,set]=useState<Session|null>(null),[message,say]=useState('')
 useEffect(()=>{const {data}=db.auth.onAuthStateChange((_,s)=>set(s));return ()=>data.subscription.unsubscribe()},[])
 if(session)return <Arena key={session.user.id} session={session}/>
 return <form onSubmit={async e=>{
   e.preventDefault()
   const email=String(new FormData(e.currentTarget).get('email'))
   const {error}=await db.auth.signInWithOtp({email,options:{shouldCreateUser:false}})
   say(error?.message||'Check your email for the sign-in link.')
 }}><h1>♞ Grandmaster Academy</h1><p>Sign in with your existing Academy account.</p>
 <input name="email" required type="email" aria-label="Email" placeholder="Email address"/>
 <button className="primary">Email a sign-in link</button><p>{message}</p></form>
}
createRoot(document.getElementById('root')!).render(<App/>)
if(import.meta.env.PROD&&'serviceWorker' in navigator)void navigator.serviceWorker.register('/sw.js')
