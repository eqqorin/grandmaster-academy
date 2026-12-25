import {adaptWeek} from "./adaptive290.mjs";
import {access,signedIn} from "./account.js?v=220";
import {project,publishable} from "./config.js?v=warm1";
const E=id=>(globalThis.academyViews??document).getElementById(id);
const owner=window.academyLocalProfile;
const prefix="gm84:"+owner+":week289:", cache=prefix+"cache", queue=prefix+"edit:";
const plans=new Map(),listeners=new Map(),pending=new Map();
let selected="",day=0,busy=false,again=false,reading=false,recheck=false,offline=false,warning="",socket=null,live=false,reconnect,heartbeat,opening=false;
const member=()=>!!owner&&owner!=="guest"&&owner===window.academyLocalProfile&&signedIn();
const usable=()=>member()&&!window.inMatch&&navigator.onLine;
const visible=id=>E(id)?.isConnected&&!E(id).classList.contains("hidden");
const watching=()=>usable()&&!document.hidden&&(visible("coach")||visible("gameReview"));
const valid=r=>r?.owner===owner&&/^[a-f0-9]{64}$/.test(r.plan_id)&&typeof r.title==="string"&&
 Array.isArray(r.tasks)&&r.tasks.length===7&&r.tasks.every(t=>typeof t==="string"&&t.length<=600)&&
 Array.isArray(r.done)&&r.done.length===7&&r.done.every(v=>typeof v==="boolean")&&
 Array.isArray(r.versions)&&r.versions.length===7&&r.versions.every(Number.isSafeInteger)&&Number.isSafeInteger(r.revision);
const recent=()=>[...plans.values()].sort((a,b)=>b.modified.localeCompare(a.modified));
function accept(row){
 if(!valid(row)||!member())return false;
 const old=plans.get(row.plan_id);
 if(!old||old.revision<row.revision||(old.revision===row.revision&&!old.started_at&&row.started_at)){plans.set(row.plan_id,row);return true}
 return false;
}
function store(){
 try{localStorage.setItem(cache,JSON.stringify(recent().slice(0,40)))}catch{}
}
function restore(){
 try{
  if(!member())return;
  for(const r of JSON.parse(localStorage.getItem(cache)||"[]"))accept(r);
  for(let i=0;i<localStorage.length;i++){
   const k=localStorage.key(i);if(!k?.startsWith(queue))continue;
   const op=JSON.parse(localStorage.getItem(k));
   if(!pending.has(k)&&valid(op?.row)&&k===queue+op.row.plan_id+":"+op.day&&Number.isInteger(op.day)&&op.day>=0&&op.day<=7){
    accept(op.row);pending.set(k,op);
   }
  }
 }catch{}
}
const coachKey="gm84:"+owner+":coach254";
function history(){
 try{return JSON.parse(localStorage.getItem(coachKey))?.games||[]}catch{return []}
}
function view(id){
 const r=plans.get(id);if(!r)return;
 const done=r.done.slice(),finished=r.finished?.slice()||Array(7).fill(null);
 let waiting=false;
 for(const op of pending.values())if(op.row.plan_id===id){
  waiting=true;
  if(op.day){
   done[op.day-1]=op.value;
   finished[op.day-1]=op.value?op.exercise||op.row.tasks[op.day-1]:null;
  }
 }
 return {...r,done,...adaptWeek({...r,done,finished},history()),status:warning||(waiting?(!navigator.onLine||offline?"Saved on this device · waiting to sync":"Saving…"):
  !navigator.onLine||offline?"Offline · showing saved progress":live?"Synced · Live":"Saved to account")};
}
function notify(){
 if(!member()){if(E("reviewWeek289"))E("reviewWeek289").hidden=true;return}
 for(const [id,fn] of listeners)fn(view(id));
 draw();
}
async function request(path,data){
 const token=await access();
 if(!token||!usable())throw Error("Account unavailable");
 const response=await fetch(project+"/rest/v1/"+path,{
  method:data?"POST":"GET",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000),
  headers:{apikey:publishable,Authorization:"Bearer "+token,"Content-Type":"application/json"},
  ...(data?{body:JSON.stringify(data),keepalive:true}:{})
 });
 if(!response.ok||!member())throw Error("Sync unavailable");
 return response.json();
}
function enqueue(row,d,value){
 if(!member()||window.inMatch||!row)return;
 const k=queue+row.plan_id+":"+d;
 const op={row,day:d,value,exercise:d&&value?view(row.plan_id).tasks[d-1]:null,nonce:crypto.randomUUID()};
 warning="";
 try{localStorage.setItem(k,JSON.stringify(op))}catch{warning="Device storage full · keep this screen open until saved."}
 pending.set(k,op);notify();void flush();
}
async function flush(){
 if(busy){again=true;return}
 if(!usable()||!pending.size)return;
 busy=true;
 try{
  for(const [k,op] of [...pending]){
   if(pending.get(k)!==op||!usable())continue;
   const r=op.row,d=op.day,lessons=r.tasks.slice();
   if(d&&op.value&&op.exercise)lessons[d-1]=op.exercise;
   const saved=await request("rpc/academy_plan289",{player:owner,key289:r.plan_id,caption:r.title,lessons,
    day_no:d,checked:op.value,expected:d?r.versions[d-1]:0});
   if(!member()||!valid(saved)||saved.plan_id!==r.plan_id)throw Error();
   accept(saved);offline=false;
   const latest=pending.get(k);
   if(latest===op){
    pending.delete(k);
    if(d&&saved.done[d-1]!==op.value)warning="A newer change was kept. Check the day before editing again.";
    try{if(JSON.parse(localStorage.getItem(k))?.nonce===op.nonce)localStorage.removeItem(k)}catch{}
   }else if(latest&&d){
    // A second tap made while this write was in flight is a new intention.
    latest.row=plans.get(r.plan_id);
    try{if(JSON.parse(localStorage.getItem(k))?.nonce===latest.nonce)localStorage.setItem(k,JSON.stringify(latest))}catch{}
    again=true;
   }
   if(!pending.size&&warning.startsWith("Device storage"))warning="";
   store();notify();
  }
 }catch{offline=true;notify()}
 finally{busy=false;if(again){again=false;void flush()}}
}
async function read(){
 if(!watching())return;
 if(reading){recheck=true;return}
 reading=true;
 try{
  const rows=await request("review_plans289?owner=eq."+encodeURIComponent(owner)+"&order=modified.desc&limit=40");
  if(!member()||!Array.isArray(rows))return;
  let changed=offline;
  for(const r of rows)if(accept(r))changed=true;
  for(const id of new Set([...listeners.keys(),selected].filter(Boolean))){
   if(rows.some(r=>r.plan_id===id))continue;
   const extra=await request("review_plans289?owner=eq."+encodeURIComponent(owner)+"&plan_id=eq."+id+"&limit=1");
   if(accept(extra?.[0]))changed=true;
  }
  offline=false;if(changed){store();notify()}
 }catch{offline=true;notify()}
 finally{reading=false;if(recheck){recheck=false;void read()}}
}
function disconnect(){
 clearInterval(heartbeat);clearTimeout(reconnect);live=false;
 if(socket){const old=socket;socket=null;old.onclose=null;old.close()}
}
async function connect(){
 if(!watching()||socket||opening)return;
 opening=true;
 const lost=()=>{disconnect();notify();if(watching())reconnect=setTimeout(connect,8000)};
 try{
  let token=await access();if(!watching()||!token)return;
  const ws=socket=new WebSocket(project.replace(/^https:/,"wss:")+"/realtime/v1/websocket?apikey="+encodeURIComponent(publishable)+"&vsn=1.0.0");
  const topic="realtime:review-plans289";
  let ref=0,last=Date.now();
  const send=(event,payload,t=topic)=>ws.send(JSON.stringify({topic:t,event,payload,ref:String(++ref)}));
  ws.onopen=()=>{if(socket===ws)send("phx_join",{access_token:token,config:{broadcast:{ack:false,self:false},presence:{key:"",enabled:false},
    postgres_changes:["INSERT","UPDATE"].map(event=>({event,schema:"public",table:"review_plans289",filter:"owner=eq."+owner}))}})};
  ws.onmessage=e=>{
   if(ws!==socket||!watching())return;
   let msg;try{msg=JSON.parse(e.data)}catch{return}
   last=Date.now();
   if(msg.event==="phx_error"||msg.event==="phx_close"||msg.payload?.status==="error")return lost();
   if(msg.event==="system"&&msg.payload?.extension==="postgres_changes"&&msg.payload.status==="ok"){
    live=true;notify();void read();
   }
   if(msg.event==="postgres_changes"){
    const row=msg.payload?.data?.record;
    if(!valid(row)){void read();return}
    if(accept(row)){offline=false;store();notify()}
   }
  };
  ws.onclose=()=>{if(ws===socket)lost()};
  heartbeat=setInterval(async()=>{
   if(ws!==socket)return;
   if(!watching())return disconnect();
   if(Date.now()-last>50000||ws.readyState!==1)return lost();
   try{
    send("heartbeat",{},"phoenix");
    const fresh=await access();if(socket!==ws)return;
    if(!fresh)return lost();
    if(fresh!==token){token=fresh;send("access_token",{access_token:token})}
   }catch{if(ws===socket)lost()}
  },20000);
 }catch{lost()}finally{opening=false}
}
function wake(){
 if(!watching())disconnect();
 else {void connect();void read()}
 void flush();notify();
}
function edit(id,k){
 const row=plans.get(id);if(row)enqueue(row,k+1,!view(id).done[k]);
}
export async function bindWeek({rows,side,headers,tasks,update,alive}){
 if(!member())throw Error("Sign in required");
 const identity=JSON.stringify([side,rows[0].fen,rows.map(r=>r.played)]);
 const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(identity));
 if(!member()||!alive())return;
 const id=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
 const name=c=>headers[c]&&headers[c]!=="?"?headers[c]:c;
 const title=(side==="w"?"White":"Black")+" · "+name("White")+" vs "+name("Black")+" · "+rows.length+" plies · "+id.slice(0,6);
 listeners.set(id,update);
 if(!plans.has(id)){
  const row={owner,plan_id:id,title:title.slice(0,160),tasks,done:Array(7).fill(false),versions:Array(7).fill(0),revision:0,started_at:new Date().toISOString(),modified:new Date().toISOString()};
  plans.set(id,row);enqueue(row,0,false);
 }
 update(view(id));wake();
 return {toggle:k=>edit(id,k),close(){if(listeners.get(id)===update)listeners.delete(id)}};
}

let drawn="";
function draw(){
 const root=E("reviewWeek289");
 if(!root||!member())return;
 const list=recent();root.hidden=!list.length;
 if(!list.length)return;
 if(!plans.has(selected)){
  selected=(list.find(r=>view(r.plan_id).next>=0)||list[0]).plan_id;
  day=Math.max(0,view(selected).next);
 }
 const row=view(selected),count=row.done.filter(Boolean).length;
 const picker=E("weekPicker289"),stamp=JSON.stringify(list.map(r=>[r.plan_id,r.title]));
 if(drawn!==stamp){
  drawn=stamp;picker.replaceChildren();
  for(const r of list)picker.add(new Option(r.title,r.plan_id));
 }
 picker.value=selected;
 picker.onchange=()=>{selected=picker.value;day=Math.max(0,view(selected).next);draw()};
 E("weekCount289").textContent=count+" / 7 complete";
 E("weekSync289").textContent=row.status;
 E("weekWhy290").textContent=row.reason;
 const advance=E("weekNext290");
 advance.hidden=row.next<0||day===row.next;
 advance.textContent="Go to day "+(row.next+1);
 advance.onclick=()=>{day=row.next;draw();E("weekDays289").children[day].focus()};
 E("weekTask289").textContent="Day "+(day+1)+" · "+row.tasks[day];
 const nav=E("weekDays289");
 if(!nav.childElementCount)for(let i=0;i<7;i++){
  const b=document.createElement("button");b.type="button";b.onclick=()=>{day=i;draw()};nav.append(b);
 }
 Array.from(nav.children).forEach((b,i)=>{
  b.textContent=row.done[i]?"✓":String(i+1);
  b.setAttribute("aria-label","Day "+(i+1)+(row.done[i]?", complete":""));
  if(i===row.next)b.setAttribute("aria-current","step");else b.removeAttribute("aria-current");
  b.setAttribute("aria-pressed",String(day===i));
 });
 const toggle=E("weekToggle289");
 toggle.textContent=row.done[day]?"Mark incomplete":"Mark day complete";
 toggle.onclick=()=>edit(selected,day);
}
if(owner&&owner!=="guest"){
 restore();wake();
 window.addEventListener("syncReady99",()=>{restore();wake()});
 window.addEventListener("identityChanged",()=>{disconnect();notify()});
 window.addEventListener("visit",()=>queueMicrotask(wake));
 window.addEventListener("liveStart",disconnect);
 window.addEventListener("online",wake);
 window.addEventListener("offline",wake);
 window.addEventListener("pageshow",wake);
 window.addEventListener("pagehide",disconnect);
 document.addEventListener("visibilitychange",wake);
 const refresh=()=>{if(member()&&!window.inMatch)notify()};
 window.addEventListener("coachRestored254",e=>{if(e.detail===owner)refresh()});
 window.addEventListener("reviewCardsChanged",()=>queueMicrotask(refresh));
 window.addEventListener("archive246",e=>{if(e.detail?.owner===owner&&e.detail.data?.coach254?.games)refresh()});
 setInterval(()=>{if(watching())refresh()},60000);
 window.addEventListener("storage",e=>{
  if(e.key===coachKey)return refresh();
  if(e.key!==cache||!e.newValue||!member())return;
  try{for(const r of JSON.parse(e.newValue))accept(r);notify()}catch{}
 });
 let last=0;
 setInterval(()=>{
  if(pending.size)void flush();
  if(!watching()){if(socket)disconnect();return}
  if(Date.now()-last>(live?60000:4000)){last=Date.now();void read()}
 },4500);
}
