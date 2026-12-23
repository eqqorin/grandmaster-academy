// Local-only match diagnostics. A successful, authenticated snapshot is the
// only event that releases a recovery lock. Transport liveness is not proof
// of an accepted move. No samples, identifiers or statistics leave this tab.
export function createMatchConnection(now=()=>performance.now()){
  let id=null,version=-1,locked=false,lastRead=null,lastMove=null,lastFresh=null;
  function reset(next=null){id=next;version=-1;locked=false;lastRead=lastMove=lastFresh=null}
  function requireSnapshot(match){
    if(!match)return;
    if(id!==match)reset(match);
    locked=true;
  }
  function accept(snapshot,measurement={}){
    if(!snapshot||typeof snapshot.id!=='string'||!Number.isSafeInteger(snapshot.version))return false;
    if(id!==snapshot.id)reset(snapshot.id);
    if(snapshot.version<version)return false;
    version=snapshot.version;locked=false;lastFresh=now();
    const {kind,started,move,ply,pushed}=measurement;
    const elapsed=lastFresh-started;
    if(Number.isFinite(elapsed)&&elapsed>=0&&elapsed<=180000){
      if(kind==='read'&&!pushed)lastRead={ms:Math.round(elapsed),at:lastFresh};
      if(kind==='move'&&Number.isInteger(ply)&&snapshot.moves?.[ply]===move)
        lastMove={ms:Math.round(elapsed),at:lastFresh};
    }
    return true;
  }
  function blocked(match,reachable=true){return !reachable||(id===match&&locked)}
  function describe(match,{reachable=true,stream=false,preview=false,waiting=false,result=false}={}){
    if(!match)return {state:'idle',text:'',details:''};
    if(result)return {state:'finished',text:'Game complete',details:''};
    if(!reachable)return {state:'offline',text:'Offline · Clock continues',details:'Reconnect to sync your position.'};
    if(id===match&&locked)return {state:'recovering',text:'Checking server position…',details:'Moves are paused until the position is confirmed. The clock continues.'};
    if(waiting)return {state:'waiting',text:'Waiting for opponent',details:''};
    if(preview)return {state:'confirming',text:'Confirming move…',details:'Waiting for server confirmation.'};
    const state=stream?'live':'polling',text=stream?'Live updates':'Connected · Snapshot updates';
    const samples=[];
    if(id===match){
      const t=now();
      if(lastRead&&t-lastRead.at<=60000)samples.push('Last sync '+lastRead.ms+' ms');
      if(lastMove&&t-lastMove.at<=60000)samples.push('Last move '+lastMove.ms+' ms');
    }
    return {state,text,details:samples.length?samples.join(' · '):'Server-authoritative clock'};
  }
  return {reset,requireSnapshot,accept,blocked,describe};
}
