import {catalog,titles} from "./decisions264.mjs";

const families=new Map(catalog.map(c=>[c.family,c.skill]));
const dayMs=86400000;
function localDay(ms){
 const d=new Date(ms);
 return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/dayMs;
}
const monday=d=>d-(d+3)%7;
const rows=value=>Array.isArray(value)?value:[];
const timestamp=value=>typeof value==="string"?Date.parse(value):Number.isSafeInteger(value)?value:NaN;
const targets=[2,3,5];
export function goalSettings264(raw){
 return {target:targets.includes(raw?.target)?raw.target:3,paused:raw?.paused===true};
}

// A local summary of retained activity. No XP, attendance or badge write is
// sent to the server. The same first review cannot add another day on replay.
export function habits264(history,summary,now=Date.now()){
 const today=localDay(now),start=monday(today),active=new Set();
 function record(ms){
  const day=localDay(ms);
  if(ms>0&&ms<=now&&day>=start-77&&day<=today)active.add(day);
 }
 const first=new Map();
 for(const g of [...rows(history?.games),...rows(history?.weeks257)]){
  const at=timestamp(g?.first??g?.at);
  if(g?.id&&at>0&&at<=now)first.set(g.id,Math.min(at,first.get(g.id)??Infinity));
 }
 for(const at of first.values())record(at);
 for(const t of rows(history?.trials))if(t?.id&&typeof t.ok==="boolean")record(timestamp(t.at));
 const used=new Set(),defense=new Set(),weeksBySkill=new Map();
 for(const q of [...rows(summary?.checks)].sort((a,b)=>timestamp(a?.resolved)-timestamp(b?.resolved))){
  const at=timestamp(q?.resolved),began=timestamp(q?.started);
  if(!families.has(q?.family)||families.get(q.family)!==q.skill||used.has(q.family)||
   !["clean","assisted","miss"].includes(q.outcome)||!(began>0&&began<=at&&at<=now)||
   (q.opens!=null&&!(began>=timestamp(q.opens)))||(q.closes!=null&&!(at<=timestamp(q.closes))))continue;
  used.add(q.family);
  record(at);
  if(q.outcome!=="clean"||q.hinted||q.correct===false)continue;
  const day=localDay(at),weeks=weeksBySkill.get(q.skill)||new Set();
  if(q.skill==="defend.mate")defense.add(day);
  weeks.add(monday(day));
  weeksBySkill.set(q.skill,weeks);
 }
 const weekly=new Map();
 for(const d of active)weekly.set(monday(d),(weekly.get(monday(d))||0)+1);
 const across=[...weeksBySkill].find(([,weeks])=>weeks.size>=2)?.[0];
 return {start,today,days:Array.from({length:7},(_,i)=>active.has(start+i)),
  total:weekly.get(start)||0,best:Math.max(0,...weekly.values()),
  defenseDays:defense.size,across:across||null};
}

export function mountHabits(root,summary){
 const owner=window.academyLocalProfile;
 const valid=()=>owner&&owner!=="guest"&&owner===window.academyLocalProfile&&!window.inMatch;
 root.replaceChildren();
 if(!valid())return;
 const prefix="gm84:"+owner+":";
 const read=key=>{try{return JSON.parse(localStorage.getItem(prefix+key))}catch{return null}};
 const goal=goalSettings264(read("habits264"));
 const data=habits264(read("coach254"),summary);
 const add=(p,tag,text,cls)=>{
  const node=root.ownerDocument.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  p.append(node);return node;
 };
 root.classList.add("habits264");
 root.setAttribute("role","group");
 root.setAttribute("aria-label","Private practice goal and badges");
 const bar=add(root,"div",null,"habitBar264");
 const label=add(bar,"label","Weekly goal ");
 const select=add(label,"select");
 for(const n of targets)add(select,"option",n+" days").value=String(n);
 select.value=String(goal.target);
 const toggle=add(bar,"button");toggle.type="button";
 const status=add(root,"strong");
 status.setAttribute("role","status");
 const days=add(root,"ol",null,"habitDays264");
 days.setAttribute("aria-label","This week in local time");
 const date=new Intl.DateTimeFormat(undefined,{weekday:"long",month:"short",day:"numeric",timeZone:"UTC"});
 for(const [i,done] of data.days.entries()){
  const day=data.start+i,node=add(days,"li");
  const when=day===data.today?"today":day>data.today?"upcoming":"past";
  node.setAttribute("aria-label",date.format(new Date(day*dayMs))+", "+(done?"practiced":when==="upcoming"?when:"no practice recorded"));
  if(day===data.today)node.setAttribute("aria-current","date");
  if(done)node.classList.add("done264");
  add(node,"span",["M","Tu","W","Th","F","Sa","Su"][i]).setAttribute("aria-hidden","true");
  add(node,"b",done?"✓":when==="upcoming"?"·":"–").setAttribute("aria-hidden","true");
 }
 add(root,"small","Personal best · "+data.best+" / 7 days in one week. Counts available first game reviews, daily puzzle attempts and completed checks over the last 12 weeks.");
 const badges=add(root,"div",null,"habitBadges264");
 function badge(name,earned,description){
  const box=add(badges,"div");
  add(box,"strong",name+(earned?" · Earned":""));
  add(box,"small",description);
  if(earned)box.classList.add("earned264");
 }
 badge("Safe King",data.defenseDays>=3,Math.min(3,data.defenseDays)+" / 3 days with a first-try defense without hints.");
 badge("Across weeks",!!data.across,data.across?titles[data.across]+" · Solved without hints in two different weeks.":"Solve two new positions in the same skill on the first try without hints in different weeks.");
 add(root,"small","Private · Badges use recent saved checks. Goals stay on this device. Pausing keeps your practice history.");
 function render(save=false){
  if(!valid())return;
  let warning="";
  if(save)try{localStorage.setItem(prefix+"habits264",JSON.stringify(goal))}
  catch{warning=" This change could not be saved on this device."}
  select.disabled=goal.paused;
  toggle.textContent=goal.paused?"Resume goal":"Pause goal";
  const recorded=data.total+" practice "+(data.total===1?"day":"days")+" this week";
  status.textContent=(goal.paused?"Goal paused · "+recorded:data.total>=goal.target?
    recorded+" · Goal met":data.total+" of "+goal.target+" practice days this week")+warning;
 }
 select.onchange=()=>{goal.target=goalSettings264({target:Number(select.value)}).target;render(true)};
 toggle.onclick=()=>{goal.paused=!goal.paused;render(true)};
 render();
}
