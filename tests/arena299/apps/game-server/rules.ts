import {Chess} from 'chess.js'
import {clocks,type Position} from '../../packages/shared.ts'
export type Ticket={player:string,r:number,seconds:number,rated:boolean,entered:number}
export function pair(queue:Ticket[]){
  for(const a of queue){
    const b=queue.filter(x=>x.player!==a.player && x.seconds===a.seconds &&
      x.rated===a.rated && (!a.rated||Math.abs(x.r-a.r)<=150))
      .sort((x,y)=>Math.abs(x.r-a.r)-Math.abs(y.r-a.r)||x.entered-y.entered)[0]
    if(b)return [a,b]
  }
}
export function start(white:string,black:string,seconds:number,rated:boolean,now:number):Position{
  return {id:crypto.randomUUID(),white,black,seconds,rated,moves:[],times:[],
    remaining:[seconds*1000,seconds*1000],since:now,version:0,outcome:'',reason:'',offer:'',pgn:''}
}
export function step(old:Position, user:string, action:string, now:number, move=''){
  if(old.outcome||![old.white,old.black].includes(user))throw Error('Inactive seat')
  const g=structuredClone(old), side=g.moves.length%2
  const player=side?g.black:g.white
  const c=new Chess()
  for(const u of g.moves)c.move(u)
  const win=(loser:string)=>loser===g.white?'0-1':'1-0'
  const end=(reason:string,outcome='1/2-1/2')=>{
    g.reason=reason
    g.outcome=outcome
    c.header('White',g.white,'Black',g.black,'Result',outcome,'Termination',reason)
    g.pgn=c.pgn()
  }
  g.remaining=clocks(g,now)
  if(!g.remaining[side]){
    const other=c.board().flat().filter(p=>p&&p.color!==c.turn()&&p.type!=='k')
    end('time',other.length?win(player):'1/2-1/2')
  }else if(action==='tick')return old
  else if(action==='resign')end('resignation',win(user))
  else if(action==='draw'){
    if(g.offer===user)throw Error('Already offered')
    if(g.offer)end('agreement')
    else g.offer=user
  }else if(action==='decline'&&g.offer&&g.offer!==user)g.offer=''
  else if(action==='move'&&player===user&&/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(move)){
    const m=c.move(move)
    if(m.lan!==move)throw Error('Invalid move')
    g.moves.push(move)
    g.times.push(old.remaining[side]-g.remaining[side])
    if(g.offer!==user)g.offer=''
    if(c.isCheckmate())end('checkmate',win(player===g.white?g.black:g.white))
    else if(c.isStalemate())end('stalemate')
    else if(c.isThreefoldRepetition())end('repetition')
    else if(c.isInsufficientMaterial())end('material')
    else if(c.isDraw())end('fifty moves')
  }else throw Error('Invalid action')
  g.since=Math.max(g.since,now)
  g.version++
  return g
}
