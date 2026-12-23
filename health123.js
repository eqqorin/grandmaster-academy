import {project} from "./config.js?v=warm1";

const areas={home:"Home",play:"Play",puzzles:"Puzzles",learn:"Learn",community:"Community",other:"Other"};
const metrics={startup:"Startup",rpc:"API calls",slow:"Calls over 1 s",error:"Script errors",
  rejection:"Unhandled promises",failure:"HTTP errors",discard:"Discarded tabs",stall:"Main thread stalls"};
function section(name){
  if(name==="home")return "home";
  if(["arena","practice","online","watch","gameReview","play"].includes(name))return "play";
  if(["lab","rush","puzzles","daily","youtube","tactics","challenge"].includes(name))return "puzzles";
  if(["study","learn","coach","lessons","openings","endgames"].includes(name))return "learn";
  if(["chat","friends","circle","messages","players"].includes(name))return "community";
  return "other";
}

// Collect only bounded counters and timing sums. No error payloads, request
// parameters, moves or device identifiers ever enter the outgoing batch.
export function startHealth123(allowed,send){
  const rows=new Map(), observers=[];
  let active=false, area="home",timer,started=0;
  function schedule(delay){
    if(!timer)timer=setTimeout(flush,delay);
  }
  function record(metric,duration=0){
    if(!active||document.hidden)return;
    const key=(window.inMatch?"play":area);
    const id=key+"."+metric;
    let row=rows.get(id);
    if(!row)rows.set(id,row={area:key,metric,count:0,ms:0,peak:0});
    if(row.count>=999)return;
    const ms=Math.min(60000,Math.max(0,Math.round(duration)||0));
    row.count++;
    row.ms+=ms;
    row.peak=Math.max(row.peak,ms);
    schedule(45000);
  }
  function flush(){
    timer=null;
    if(!active||!allowed()){reset();return;}
    if(!rows.size)return;
    if(document.hidden||window.inMatch||!navigator.onLine){schedule(45000);return;}
    const batch=Array.from(rows.values());
    rows.clear();
    // Best effort. No persisted outbox and no repeat traffic during outages.
    send("batch",{rows:batch}).catch(()=>{});
  }
  function observe(type,cb,buffered){
    try{
      if(!PerformanceObserver.supportedEntryTypes?.includes(type))return;
      const observer=new PerformanceObserver(list=>{
        if(!active||document.hidden)return;
        for(const item of list.getEntries())if(item.startTime>=started)cb(item);
      });
      observer.observe({type,buffered});
      observers.push(observer);
    }catch{/* Timing APIs vary by browser. */}
  }
  function reset(){
    clearTimeout(timer);timer=null;rows.clear();active=false;
    for(const observer of observers.splice(0))observer.disconnect();
  }
  function start(boot=false){
    if(active||!allowed())return;
    active=true;
    started=boot?0:performance.now();
    if(boot){
      record("startup",performance.now());
      if(document.wasDiscarded)record("discard");
    }
    observe("resource",entry=>{
      if(!entry.name.startsWith(project+"/rest/v1/rpc/")&&!entry.name.startsWith(project+"/functions/v1/"))return;
      if(entry.name.startsWith(project+"/rest/v1/rpc/academy_health123"))return;
      record("rpc",entry.duration);
      if(entry.duration>1000)record("slow",entry.duration);
      if(entry.responseStatus>=400)record("failure");
    },boot);
    observe("longtask",entry=>{if(entry.duration>=200)record("stall",entry.duration);},boot);
  }
  const sync=()=>{if(!allowed())reset();else start();};
  window.addEventListener("academyReady",()=>start(true),{once:true});
  window.addEventListener("identityChanged",reset);
  window.addEventListener("visit",event=>{area=section(event.detail);});
  window.addEventListener("growth115",()=>{area="community";});
  window.addEventListener("error",()=>record("error"));
  window.addEventListener("unhandledrejection",()=>record("rejection"));
  window.addEventListener("storage",sync);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden)sync();});
  return sync;
}

export {areas,metrics};
