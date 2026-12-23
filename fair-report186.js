// A review submission is idempotent per game and session. Repainting
// the post-game UI must not start another write or lose pending state.
export function createFairReports(){
  let generation=0;
  const entries=new Map();
  function state(id){return entries.get(id)?.state||"idle"}
  function start(id){
    if(state(id)==="pending"||state(id)==="sent")return null;
    const ticket={id,generation};
    entries.set(id,{ticket,state:"pending"});
    return ticket;
  }
  function finish(ticket,ok){
    if(!ticket||ticket.generation!==generation||entries.get(ticket.id)?.ticket!==ticket)return false;
    entries.set(ticket.id,{ticket,state:ok?"sent":"failed"});
    return true;
  }
  function reset(){generation++;entries.clear()}
  return {state,start,finish,reset};
}
