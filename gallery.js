import { Chess } from "./assets/chess.mjs";
import { access, signedIn } from "./account.js?v=cloud42a";
import { project, publishable } from "./config.js?v=warm1";

const el = id => document.getElementById(id);
function node(tag, text, cls = "") {
  const n = document.createElement(tag);
  n.textContent = text;
  n.className = cls;
  return n;
}
async function rpc(name, body, token) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const r = await fetch(project + "/rest/v1/rpc/" + name, {
      method:"POST", redirect:"error", cache:"no-store", signal:controller.signal,
      headers:{apikey:publishable,"Content-Type":"application/json",
        ...(token ? {Authorization:"Bearer " + token} : {})},
      body:JSON.stringify(body)
    });
    if (!r.ok) throw Error("Service unavailable");
    return await r.json();
  } finally { clearTimeout(timeout); }
}

const glyphs = {w:"♔♕♖♗♘♙", b:"♚♛♜♝♞♟"};
const names = ["king","queen","rook","bishop","knight","pawn"];
let tab="", key=null, pageIndex=0, generation=0, timer, clock, current, seenAt, flip=false;
const title = g => (g.rated ? "Rated" : "Casual") + " · " + g.seconds/60 + " min + " + g.inc + " sec";
function time(ms) {
  const s = Math.ceil(Math.max(0,ms)/1000);
  return Math.floor(s/60)+":"+String(s%60).padStart(2,"0");
}
function tick() {
  if (!current) return;
  const elapsed = performance.now()-seenAt;
  for (const slot of ["Top","Bottom"]) {
    const white = (slot==="Bottom") !== flip;
    const moving = white === (current.ply%2===0);
    const label = el("watch"+slot);
    label.parentElement.classList.toggle("turn",moving);
    label.textContent = white ? "White · "+current.white : "Black · "+current.black;
    el("watch"+slot+"Time").textContent = time((white ? current.whiteMs : current.blackMs)-(moving?elapsed:0));
  }
}
function draw(g) {
  const chess = new Chess();
  for (const u of g.moves) chess.move(u);
  const history=chess.history({verbose:true}), last=history.at(-1);
  const squares=[], description=[];
  for (let i=0;i<64;i++) {
    const j=flip?63-i:i, file=j%8, row=Math.floor(j/8);
    const coord="abcdefgh"[file]+(8-row), piece=chess.get(coord);
    const ix=piece ? "kqrbnp".indexOf(piece.type) : -1;
    const sq=node("div",piece?glyphs[piece.color][ix]:"","sq "+((file+row)%2?"dark":"light"));
    if(piece){
      const color=piece.color==="w"?"white":"black";
      sq.classList.add(color);
      description.push(coord+" "+color+" "+names[ix]);
    }
    if(last && [last.from,last.to].includes(coord))sq.classList.add("last");
    sq.append(node("span",coord,"coord"));
    squares.push(sq);
  }
  el("watchBoard").replaceChildren(...squares);
  el("watchBoard").setAttribute("aria-label","Spectator board. "+description.join(", "));
  const moves=el("watchHistory");
  moves.textContent=history.map((m,i)=>(i%2?"":(1+i/2)+". ")+m.san).join(" ")||"Waiting for the first move.";
  moves.scrollTop=moves.scrollHeight;
}
function list(data) {
  const root=el("watchList");
  const focus=root.contains(document.activeElement)?document.activeElement.dataset.board:null;
  const cards=data.games.map(g=>{
    const b=node("button","");
    b.dataset.board=g.key;
    b.append(node("small",title(g)),node("strong",g.white+" vs "+g.black),
      node("span","Move "+(Math.floor(g.ply/2)+1)+" · "+(g.ply%2?"Black":"White")+" to move"),
      node("small","Watch game →"));
    b.onclick=()=>openBoard(g.key);
    return b;
  });
  root.replaceChildren(...cards);
  if(focus) cards.find(b=>b.dataset.board===focus)?.focus({preventScroll:true});
  el("watchPages").hidden=data.count<=20;
  el("watchPrev").disabled=pageIndex===0;
  el("watchNext").disabled=(pageIndex+1)*20>=data.count;
  el("watchPage").textContent="Page "+(pageIndex+1)+" of "+Math.ceil(data.count/20);
  el("watchStatus").textContent=data.count
    ? data.count+" public "+(data.count===1?"game":"games")+" in progress"
    : "No public games right now. This list refreshes automatically.";
}
function stop() {
  generation++;
  clearTimeout(timer);
  clearInterval(clock);
}
function openBoard(id) {
  stop();
  key=id; current=null; flip=false;
  el("watchList").replaceChildren();
  el("watchBack").hidden=!id;
  for(const n of ["watchPages","watchMatch","watchFlip"])el(n).hidden=true;
  el("watchStatus").textContent=id?"Opening board…":"Checking live games…";
  if(id) el("watchBack").focus();
  poll();
}
async function poll() {
  generation++;
  clearTimeout(timer);
  if(tab!=="watch"||document.hidden)return;
  const ticket=generation;
  try{
    const data=await rpc("academy_watch",{board_key:key,page_no:pageIndex});
    if(ticket!==generation)return;
    el("royalMatches").textContent=data.count.toLocaleString();
    if(!key){
      if(!data.games.length&&pageIndex){pageIndex=0;return openBoard(null);}
      list(data);
    }else{
      const g=data.games[0];
      if(!g){
        clearInterval(clock);
        current=null;
        el("watchMatch").hidden=el("watchFlip").hidden=true;
        el("watchStatus").textContent="This game is no longer live. Choose another game.";
        return;
      }
      if(!current||current.ply!==g.ply)draw(g);
      current=g; seenAt=performance.now();
      el("watchMatch").hidden=el("watchFlip").hidden=false;
      el("watchStatus").textContent=title(g)+" · "+(g.ply%2?"Black":"White")+" to move · Watching only";
      clearInterval(clock);
      tick(); clock=setInterval(tick,500);
    }
  }catch{
    if(ticket!==generation)return;
    clearInterval(clock);
    el("watchStatus").textContent="Live updates paused. Retrying shortly.";
  }
  if(ticket===generation)timer=setTimeout(poll,key?5000:15000);
}
el("watchRefresh").onclick=poll;
el("watchBack").onclick=()=>openBoard(null);
el("watchPrev").onclick=()=>{pageIndex=Math.max(0,pageIndex-1);openBoard(null);};
el("watchNext").onclick=()=>{pageIndex++;openBoard(null);};
el("watchFlip").onclick=()=>{if(current){flip=!flip;draw(current);tick();}};

let adminTicket=0;
function clearAdmin(){
  adminTicket++;
  el("adminPanel").hidden=true;
  el("adminStats").replaceChildren();
  el("adminStatus").textContent="";
}
async function admin(){
  const ticket=++adminTicket;
  if(tab!=="account"||!signedIn()||document.hidden)return clearAdmin();
  try{
    const token=await access();
    if(ticket!==adminTicket)return;
    if(!token)return clearAdmin();
    const d=await rpc("academy_admin_summary",{},token);
    if(ticket!==adminTicket)return;
    if(!d)return clearAdmin();
    const root=el("adminStats");
    root.replaceChildren();
    function group(label,values){
      const grid=node("div","","adminGrid");
      for(const [name,value] of Object.entries(values)){
        const metric=node("div","","adminMetric");
        metric.append(node("span",name),node("strong",value.toLocaleString()));
        grid.append(metric);
      }
      root.append(node("h3",label),grid);
    }
    group("Right now",{"Online":d.online,"Signed in":d.members,"Live games":d.playing,"Waiting in queue":d.waiting});
    group("Community",{"Verified accounts":d.accounts,"Player profiles":d.profiles,"Cloud saves":d.saved});
    group("Last 24 hours",{"New verified accounts":d.newAccounts,"Accounts synced":d.synced,"Games completed":d.results.today});
    group("Completed games",{"All games":d.results.total,"Rated":d.results.rated,"Draws":d.results.draws,"Checkmates":d.results.mates,"Timeouts":d.results.timeouts});
    el("adminStatus").textContent="Updated "+new Date().toLocaleTimeString();
    el("adminPanel").hidden=false;
  }catch{ if(ticket===adminTicket)clearAdmin(); }
}
el("adminRefresh").onclick=admin;
window.addEventListener("visit",({detail})=>{
  tab=detail;
  stop();clearAdmin();
  if(tab==="watch"){pageIndex=0;openBoard(null);}
  if(tab==="account")admin();
});
window.addEventListener("identityChanged",()=>{clearAdmin();if(tab==="account")admin();});
document.addEventListener("visibilitychange",()=>{
  if(document.hidden){stop();clearAdmin();}
  else if(tab==="watch")poll();
  else if(tab==="account")admin();
});
window.addEventListener("pagehide",()=>{stop();clearAdmin();});
if(!el("account").classList.contains("hidden")){tab="account";admin();}
