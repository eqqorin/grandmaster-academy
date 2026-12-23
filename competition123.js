import { formatClock, pool } from "./clocks.js?v=94";
import { showLeaders } from "./lobby.js?v=123";
import { request } from "./online.js?v=125";

const el=id=>(globalThis.academyViews ?? document).getElementById(id);
const lobby=el("lobby"), leaders=el("leaders"), period=el("period");
const visible=()=>!document.hidden && !el("online").classList.contains("hidden") &&
  !lobby.hidden && !window.inMatch;
const active=()=>visible() && navigator.onLine;
function node(tag,text="",cls=""){
  const n=document.createElement(tag);
  n.className=cls;
  n.textContent=text;
  return n;
}

// Rank only public searches the viewer already receives through Player alerts.
// The server still decides the pairing, eligibility and rating impact.
const day=86400;
const duration=c=>c.seconds+40*c.inc;
const key=c=>[c.seconds,c.inc,c.rated].join("/");
function bestSearch(rows,choice){
  const options=new Map(), now=Date.now(), me=el("identity").dataset.homePlayer;
  for(const q of rows){
    if(!q || !(q.until>now) || (q.handle && q.handle===me) ||
      !Number.isSafeInteger(q.n) || q.n<=0 || typeof q.rated!=="boolean" ||
      !Number.isInteger(q.seconds) || !Number.isInteger(q.inc))continue;
    const daily=q.seconds>=day;
    if(daily!==(choice.seconds>=day))continue;
    if(daily ? q.inc!==0 || ![1,2,3,5,7,10,14].includes(q.seconds/day)
      : q.seconds<30 || q.seconds>10800 || q.seconds%30 || q.inc<0 || q.inc>60)continue;
    const action=el(q.rated?"rated":"casual");
    if(action.disabled || action.hidden)continue;
    const prior=options.get(key(q));
    if(prior){prior.n+=q.n;continue}
    const exact=q.seconds===choice.seconds && q.inc===choice.inc;
    const samePool=pool(q.seconds,q.inc)===pool(choice.seconds,choice.inc);
    options.set(key(q),{...q,exact,priority:exact?0:samePool?1:2,
      distance:Math.abs(Math.log(duration(q)/duration(choice)))});
  }
  return [...options.values()].sort((a,b)=>a.priority-b.priority ||
    a.distance-b.distance || Math.abs(a.inc-choice.inc)-Math.abs(b.inc-choice.inc) ||
    b.n-a.n || Number(a.rated)-Number(b.rated))[0];
}

const smart=node("div"), copy=node("div"), label=node("strong","Smart match"), detail=node("small");
smart.id="smart123";
smart.hidden=true;
copy.append(label,detail);
smart.append(copy);
lobby.querySelector(".matchChoices").before(smart);
let shown="";
function suggest(){
  const rows=window.visibleSearches85?.();
  if(!active() || !window.lobby85 || !Array.isArray(rows) ||
    !el("netState").classList.contains("ready79") || el("casual").disabled){
    smart.hidden=true;
    smart.querySelector("button")?.remove();
    detail.textContent="";
    shown="";
    return;
  }
  const choice=window.lobby85.selection();
  const best=bestSearch(rows,choice);
  const signature=JSON.stringify([choice,best&&key(best),best?.n,best?.handle]);
  if(signature===shown)return;
  shown=signature;
  smart.hidden=false;
  smart.classList.toggle("open123",!!best);
  smart.querySelector("button")?.remove();
  if(!best){
    label.textContent="Smart match";
    detail.textContent="No matching searches. Start one below for "+formatClock(choice.seconds,choice.inc)+".";
    return;
  }
  const mode=best.rated?"rated":"casual", clock=formatClock(best.seconds,best.inc);
  const short=best.inc?best.seconds/60+" + "+best.inc:clock;
  label.textContent="Smart match · "+short;
  detail.textContent=best.n===1 && best.handle?best.handle+" in queue":best.n+" waiting";
  const join=node("button","Find "+mode);
  join.type="button";
  join.setAttribute("aria-label","Find "+mode+" match · "+clock);
  join.title="Search this queue. The opponent may change.";
  join.onclick=()=>{
    // Revalidate the displayed choice on activation. Never silently substitute
    // a different clock or a rated search when a queue expires under a tap.
    suggest();
    if(smart.hidden || !join.isConnected || shown!==signature)return;
    window.lobby85.choose(best.seconds,best.inc,false);
    el(mode).click();
  };
  smart.append(join);
}
window.addEventListener("queueSnapshot",suggest);
const choiceObserver=new MutationObserver(suggest);
choiceObserver.observe(el("pace"),{childList:true});
choiceObserver.observe(el("netState"),{attributes:true,attributeFilter:["class"]});
for(const id of ["rated","casual"])choiceObserver.observe(el(id),{attributes:true,attributeFilter:["disabled","hidden"]});

// Reuse the existing rating table, periods, flag renderer and career links.
// Read separately from online.run(), so updating ranks cannot block a queue
// action, reset the user's clock, or rebuild the rest of the lobby.
const heading=leaders.parentElement.querySelector("h3");
heading.textContent="Global leaderboard";
heading.id="global123";
leaders.setAttribute("aria-labelledby",heading.id);
const bar=node("div","","rankBar123"), stamp=node("small"), refresh=node("button","Refresh");
refresh.type="button";
refresh.setAttribute("aria-label","Refresh leaderboard");
bar.append(stamp,refresh);
leaders.before(bar);
let timer,pending,displayed=period.value,updated=0,lastRows="",failed=false;
const pace=()=>window.academyEco?90000:30000;
function timestamp(){
  const time=new Date(updated).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
  stamp.textContent=failed?"Refresh failed · Showing previous rankings":
    "Updated "+time+" · Auto-refresh "+pace()/1000+"s";
}
function record(){
  displayed=period.value;
  updated=Date.now();
  failed=false;
  timestamp();
}
function schedule(){
  clearTimeout(timer);
  if(active() && updated && !pending)timer=setTimeout(load,failed?pace():Math.max(0,pace()-(Date.now()-updated)));
}
function cancel(){
  pending?.abort();
  pending=null;
  leaders.removeAttribute("aria-busy");
  refresh.disabled=period.disabled=!active() || !updated;
  period.value=displayed;
  clearTimeout(timer);
}
async function load(){
  if(!active() || !updated)return;
  const selected=period.value;
  clearTimeout(timer);
  pending?.abort();
  const task=pending=new AbortController();
  refresh.disabled=true;
  leaders.setAttribute("aria-busy","true");
  stamp.textContent="Updating rankings…";
  try{
    const data=await request("leaders",{period:selected},task);
    if(task!==pending || !active() || selected!==period.value)return;
    if(!Array.isArray(data?.leaders) || data.leaders.some(r=>!r || typeof r.handle!=="string"))throw Error();
    const signature=JSON.stringify([selected,data.name,data.leaders]);
    if(lastRows!==signature){
      const focused=leaders.contains(document.activeElement)?document.activeElement.firstChild?.textContent:null;
      showLeaders({...data,period:selected},window.openRatedCareer);
      // Ignore our own redraw. An ordinary lobby load is observed separately.
      tableObserver.takeRecords();
      lastRows=signature;
      if(focused)[...leaders.querySelectorAll("button")].find(b=>b.firstChild?.textContent===focused)?.focus({preventScroll:true});
    }
    record();
  }catch{
    if(task!==pending)return;
    period.value=displayed;
    failed=true;
    timestamp();
  }finally{
    if(task===pending){
      pending=null;
      leaders.removeAttribute("aria-busy");
      refresh.disabled=!active();
      schedule();
    }
  }
}
function received(){
  // showLobby() sets the period before populating this list.
  displayed=period.value;
  cancel();
  lastRows="";
  if(!leaders.children.length){updated=0;return}
  record();
  period.disabled=refresh.disabled=!active();
  schedule();
}
const tableObserver=new MutationObserver(received);
tableObserver.observe(leaders,{childList:true});
function sync(){
  suggest();
  if(!active()){
    cancel();
    if(updated)stamp.textContent=navigator.onLine?"Auto-refresh paused":"Offline · Showing previous rankings";
    return;
  }
  if(!updated || pending)return;
  refresh.disabled=period.disabled=false;
  timestamp();
  schedule();
}
period.onchange=load;
refresh.onclick=load;
window.addEventListener("identityChanged",()=>{
  updated=0;
  cancel();
  stamp.textContent="";
  smart.hidden=true;
  shown="";
});
for(const name of ["visit","online","offline","liveStart"])window.addEventListener(name,sync);
document.addEventListener("visibilitychange",sync);
new MutationObserver(sync).observe(lobby,{attributes:true,attributeFilter:["hidden"]});
received();
suggest();
