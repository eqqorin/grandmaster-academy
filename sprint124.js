// Only server-confirmed results contribute to these figures. Practice never
// updates the ranked cards, even while a results dialog is open.
const time=ms=>(ms/1000).toFixed(3)+"s";
export function score124(data){
  const solved=data.cards.filter(c=>c.state==="solved");
  const missed=data.cards.filter(c=>["missed","expired"].includes(c.state));
  const total=solved.reduce((sum,c)=>sum+c.ms,0);
  const best=Math.min(data.bestMs||Infinity,...solved.map(c=>c.ms));
  const first=solved.find(c=>c.ms===best&&best<(data.priorMs||Infinity));
  const mine=data.leaders?.find(row=>row.mine);
  // Same rank, same percentile. Ignore the truncated list size. The top
  // solver is at the 100th percentile, the last sole solver is at zero.
  const rank=mine?.place,n=data.ranked;
  const percentile=Number.isInteger(n)&&n>=10&&Number.isInteger(rank)&&rank>=1&&rank<=n
    ?Math.round(100*(n-rank)/(n-1)):null;
  return {solved:solved.length,missed:missed.length,total,percentile,
    best:Number.isFinite(best)?best:null,recordSlot:first?.slot};
}
function ordinal(n){
  return n+((n%100<11||n%100>13)&&["th","st","nd","rd"][n%10]||"th");
}
export function clock124(left){
  if(left<=0)return "New day · Refresh";
  const minutes=Math.ceil(left/60000);
  return minutes<60?"Resets in "+minutes+"m":"Resets in "+Math.floor(minutes/60)+"h "+String(minutes%60).padStart(2,"0")+"m";
}
function field(root,label,cls=""){
  const n=document.createElement("span");
  n.className=cls;
  n.textContent=label;
  root.append(n);
  return n;
}
export function summary124(root,data,home=false){
  const stats=score124(data),info=document.createElement("div");
  info.className="sprintSummary124";
  if(!data.owner&&stats.best){
    const best=field(info,(stats.recordSlot?"New best ":"Best ")+time(stats.best),"sprintBest124");
    best.title="Your fastest ranked puzzle across Daily Sprints through this date";
  }
  if(!data.owner&&stats.percentile!==null){
    const n=field(info,ordinal(stats.percentile)+(home?" percentile":" global percentile"),"sprintRank124");
    n.title="Ranked among "+data.ranked+" players with at least one solve. Tied scores share a rank.";
  }
  if(!data.previous&&Number.isFinite(data.resetAt)){
    const clock=field(info,clock124(data.resetAt-Date.now()),"sprintClock124");
    clock.dataset.resetAt=String(data.resetAt);
    clock.title="Midnight Pacific. New puzzles appear when published.";
  }
  if(info.childElementCount)root.append(info);
  if(!home&&!data.owner&&stats.solved&&stats.percentile===null){
    const note=document.createElement("small");
    note.textContent="Global percentiles appear at 10 ranked players.";
    root.append(note);
  }
}
export function updateClocks124(){
  if(document.hidden)return;
  for(const clock of (globalThis.academyViews ?? document).querySelectorAll(".sprintClock124")){
    const next=clock124(Number(clock.dataset.resetAt)-Date.now());
    if(clock.textContent!==next)clock.textContent=next;
  }
}
export function ring124(root){
  const ns="http://www.w3.org/2000/svg";
  const wrap=document.createElement("div");
  wrap.className="sprintTimer124";
  const ring=document.createElementNS(ns,"svg");
  ring.setAttribute("viewBox","0 0 40 40");
  ring.setAttribute("aria-hidden","true");
  const circle=document.createElementNS(ns,"circle");
  circle.setAttribute("cx","20");circle.setAttribute("cy","20");
  circle.setAttribute("r","17");
  const active=circle.cloneNode();
  ring.append(circle,active);
  const timer=document.createElement("time");
  timer.className="yt-time";
  timer.setAttribute("role","timer");
  wrap.append(ring,timer);root.append(wrap);
  const circumference=2*Math.PI*17;
  active.style.strokeDasharray=String(circumference);
  return left=>{
    const remaining=Math.min(30000,Math.max(0,left));
    const value=(Math.ceil(remaining/100)/10).toFixed(1)+"s";
    if(timer.textContent!==value)timer.textContent=value;
    active.style.strokeDashoffset=String(circumference*(1-remaining/30000));
    wrap.classList.toggle("yt-warn",remaining<=5000);
  };
}
