import {rpc} from "./gallery.js?v=123";
import {access,signedIn} from "./account.js?v=220";
import {project,publishable} from "./config.js?v=warm1";

const el=id=>(globalThis.academyViews ?? document).getElementById(id);
const box=el("adult131"), state=el("idState131"), enroll=el("idEnroll131"),
      consent=el("idConsent131"), start=el("idStart131"), check=el("idCheck131");
const locked="Voice chat is locked. ID checks are currently unavailable.";
const messages={
  quota:"This month’s verification slots are full. Please try again next month.",
  rate_limited:"Please wait before trying another check.",
  unauthorized:"Sign in again to check your verification."
};
let epoch=0, busy=false;
async function hosted(action){
  const token=await access();
  if(!token)throw Error("unauthorized");
  const response=await fetch(project+"/functions/v1/verify-adult",{
    method:"POST",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",
    headers:{apikey:publishable,Authorization:"Bearer "+token,"Content-Type":"application/json"},
    signal:AbortSignal.timeout?.(20000),body:JSON.stringify({action})
  });
  const data=await response.json();
  if(!response.ok)throw Error(data?.error||"unavailable");
  return data;
}
function hideControls(){
  enroll.hidden=check.hidden=true;
  consent.checked=false;
}
async function update(action){
  if(!signedIn() || busy || !box.open)return;
  if(action==="start" && (enroll.hidden || !consent.checked)){
    state.textContent="Confirm your age and consent before continuing.";
    consent.focus();
    return;
  }
  const ticket=++epoch;
  const active=()=>ticket===epoch && signedIn() && box.open;
  busy=true;
  hideControls();
  state.textContent="Checking verification status…";
  try{
    if(action==="start"){
      const data=await hosted("start");
      if(!active())return;
      if(typeof data?.url==="string" && /^https:\/\/verify\.didit\.me\/(?:[a-zA-Z-]+\/)?session\/[\w-]+\/?$/.test(data.url)){
        location.assign(data.url);
        return;
      }
      if(data?.verified!==true)throw Error("unavailable");
    }
    if(action==="check")await hosted("check");
    if(!active())return;
    const result=await rpc("academy_id_status131",{});
    if(!active())return;
    if(result?.verified===true && result.status==="verified" && Date.parse(result.expires)>Date.now()){
      state.textContent="ID verified · 18+ until "+new Date(result.expires).toLocaleDateString()+". Voice also requires a verified opponent and mutual consent.";
      refreshBadges();
      return;
    }
    const config=await hosted("status");
    if(!active())return;
    if(config?.configured!==true){state.textContent=locked;return;}
    if(result?.status==="pending"){
      state.textContent="Your ID check is pending. Voice stays locked until it is approved. An unfinished check expires in 24 hours.";
      check.hidden=false;
    }else{
      state.textContent=({failed:"We couldn’t verify your age or identity.",revoked:"Your verification was revoked.",expired:"Your check has expired."})[result?.status]||"No current adult verification.";
      enroll.hidden=result?.status==="revoked";
    }
  }catch(error){
    if(!active())return;
    state.textContent=Object.hasOwn(messages,error.message)?messages[error.message]:locked;
    check.hidden=false;
  }finally{if(ticket===epoch)busy=false;}
}
function close(){
  ++epoch;
  busy=false;
  hideControls();
  state.textContent=locked;
}
start.onclick=()=>update("start");
check.onclick=()=>update("check");
box.ontoggle=()=>{
  if(!box.open){close();return;}
  const returned=window.academyCheckReturn131===true;
  window.academyCheckReturn131=false;
  update(returned?"check":"status");
};

// Badges are decorative proof of a current server result. The voice
// endpoint independently checks both grants for every call operation.
const selector=["#user78","#nickname82","#identity","#opName","#playerTitle113",
  "#leaders li button","[data-handle131]",".meta112 strong:not(.own96)",
  ".mailWho112 b","#mailTitle112 button"].join(",");
const cache=new Map();
let generation=0,timer,refreshing=false;
function label(node){
  return node.dataset.handle131??node.dataset.opponent88??node.dataset.homePlayer??node.textContent.trim();
}
function paint(node,handle){
  const current=node.querySelector(":scope > .badge131");
  const entry=cache.get(handle);
  if(!entry?.ok || entry.until<=Date.now()){current?.remove();return;}
  if(current)return;
  const mark=document.createElement("span");
  mark.className="badge131";
  mark.setAttribute("role","img");
  mark.title="ID-verified adult · 18+";
  mark.setAttribute("aria-label",mark.title);
  node.append(mark);
}
function schedule(){
  if(!timer && !document.hidden)timer=setTimeout(scan,120);
}
function refreshBadges(){
  generation++;
  cache.clear();
  (globalThis.academyViews ?? document).querySelectorAll(".badge131").forEach(node=>node.remove());
  schedule();
}
async function scan(){
  timer=null;
  if(refreshing||!signedIn()||document.hidden)return;
  const now=Date.now(), seq=generation;
  for(const [key,value] of cache)if(value.until<=now)cache.delete(key);
  const missing=new Set();
  for(const node of (globalThis.academyViews ?? document).querySelectorAll(selector)){
    const handle=label(node);
    paint(node,handle);
    if(!cache.has(handle) && /^[a-zA-Z][a-zA-Z0-9_]{2,19}$/.test(handle) && node.getClientRects().length)
      missing.add(handle);
  }
  if(!missing.size)return;
  refreshing=true;
  const handles=[...missing].slice(0,100);
  try{
    const data=await rpc("academy_id_badges131",{handles}).catch(()=>null);
    if(seq!==generation||!signedIn())return;
    for(const handle of handles){
      const ok=!!data && Object.hasOwn(data,handle) && data[handle]===true;
      cache.set(handle,{ok,until:now+(ok?60000:180000)});
    }
  }finally{refreshing=false;schedule();}
}
function monitor(){
  const observer=new MutationObserver(schedule);
  for(const id of ["user78","nickname82","identity","opName","leaders","playerContent","feed96"]){
    const target=el(id);
    if(target)observer.observe(target,{childList:true,subtree:true});
  }
  new MutationObserver(records=>{
    for(const record of records)for(const node of record.addedNodes)
      if(node.id==="player113" || node.id==="messages112"){
        observer.observe(node,{childList:true,subtree:true});
        schedule();
      }
  }).observe(document.body,{childList:true});
  document.addEventListener("visibilitychange",schedule);
  document.addEventListener("toggle",schedule,true);
  window.addEventListener("visit",schedule);
  window.addEventListener("identityChanged",()=>{close();refreshBadges();});
  window.addEventListener("pagehide",()=>{close();generation++;});
  setInterval(()=>{if([...cache.values()].some(x=>x.ok))schedule();},30000);
  schedule();
  if(window.academyCheckReturn131){
    box.open=true;
    requestAnimationFrame(()=>box.scrollIntoView({block:"center"}));
  }
}
window.addEventListener("academyReady",monitor,{once:true});
