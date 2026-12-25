export const pools = [60,180,300,600,86400] as const
export type Position = {
  id:string, white:string, black:string, seconds:number, rated:boolean,
  moves:string[], times:number[], remaining:number[], since:number, version:number,
  outcome:string, reason:string, offer:string, pgn:string
}
export type Request =
 | {type:'auth',token:string}
 | {type:'queue',seconds:number,rated:boolean}
 | {type:'cancel'} | {type:'sync'}
 | {type:'move'|'resign'|'draw'|'decline',id:string,version:number,move?:string}
export type Packet = {
  type:'state'|'error'|'lobby', now:number, user:string, game?:Position,
  message?:string, queued?:boolean, rating?:number
}
export function clocks(g:Position, now:number){
  const c=g.remaining.slice(), i=g.moves.length%2
  if(!g.outcome)c[i]=Math.max(0,c[i]-Math.max(0,now-g.since))
  return c
}
