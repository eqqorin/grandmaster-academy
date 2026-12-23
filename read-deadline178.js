// One match read deadline per client. Later maintenance must not postpone
// an already scheduled reconciliation, and cleared callbacks are inert.
export function createReadDeadline(now=()=>performance.now(),set=(fn,ms)=>setTimeout(fn,ms),clear=id=>clearTimeout(id)){
  let pending=null;
  function cancel(){
    if(pending){const previous=pending;pending=null;clear(previous.timer);}
  }
  function schedule(delay,run,{key,urgent=false}={}){
    const deadline=now()+Math.max(0,delay);
    if(pending&&pending.key===key && ((pending.urgent&&!urgent)||(pending.deadline<=deadline&&(pending.urgent||!urgent))))return false;
    // An urgent request can replace a periodic callback without delaying it.
    const due=pending&&pending.key===key ? Math.min(pending.deadline,deadline) : deadline;
    cancel();
    const task={key,urgent,deadline:due,timer:null};
    pending=task;
    task.timer=set(()=>{
      if(pending!==task)return;
      pending=null;
      run();
    },Math.max(0,due-now()));
    return true;
  }
  return {schedule,cancel};
}
