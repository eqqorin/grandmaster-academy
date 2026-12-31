import {bindFeatures} from "./bindings218.js";
import { Chess } from "./assets/chess.mjs";
import { access, signedIn, currentAccess } from "./account.js?v=220";
import { project, publishable } from "./config.js?v=warm1";

const el = id => (globalThis.academyViews ?? document).getElementById(id);
function node(tag, text, cls = "") {
  const n = document.createElement(tag);
  n.textContent = text;
  n.className = cls;
  return n;
}
// Share only simultaneous reads within one authenticated session. Never cache replies.
const inFlight285=new Map();
async function rpc(name,body,token){
  token ??= await access();
  if(!["academy_flags","academy_players","academy_watch","rush_board"].includes(name))
    return request285(name,body,token);
  const key=JSON.stringify([name,body]);
  const prior=inFlight285.get(key);
  if(prior && prior.token===token)return prior.promise;
  const promise=request285(name,body,token).finally(()=>{
    if(inFlight285.get(key)?.promise===promise)inFlight285.delete(key);
  });
  inFlight285.set(key,{token,promise});
  return promise;
}
async function request285(name, body, token) {
  if (!token && !["academy_watch","academy_players","academy_flags","rush_board"].includes(name)) throw Error("Sign in to continue.");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const r = await fetch(project + "/rest/v1/rpc/" + name, {
      method:"POST", redirect:"error", cache:"no-store", signal:controller.signal,
      keepalive:name==='academy_vitals282'&&body?.op==='sample',
      priority:name==="academy_chat113" && ["post","dm"].includes(body?.op) ? "high" : "auto",
      headers:{apikey:publishable,"Content-Type":"application/json",
        ...(token ? {Authorization:"Bearer " + token} : {})},
      body:JSON.stringify(body)
    });
    // Only an explicit moderation rejection establishes that the write failed.
    // Treat transport failures as unconfirmed and never display raw SQL errors.
    if (r.status===400 && name==="academy_chat113" && ["post","pin","dm"].includes(body?.op)) {
      const failure=await r.json().catch(()=>null);
      if(failure?.code==="P0001"){
        if(failure.message==="Chat message blocked")return {error:"blocked"};
        if(failure.message==="Please try again later")return {error:"slow"};
      }
    }
    if (!r.ok) throw Object.assign(Error(r.status===429?"Please wait before trying again.":"Service unavailable"),{status:r.status});
    return await r.json();
  } finally { clearTimeout(timeout); }
}

const glyphs = {w:"♔♕♖♗♘♙", b:"♚♛♜♝♞♟"};
const names = ["king","queen","rook","bishop","knight","pawn"];
const codes = "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" ");
const labels = typeof Intl.DisplayNames === "function" ? new Intl.DisplayNames(["en"],{type:"region"}) : null;
const country = code => codes.includes(code) ? labels?.of(code)||code : "Unspecified";
// Use the same self-hosted artwork on every OS. No emoji-font dependency.
function flag(code) {
  if (!codes.includes(code)) return "";
  const ns="http://www.w3.org/2000/svg";
  const svg=document.createElementNS(ns,"svg"), use=document.createElementNS(ns,"use");
  svg.setAttribute("class","flag80");
  svg.setAttribute("role","img");
  svg.setAttribute("aria-label",country(code));
  svg.setAttribute("width","24");svg.setAttribute("height","16");
  use.setAttribute("href","assets/flags80.svg#"+code);
  // Older WebKit resolves external symbols via xlink.
  use.setAttributeNS("http://www.w3.org/1999/xlink","xlink:href","assets/flags80.svg#"+code);
  svg.append(use);
  return svg;
}
const playerName = (g,side) => [flag(g[side+"Region"]),g[side]];
let tab="", key=null, pageIndex=0, generation=0, timer, clock, current, seenAt, flip=false;
// A null cursor follows the latest confirmed public position.
let cursor347=null, snapshot347=null, timeline347=[], interrupted347=false;
const title = g => (g.rated ? "Rated" : "Casual") + " · " + (g.seconds>=86400?g.seconds/86400+" d/move":g.seconds/60 + " min + " + g.inc + " sec");
function time(ms) {
  const s = Math.ceil(Math.max(0,ms)/1000);
  if(s>=86400)return Math.floor(s/86400)+"d "+Math.floor(s%86400/3600)+"h";
  return Math.floor(s/60)+":"+String(s%60).padStart(2,"0");
}
function tick() {
  if (!current) return;
  const elapsed = performance.now()-seenAt;
  for (const slot of ["Top","Bottom"]) {
    const white = (slot==="Bottom") !== flip;
    const moving = cursor347===null && white === (current.ply%2===0);
    const label = el("watch"+slot);
    label.parentElement.classList.toggle("turn",moving);
    const color=white?"white":"black";
    const id=[color,current[color],current[color+"Region"]].join("/");
    if (label.dataset.seat!==id) {
      label.replaceChildren(white?"White · ":"Black · ", ...playerName(current,color));
      label.dataset.seat=id;
    }
    el("watch"+slot+"Time").textContent = cursor347!==null?"Replay":time((white ? current.whiteMs : current.blackMs)-(moving?elapsed:0));
  }
}
function watchStatus347(){
  if(!current)return;
  const replay=cursor347!==null;
  const ply=cursor347??timeline347.length;
  const behind=timeline347.length-ply;
  el("watchStatus").textContent=interrupted347?"Live updates paused. Retrying shortly.":
    replay?"Replay · "+(ply?timeline347[ply-1].san:"Starting position")+" · "+behind+(behind===1?" half-move":" half-moves")+" behind live":
    title(current)+" · "+(current.ply%2?"Black":"White")+" to move · Watching only";
  el("watchPrev347").disabled=ply===0;
  el("watchNext347").disabled=!replay;
  el("watchLive347").disabled=!replay;
  el("watchLive347").textContent=replay?"Back to live · +"+behind:"Live";
}
function draw(g,updateHistory=false) {
  // Reuse the positions produced by chess.js so seeking never replays a long game.
  if(updateHistory){
    const common=current && timeline347.length<=g.moves.length &&
      timeline347.every((_,i)=>current.moves[i]===g.moves[i]) ? timeline347 : [];
    const game=new Chess(common.at(-1)?.after);
    timeline347=common.concat(g.moves.slice(common.length).map(move=>game.move(move)));
  }
  const end=cursor347??timeline347.length;
  const last=timeline347[end-1];
  const chess=new Chess(last?.after);
  renderBoard(el("watchBoard"),chess,last,flip,"Spectator board");
  window.ground233?.(el("watchBoard"),chess,flip,last,{locked:true});
  const moves=el("watchHistory");
  if(updateHistory){
    const focus=moves.contains(document.activeElement)?document.activeElement.dataset.ply:null;
    const oldTop=moves.scrollTop;
    const parts=[];
    timeline347.forEach((m,i)=>{
      const item=node("button",(i%2?"":(1+i/2)+". ")+m.san);
      item.type="button";
      item.dataset.ply=String(i+1);
      item.setAttribute("aria-label","Move "+(1+Math.floor(i/2))+(i%2?" Black ":" White ")+m.san);
      item.onclick=()=>seek347(i+1);
      if(i)parts.push(" ");
      parts.push(item);
    });
    moves.replaceChildren(...(parts.length?parts:["Waiting for the first move."]));
    if(focus)moves.querySelector('[data-ply="'+focus+'"]')?.focus({preventScroll:true});
    moves.scrollTop=cursor347===null?moves.scrollHeight:oldTop;
  }
  for(const button of moves.querySelectorAll("button"))
    button.setAttribute("aria-current",String(Number(button.dataset.ply)===end));
}
function seek347(ply){
  if(!current||tab!=="watch")return;
  cursor347=ply>=timeline347.length?null:Math.max(0,ply);
  draw(current);tick();watchStatus347();
  const history=el("watchHistory");
  const mark=history.querySelector('[aria-current="true"]');
  if(!mark)history.scrollTop=0;
  else{
    const row=mark.getBoundingClientRect(),box=history.getBoundingClientRect();
    if(row.top<box.top||row.bottom>box.bottom)history.scrollTop+=row.top-box.top;
  }
}
el("watchPrev347").onclick=()=>seek347((cursor347??timeline347.length)-1);
el("watchNext347").onclick=()=>seek347((cursor347??timeline347.length)+1);
el("watchLive347").onclick=()=>seek347(timeline347.length);
function renderBoard(root,chess,last,flip,label) {
  const squares=[], description=[];
  for (let i=0;i<64;i++) {
    const j=flip?63-i:i, file=j%8, row=Math.floor(j/8);
    const coord="abcdefgh"[file]+(8-row), piece=chess.get(coord);
    const ix=piece ? "kqrbnp".indexOf(piece.type) : -1;
    const sq=node("div",piece?glyphs[piece.color][ix]:"","sq "+((file+row)%2?"dark":"light"));
    sq.dataset.square=coord;
    if(piece){
      const color=piece.color==="w"?"white":"black";
      sq.classList.add(color);
      description.push(coord+" "+color+" "+names[ix]);
    }
    if(last && [last.from,last.to].includes(coord))sq.classList.add("last");
    sq.append(node("span",coord,"coord"));
    squares.push(sq);
  }
  root.replaceChildren(...squares);
  root.setAttribute("aria-label",label+". "+description.join(", "));
}
function list(data) {
  const root=el("watchList");
  const focus=root.contains(document.activeElement)?document.activeElement.dataset.board:null;
  snapshot347=data;
  const query=el("watchFind347").value.trim().toLowerCase();
  const speed=el("watchPace347").value,type=el("watchType347").value;
  const games=data.games.filter(g=>{
    const seconds=g.seconds+40*g.inc;
    const pace=g.seconds>=86400?"Daily":seconds<180?"Bullet":seconds<600?"Blitz":seconds<1800?"Rapid":"Classical";
    return (!speed||speed===pace)&&(!type||type===(g.rated?"Rated":"Casual"))&&
      [g.white,g.black].some(name=>String(name).toLowerCase().includes(query));
  });
  const cards=games.map(g=>{
    const b=node("button","");
    b.dataset.board=g.key;
    const names=node("strong","");
    names.append(...playerName(g,"white")," vs ",...playerName(g,"black"));
    b.append(node("small",title(g)),names,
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
  el("watchStatus").textContent=interrupted347?"Live updates paused. Retrying shortly.":
    (query||speed||type)?(games.length?games.length+" matching on this page":"No matching games on this page."):
    data.count
    ? data.count+" public "+(data.count===1?"game":"games")+" in progress"
    : "No public games right now. This list refreshes automatically.";
}
function filterGames347(){
  if(snapshot347 && !key && tab==="watch")list(snapshot347);
}
el("watchFind347").oninput=filterGames347;
el("watchPace347").onchange=el("watchType347").onchange=filterGames347;
function stop() {
  generation++;
  clearTimeout(timer);
  clearInterval(clock);
}
function openBoard(id) {
  stop();
  key=id; current=null; flip=false;
  cursor347=snapshot347=null;timeline347=[];interrupted347=false;
  el("watchFilters347").hidden=!!id;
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
    interrupted347=false;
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
      if(!current||current.ply!==g.ply){
        if(cursor347!==null && cursor347>=g.moves.length)cursor347=null;
        draw(g,true);
      }
      current=g; seenAt=performance.now();
      el("watchMatch").hidden=el("watchFlip").hidden=false;
      watchStatus347();
      clearInterval(clock);
      tick(); clock=setInterval(tick,500);
    }
  }catch{
    if(ticket!==generation)return;
    clearInterval(clock);
    interrupted347=true;
    el("watchStatus").textContent="Live updates paused. Retrying shortly.";
  }
  if(ticket===generation)timer=setTimeout(poll,key?5000:15000);
}
el("watchRefresh").onclick=poll;
el("watchBack").onclick=()=>openBoard(null);
el("watchPrev").onclick=()=>{pageIndex=Math.max(0,pageIndex-1);openBoard(null);};
el("watchNext").onclick=()=>{pageIndex++;openBoard(null);};
el("watchFlip").onclick=()=>{if(current){flip=!flip;draw(current);tick();}};

let adminTicket=0, dashboard, expiry;
function clearAdmin(){
  adminTicket++;
  clearTimeout(expiry);
  if(!dashboard?.panel.parentNode)return;
  dashboard.panel.dispatchEvent(new Event("clearDashboard"));
  dashboard.remove();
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
    const authorized=()=>d?.role==="admin" && currentAccess()===token &&
      tab==="account" && el("account").isConnected && !document.hidden;
    if(!authorized())return clearAdmin();
    if(!dashboard){
      const {createDashboard}=await import("./dashboard218.js");
      if(ticket!==adminTicket)return;
      if(!authorized())return clearAdmin();
      dashboard=createDashboard();
      dashboard.mount();
      dashboard.bind();
      bindFeatures(dashboard.panel);
      el("adminRefresh").onclick=admin;
    }else if(!dashboard.panel.isConnected)dashboard.mount();
    clearTimeout(expiry);
    expiry=setTimeout(admin,60000);
    const root=el("adminStats"), extra=el("breakdown116")||root;
    root.replaceChildren();
    extra.replaceChildren();
    function group(label,values,target=extra){
      const block=node("section","","statBlock116");
      const grid=node("div","","adminGrid");
      for(const [name,value,code] of values){
        const metric=node("div","","adminMetric");
        const caption=node("span",name);
        if(code)caption.prepend(flag(code));
        metric.append(caption,node("strong",value.toLocaleString()));
        grid.append(metric);
      }
      block.append(node("h3",label),grid);
      target.append(block);
      return block;
    }
    group("Right now",[["Online",d.online],["Signed in",d.members],["Live games",d.playing],["In queue",d.waiting]],root);
    group("Last 24 hours",[["New verified accounts",d.newAccounts],["Accounts synced",d.synced],["Games completed",d.results.today]]);
    import("./src/engine/adminStats.js").then(m=>{
      const current=()=>ticket===adminTicket && authorized();
      if(current())return m.mountStats(extra,rpc,token,current);
    }).catch(()=>{});
    import("./adminVideo228.js").then(m=>{
      if(ticket===adminTicket && authorized())return m.showVideos(extra,rpc,token);
    }).catch(()=>{});
    group("Community",[["Verified accounts",d.accounts],["Player profiles",d.profiles],["Cloud saves",d.saved]]);
    group("Completed games",[["All games",d.results.total],["Rated",d.results.rated],["Draws",d.results.draws],["Checkmates",d.results.mates],["Timeouts",d.results.timeouts]]);
    const regions=Object.entries(d.regions||{}).sort((a,b)=>b[1]-a[1]).map(([code,n])=>[country(code),n,code]);
    const section=group("Player regions",regions);
    section.append(node("small",regions.length?"Self-reported by players":"No regions shared yet."));
    el("adminStatus").textContent="Updated "+new Date().toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"});
    el("adminPanel").hidden=false;
  }catch{ if(ticket===adminTicket)clearAdmin(); }
}
window.addEventListener("visit",({detail})=>{
  tab=detail;
  regionTicket++;
  stop();clearAdmin();
  if(tab==="watch"){
    for(const id of ["watchFind347","watchPace347","watchType347"])el(id).value="";
    const k=window.spectatorKey113;
    delete window.spectatorKey113;
    pageIndex=0;
    openBoard(/^[0-9a-f]{64}$/.test(k)?k:null);
  }
  if(tab==="account"){region();admin();}
});
window.addEventListener("identityChanged",()=>{regionTicket++;clearAdmin();if(tab==="account"){region();admin();}});
document.addEventListener("visibilitychange",()=>{
  if(document.hidden){stop();clearAdmin();}
  else if(tab==="watch")poll();
  else if(tab==="account")admin();
});
window.addEventListener("pagehide",()=>{stop();clearAdmin();});
if(!el("account").classList.contains("hidden")){tab="account";admin();}

// Only fetch flags for public names already shown in the current view.
window.academyFlags = async handles => {
  if(!handles.length)return {};
  try {return await rpc("academy_flags",{handles:handles.slice(0,50)});} catch {return {};}
};
window.academyFlag = flag;
const picker=el("playerRegion"), save=el("saveRegion");
function populateRegions(){
  if(picker.options.length>1)return;
  const options=document.createDocumentFragment();
  for(const code of [...codes].sort((a,b)=>(labels?.of(a)||a).localeCompare(labels?.of(b)||b))){
    options.append(new Option(country(code),code));
  }
  picker.append(options);
}
function regionIcon() { el("regionFlag80").replaceChildren(flag(picker.value)); }
picker.onchange=regionIcon;
let regionTicket=0;
async function region(write=false){
  if(tab!=="account"||!el("account").isConnected||!signedIn())return;
  populateRegions();
  const ticket=++regionTicket, selection=write?picker.value:null;
  picker.disabled=save.disabled=true;
  if(!write){picker.value="";regionIcon();el("regionStatus").textContent="";}
  try{
    const token=await access();
    if(!token||ticket!==regionTicket)return;
    const result=await rpc("academy_region",{selection},token);
    if(ticket!==regionTicket)return;
    picker.value=result.code||"";regionIcon();
    el("regionStatus").textContent=write?(result.code?"Flag saved.":"Flag removed."):"";
  }catch{
    if(ticket===regionTicket)el("regionStatus").textContent="Could not confirm your flag. Try again.";
  }finally{
    if(ticket===regionTicket)picker.disabled=save.disabled=false;
  }
}
save.onclick=()=>region(true);


if(tab==="account")region();

export {rpc,renderBoard,flag};

window.addEventListener('learningVerified',()=>{if(tab==='account')admin()});
