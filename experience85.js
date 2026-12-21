import "./insights85.js?v=94";
import {el,save,get,today,add} from "./state84.js?v=84";
import {rpc} from "./gallery.js?v=94";
import {formatClock} from "./clocks.js?v=94";
import {courses} from "./courses.js?v=83";

const prefs=[["motion85","motion","0"],["vibe85","vibe",false],["found85","found",false]];
for(const [id,key,initial] of prefs){
  const field=el(id),property=field.type==="checkbox"?"checked":"value";
  field[property]=get(key,initial);
  field.onchange=async()=>{
    save(key,field[property]);
    if(id==="vibe85"&&field.checked)buzz();
    if(id==="found85" && field.checked){
      if("Notification" in window && Notification.permission==="default"){
        try{await Notification.requestPermission();}catch{}
      }
      el("challengeStatus85").textContent="Alerts work while the app is running. Enable browser notifications for background alerts.";
    }
  };
}
el("vibeLabel85").hidden=typeof navigator.vibrate!=="function";
function buzz(){
  if(el("vibe85").checked&&!document.hidden)navigator.vibrate?.(24);
}
window.buzz85=buzz;
window.motion85=(id,move)=>{
  const root=el(id);
  if(move.captured)buzz();
  const duration=Number(el("motion85").value);
  if(!duration||window.academyEco||root.dataset.dragRelease||matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  // The position and its click targets change immediately. Animate just the glyph.
  requestAnimationFrame(()=>{
    const piece=root.querySelector('[data-square="'+move.to+'"] .piece-custom');
    if(!piece||root.hasAttribute("data-dragging")||root.closest(".hidden"))return;
    const flip=root.dataset.orientation==="true"?-1:1;
    const x=flip*(move.from.charCodeAt(0)-move.to.charCodeAt(0))*100;
    const y=flip*(Number(move.to[1])-Number(move.from[1]))*100;
    const animation=piece.animate?.([{translate:x+"% "+y+"%"},{translate:"0 0"}],{duration,easing:"ease-out"});
    if(animation){
      const tile=piece.closest(".sq");tile.classList.add("moving85");
      animation.oncancel=animation.onfinish=()=>tile.classList.remove("moving85");
    }
  });
};
const glyph={w:"♕♖♗♘♙",b:"♛♜♝♞♟"},types="qrbnp",points=[9,5,3,3,1];
const seen=new Map();
window.material85=(id,moves,side,position)=>{
  const key=[side,moves.length,position.fen(),moves.at(-1)?.lan].join("|");
  if(seen.get(id)===key)return;
  seen.set(id,key);
  const captures={w:[],b:[]};
  for(const m of moves)if(m.captured)captures[m.color].push(types.indexOf(m.captured));
  let value=0;
  for(const p of position.board().flat())if(p&&p.type!=="k")value+=(p.color==="w"?1:-1)*points[types.indexOf(p.type)];
  for(const color of ["w","b"]){
    const target=el(id+(color===side?"Bottom":"Top")+"85"),adv=color==="w"?value:-value;
    const pieces=captures[color].sort().map(i=>glyph[color==="w"?"b":"w"][i]).join("");
    // Reserve the strip at the start so a capture never shifts the board
    // underneath the next tap or drag.
    target.hidden=false;
    target.textContent=pieces;
    if(adv>0)add(target,"b","+"+adv);
    target.setAttribute("aria-label",(color==="w"?"White":"Black")+" took "+captures[color].length+
        " pieces"+(adv>0?" and leads by "+adv+" points":""));
  }
};
window.saveRecovery85=({theme,side,fen},saved)=>{
  const items=get("recoveries85",[]);
  items.unshift({theme,side,fen,saved,day:today()});
  save("recoveries85",items.slice(0,20));
  window.dispatchEvent(new Event("save85"));
};
function resume(){
  const last=get("bookmark"),course=courses[last?.id];
  const b=el("resume85");
  b.hidden=!course;
  if(course){
    b.textContent="Resume "+course[1]+(last.ply?" · Move "+(1+last.ply/2):"");
    b.onclick=()=>window.resumeLesson85(last);
  }
}
window.addEventListener("visit",e=>{if(e.detail==="coach")resume();});
resume();

const match=async(task,params={})=>{
  const data=await rpc("academy_match85",{task,...params});
  if(!data||data.error)throw Error(data?.error==="limit"?"Please wait before trying again.":"Player unavailable. Refresh the list.");
  return data;
};
let desk=null,loading=false,last=0,queues=window.visibleSearches85?.()||null,asking=false;
function estimates(){
  const slot=el("wait85");slot.hidden=true;
  if(!desk||!window.lobby85)return;
  const {seconds,inc}=window.lobby85.selection();
  const matching=desk.waits.filter(w=>w.seconds===seconds&&w.inc===inc&&w.samples>=5);
  if(matching.length){
    slot.hidden=false;
    slot.textContent="Typical wait · "+matching.map(w=>(w.rated?"Rated ":"Casual ")+
      (w.median<1?"under 1s":w.median<60?w.median+"s":Math.round(w.median/60)+" min")+" ("+w.samples+" matches)").join(" · ");
    slot.title="Median time until paired for this clock in the last seven days, excluding abandoned searches.";
  }
}
window.estimates85=estimates;
function list(){
  const root=el("queue85"),people=el("people85");
  root.replaceChildren();people.replaceChildren();
  const open=queues?.filter(q=>q.until>Date.now());
  el("searches85").querySelector("summary").textContent="Open searches & challenges"+(open?.length?" · "+open.reduce((n,q)=>n+q.n,0)+" waiting":"");
  if(!open?.length)add(root,"small",queues?"No open searches right now.":"Open player alerts to check for searches.");
  for(const q of open||[]){
    const b=add(root,"button",(q.handle||q.n+" waiting")+" · "+formatClock(q.seconds,q.inc)+" · "+(q.rated?"Rated":"Casual"));
    b.onclick=()=>{
      if(q.until<=Date.now())return list();
      window.lobby85.choose(q.seconds,q.inc);
      el(q.rated?"rated":"casual").focus();
      el("offer85").textContent="Clock selected. Start a "+(q.rated?"rated":"casual")+" search to join this pool.";
    };
  }
  if(!desk)return;
  const available=desk.available;
  if(available.length)add(people,"strong","Private challenge · Casual 10 min");
  else add(people,"small","No available friends or players accepting challenges.");
  for(const handle of available){
    const b=add(people,"button","Challenge "+handle);
    b.onclick=async()=>{
      if(asking||window.inMatch||el("lobby").hidden)return;
      asking=b.disabled=true;el("offer85").textContent="Sending invitation…";
      try{
        const data=await match("challenge",{recipient:handle});
        el("offer85").textContent="Challenge sent.";
        if(!el("online").classList.contains("hidden")&&!el("lobby").hidden)window.lobby85.read(data.id);
      }catch(e){el("offer85").textContent=e.message;}
      finally{asking=b.disabled=false;}
    };
  }
}
async function refresh(force=false){
  if(loading||window.inMatch||document.hidden||!navigator.onLine)return;
  if(!force&&Date.now()-last<30000){list();estimates();return;}
  loading=true;
  try{
    const data=await match("desk");
    if(!Array.isArray(data.available)||!Array.isArray(data.waits))return;
    desk=data;last=Date.now();
    el("available85").disabled=false;el("available85").checked=data.allow;
    el("offer85").textContent="Estimates use at least five matches at the same clock and game type from the last seven days.";
    estimates();list();
  }catch{
    desk=null;estimates();list();
    el("offer85").textContent="Couldn’t refresh challenges. Try again when connected.";
  }finally{loading=false;}
}
window.addEventListener("queueSnapshot",e=>{queues=e.detail||null;if(!window.inMatch)list();});
el("alerts85").onclick=()=>el("activityBell").click();
el("activityBell").addEventListener("click",()=>refresh());
el("searches85").ontoggle=()=>{if(el("searches85").open){if(!queues)el("refreshActivity").click();refresh();}};
el("refresh85").onclick=()=>{el("refreshActivity").click();refresh(true);};
el("available85").onchange=async()=>{
  const field=el("available85");field.disabled=true;
  try{
    const save=await match(field.checked?"allow":"deny");
    field.checked=save.allow;
    el("challengeStatus85").textContent=save.allow?"Direct invitations enabled. Your visibility still applies.":"Direct invitations restricted to mutual friends.";
  }catch{
    field.checked=!field.checked;el("challengeStatus85").textContent="Couldn’t update invitations. Retry.";
  }finally{field.disabled=false;}
};
window.refreshDesk85=refresh;
let notified="";
window.paired85=id=>{
  if(notified===id || !el("found85").checked)return;
  notified=id;
  el("netState").textContent="Opponent found · Your game is ready";
  buzz();
  if(document.hidden&&"Notification" in window&&Notification.permission==="granted"){
    const label="Opponent found · Your game is ready";
    if(navigator.serviceWorker?.controller)navigator.serviceWorker.ready.then(r=>r.showNotification(label,{tag:"match85",icon:"./assets/192.png"})).catch(()=>{});
    else try{new Notification(label,{tag:"match85"});}catch{}
  }
};
let nextProbe=0,probeGame;
window.pair85=async g=>{
  if(!g?.waiting||g.kind!=="queue"||g.seconds>=86400||document.hidden)return;
  if(probeGame===g.id && Date.now()<nextProbe)return;
  probeGame=g.id;
  nextProbe=Date.now()+6000;
  try{return (await match("pair",{search_id:g.id})).id;}catch{return null;}
};
