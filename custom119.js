import { signedIn, access } from "./account.js?v=220";
import { rpc } from "./gallery.js?v=123";
import { project, publishable } from "./config.js?v=warm1";
import { setup119 } from "./custom-setup119.js?v=120";
import { render119 } from "./custom-board119.js?v=122";

const el=id=>(globalThis.academyViews ?? document).getElementById(id);
const dialog=el("custom119"),root=el("customBody119"),title=el("customTitle119");
const status=el("customError119"),notice=el("customNotice119");
const read=(op,args={})=>rpc("academy_custom_read119",{op,args});
const live=g=>g.status==="active"||g.status==="pending";
const notes={
  invalid:"Check your friend, side and time control.",
  position:"Check the starting position and try again.",
  unavailable:"This match is unavailable. Check that you’re still mutual friends.",
  limit:"You’ve reached a match or request limit. Close an old invitation or try again later.",
  turn:"It’s your opponent’s turn.",illegal:"Choose a legal move.",
  stale:"The board has changed. Refreshing…",state:"This invitation has changed.",
  login:"Reconnect to your account to continue.",conflict:"You already have a match with this friend.",
  network:"Couldn’t reach the game server. Check your connection and try again."
};
let page=0,board,game,timer,refreshing=false,sending=false,ready=false,lastList=0,listTicket=0;
let data={friends:[],games:[]};
const active=()=>ready&&signedIn()&&!window.inMatch;
const current=n=>n===page&&dialog.open&&active();
function button(parent,text,fn,cls=""){
  const b=document.createElement("button");
  b.type="button";b.className=cls;b.textContent=text;b.onclick=fn;parent.append(b);
  return b;
}
function error(code){
  status.textContent=code?(notes[code]||notes.network):"";
}
function stop(){
  page++;
  ++listTicket;
  clearTimeout(timer);
  refreshing=false;
  board?.destroy();
  board=game=null;
  error();
  root.replaceChildren();
  return page;
}
function view(name){
  const n=stop();
  title.textContent=name;
  if(!dialog.open)dialog.showModal();
  dialog.scrollTop=0;
  return n;
}
function updateNotice(){
  const waiting=data.games.filter(g=>g.status==="pending"&&!g.host);
  const ongoing=data.games.filter(g=>g.status==="active");
  const first=waiting[0]||ongoing[0];
  notice.hidden=!first;
  notice.textContent=first?(waiting.length?"Custom invitation from ":"Resume custom match with ")+first.opponent+" →":"";
  notice.onclick=first?()=>open({id:first.id}):null;
  for(const badge of (globalThis.academyViews ?? document).querySelectorAll("[data-count119]")){
    const count=waiting.length+ongoing.length;
    badge.hidden=!count;
    badge.textContent=String(count);
  }
}
function remember(g){
  data.games=[g,...data.games.filter(old=>old.id!==g.id)];
  updateNotice();
}
async function list(){
  const n=++listTicket;
  const result=await read("list");
  if(!Array.isArray(result?.games)||!Array.isArray(result?.friends))throw Error(result?.error||"network");
  if(n!==listTicket||!active())return false;
  data=result;
  lastList=Date.now();
  updateNotice();
  return true;
}
async function badges(force=false){
  if(!active()||dialog.open||document.hidden||navigator.onLine===false||!force&&Date.now()-lastList<30000)return;
  lastList=Date.now();
  try{await list()}catch{/* Reopening the inbox retries the request. */}
}
function inbox(){
  const n=view("Custom matches");
  const controls=document.createElement("div");
  controls.className="customActions119";
  root.append(controls);
  button(controls,"Set up a board",()=>editor(),"primary");
  button(controls,"Refresh",()=>open({inbox:true}));
  if(!data.friends.length)button(controls,"Find friends",()=>{dialog.close();window.page("circle")});
  const description=document.createElement("p");
  description.className="about119";
  description.textContent=data.friends.length?"Private and unrated. Invitations expire after 24 hours.":
    "You can set up a board now. To play, add a friend who has also added you.";
  root.append(description);
  const rows=document.createElement("div");
  rows.className="customRows119";
  root.append(rows);
  let signature;
  function draw(){
    const key=JSON.stringify(data.games.map(g=>[g.id,g.version,g.status]));
    if(signature===key)return;
    signature=key;
    rows.replaceChildren();
    const order=g=>g.status==="pending"&&!g.host?0:g.status==="active"?1:live(g)?2:3;
    for(const g of [...data.games].sort((a,b)=>order(a)-order(b))){
      const line=button(rows,"",()=>open({id:g.id}));
      const player=document.createElement("strong");
      player.textContent=g.opponent;
      const info=document.createElement("span"),action=document.createElement("b");
      info.textContent=(g.side==="w"?"White":"Black")+" · "+(g.seconds?g.seconds/60+" min":"Untimed");
      action.textContent=g.status==="pending"?(g.host?"Sent":"Preview →"):g.status==="active"?"Resume →":
        g.status==="finished"?g.result+" · Review":g.status==="declined"?"Declined":"Cancelled";
      line.append(player,info,action);
    }
    if(!data.games.length)rows.textContent="No custom matches yet.";
  }
  draw();
  async function poll(){
    if(!current(n))return;
    if(!document.hidden&&navigator.onLine!==false)try{if(await list()&&current(n)){draw();error()}}catch(e){if(current(n))error(e.message)}
    if(current(n))timer=setTimeout(poll,6000);
  }
  timer=setTimeout(poll,6000);
}
function editor(initial={}){
  view("Set up a match");
  setup119(root,{friends:data.friends,...initial,invite:input=>act("invite",input),back:inbox});
}
async function mutate(op,args){
  const token=await access();
  if(!token)throw Error("login");
  const abort=new AbortController(),limit=setTimeout(()=>abort.abort(),14000);
  try{
    const response=await fetch(project+"/functions/v1/academy-custom",{
      method:"POST",redirect:"error",cache:"no-store",signal:abort.signal,
      headers:{apikey:publishable,"Content-Type":"application/json",Authorization:"Bearer "+token},
      body:JSON.stringify({op,...args})
    });
    const result=await response.json();
    if(!response.ok||result?.error||!result?.id)throw Error(result?.error||"network");
    return result;
  }finally{clearTimeout(limit)}
}
async function act(op,args={}){
  const n=page;
  if(!current(n)||sending)return false;
  if(navigator.onLine===false){error("network");return false}
  // A read started before this action must not change the board, report
  // an obsolete error or replace the faster post-move refresh.
  refreshing=false;
  sending=true;clearTimeout(timer);error();
  try{
    const payload=op==="invite"?args:{...args,id:game.id,version:game.version};
    const next=await mutate(op,payload);
    if(!current(n))return false;
    if(op==="invite")show(next);
    else apply(next);
    return true;
  }catch(e){
    if(current(n)){
      error(e.message);
      status.scrollIntoView({block:"nearest"});
    }
    return false;
  }finally{
    sending=false;
    if(current(n))schedule(n,750);
    if(!dialog.open)badges(true);
  }
}
function apply(next){
  if(!game||game.id!==next.id||next.version<game.version)return;
  game=next;
  remember(next);
  board.update(next);
}
function schedule(n,ms){
  if(!current(n)||!game||!live(game)||document.hidden||navigator.onLine===false)return;
  clearTimeout(timer);
  const first=game.fen.split(" ")[1];
  const myTurn=(first===game.side)===(game.moves.length%2===0);
  const interval=game.status==="pending"?3200:!game.seconds?1800:myTurn?2700:900;
  timer=setTimeout(refresh,ms??interval);
}
async function refresh(){
  const n=page;
  if(!game||!current(n)||sending||refreshing)return;
  clearTimeout(timer);
  if(document.hidden||navigator.onLine===false)return;
  const request=refreshing={};
  let delay;
  try{
    const next=await read("read",{id:game.id});
    if(!current(n)||refreshing!==request)return;
    if(!next?.id)throw Error(next?.error||"unavailable");
    apply(next);error();
  }catch(e){
    if(current(n)&&refreshing===request){
      if(e.message==="unavailable"){inbox();error("unavailable");return}
      error(e.message);delay=5000;
    }
  }finally{
    if(current(n)&&refreshing===request){refreshing=false;schedule(n,delay)}
  }
}
function show(next){
  const n=view("Custom match");
  game=next;
  remember(next);
  board=render119(root,next,{act,refresh,back:inbox,rematch:g=>editor({
    fen:g.fen,handle:g.opponent,side:g.side,seconds:g.seconds
  })});
  schedule(n);
}
async function open(opts={}){
  if(!active()){if(!signedIn())window.page("account");return}
  if(sending)return;
  const n=view("Custom matches");
  root.textContent="Loading matches…";
  try{
    if(!await list()||!current(n))return;
    if(opts.id){
      const match=data.games.find(g=>g.id===opts.id)||await read("read",{id:opts.id});
      if(!current(n))return;
      if(!match?.id)throw Error("unavailable");
      show(match);
    }else if(opts.fen||opts.setup||!opts.inbox&&!data.games.length)editor({fen:opts.fen});
    else inbox();
  }catch(e){
    if(!current(n))return;
    root.replaceChildren();
    error(e.message);
    button(root,"Retry",()=>open(opts));
    button(root,"Back to matches",()=>open({inbox:true}));
  }
}
el("closeCustom119").onclick=()=>dialog.close();
dialog.addEventListener("close",()=>{
  if(!dialog.open){stop();badges(true)}
});
document.addEventListener("click",e=>{
  const trigger=e.target.closest("[data-custom119]");
  if(!trigger)return;
  const fromEditor=trigger.dataset.custom119==="editor";
  open({fen:fromEditor?el("fen66").value:undefined,setup:fromEditor});
});
window.addEventListener("custom119",e=>open({id:e.detail}));
window.addEventListener("academyReady",()=>{ready=true;badges(true)},{once:true});
for(const name of ["visit","liveStart","pagehide","identityChanged"])window.addEventListener(name,e=>{
  if(name==="identityChanged"){ready=false;data={friends:[],games:[]};updateNotice()}
  if(dialog.open)dialog.close();
  if(name==="visit"&&["home","circle","online"].includes(e.detail))badges();
});
function resume(){
  if(document.hidden||navigator.onLine===false)return;
  if(game){if(live(game))refresh()}else badges();
}
document.addEventListener("visibilitychange",resume);
window.addEventListener("online",resume);
window.addEventListener("offline",()=>{
  if(game&&live(game)){
    clearTimeout(timer);
    refreshing=false;
    error("network");
  }
});
setInterval(()=>{if(!dialog.open&&!window.academyEco)badges()},45000);
