import React,{useState,useRef} from 'react'
import {Chess,type Square} from 'chess.js'
const symbols='♙♘♗♖♕♔♟♞♝♜♛♚'
export function Board({chess,flip=false,play,last=''}:{
 chess:Chess,flip?:boolean,play?:(move:string)=>void,last?:string
}){
 const [from,select]=useState<Square>()
 const [ghost,drag]=useState<{x:number,y:number,p:string}>()
 const pointer=useRef<{x:number,y:number,s:Square,p:string,id:number}|null>(null)
 const options=from?chess.moves({square:from,verbose:true}):[]
 function choose(s:Square){
   if(!play)return
   const legal=options.filter(m=>m.to===s)
   if(legal.length){
     const promotion=legal.length>1?promptPiece():undefined
     const piece=legal.find(m=>m.promotion===promotion)
     if(piece){play(piece.lan);navigator.vibrate?.(12)}
     select(undefined)
   }else select(chess.get(s)?.color===chess.turn()?s:undefined)
 }
 function promptPiece(){return window.prompt('Promote to q, r, b or n','q')?.toLowerCase()}
 function clear(){pointer.current=null;drag(undefined)}
 const cells=chess.board().flat()
 if(flip)cells.reverse()
 return <div className="board" aria-label="Chessboard">
 {cells.map((p,i)=>{
   const idx=flip?63-i:i
   const s=('abcdefgh'[idx%8]+(8-Math.floor(idx/8))) as Square
   const icon=p?symbols['pnbrqk'.indexOf(p.type)+(p.color==='b'?6:0)]:''
   const classes=[(i+Math.floor(i/8))%2?'dark':'light',from===s?'selected':'',
     options.some(m=>m.to===s)?'target':'',last.slice(0,2)===s||last.slice(2,4)===s?'last':''].join(' ')
   return <button key={s} data-square={s} className={classes} aria-label={s+' '+(p?p.color+p.type:'empty')}
    onClick={e=>{if(e.detail===0)choose(s)}}
    onPointerDown={e=>{
     if(!play||!e.isPrimary||e.button!==0)return
     e.currentTarget.setPointerCapture(e.pointerId)
     pointer.current={s,x:e.clientX,y:e.clientY,p:icon,id:e.pointerId}
     if(p?.color===chess.turn())select(s)
    }}
    onPointerMove={e=>{
      const d=pointer.current
      if(d&&d.id===e.pointerId&&d.s===from&&Math.hypot(e.clientX-d.x,e.clientY-d.y)>5)
        drag({x:e.clientX,y:e.clientY,p:d.p})
    }}
    onPointerCancel={clear}
    onPointerUp={e=>{
      if(pointer.current?.id!==e.pointerId)return
      const dst=document.elementFromPoint(e.clientX,e.clientY)?.closest('button') as HTMLButtonElement|null
      if(dst?.parentElement===e.currentTarget.parentElement&&dst?.dataset.square)choose(dst.dataset.square as Square)
      else select(undefined)
      clear()
    }}>
    <span style={{opacity:ghost&&from===s?.25:1}}>{icon}</span>
    {i%8===0&&<small>{s[1]}</small>}{i>=56&&<b>{s[0]}</b>}
   </button>
 })}
 {ghost&&<span className="ghost" style={{left:ghost.x,top:ghost.y}}>{ghost.p}</span>}
 </div>
}
