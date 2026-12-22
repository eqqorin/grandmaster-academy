import { access, signedIn } from "./account.js?v=122";
import { project, publishable } from "./config.js?v=warm1";
import { puzzles } from "./library-data.js?v=76";
import { Chess } from "./assets/chess.mjs";

const modal=document.querySelector("#yt106"), body=modal.querySelector("article");
// appearance.js observes boards at startup. Keep this board across dialog views
// so the same observer paints the player's chosen set and edge coordinates.
const grid=modal.querySelector(".yt-board");
const link=new URL("?go=sprint",location.href).href;
const pieceTypes="kqrbnp", names=["king","queen","rook","bishop","knight","pawn"];
let version=0, tick, state, bank, loading=false;
function add(parent,tag,text="",cls=""){
  const el=document.createElement(tag);
  el.className=cls;
  el.textContent=text;
  parent.append(el);
  return el;
}
function button(parent,label,click,cls=""){
  const b=add(parent,"button",label,cls);
  b.type="button";
  b.onclick=click;
  return b;
}
function clear(){
  version++;
  clearInterval(tick);
  body.replaceChildren();
  modal.scrollTop=0;
}
function note(msg){
  const p=add(body,"p",msg);
  p.setAttribute("role","status");
  return p;
}
const seconds=n=>(n/1000).toFixed(3)+"s";
const action=()=>add(body,"div","","yt-actions");
function failure(message){
  clear();
  note(message);
  button(body,"Reload standings",()=>request());
}
async function request(op="list",data={},focus=0){
  if(loading||!modal.open)return;
  loading=true;
  const id=version;
  const started=performance.now();
  body.setAttribute("aria-busy","true");
  const controller=new AbortController();
  pending=controller;
  const timeout=setTimeout(()=>controller.abort(),10000);
  try{
    const token=await access();
    if(!token)throw Error();
    const response=await fetch(project+"/rest/v1/rpc/youtube106",{
      method:"POST",headers:{apikey:publishable,Authorization:"Bearer "+token,"Content-Type":"application/json"},
      body:JSON.stringify({op,payload:{day:state?.day,...data}}),signal:controller.signal
    });
    if(!response.ok)throw Error();
    const next=await response.json();
    if(id!==version||!modal.open)return;
    state=next;
    if(!next.previous)showFeed(next);
    const now=performance.now(), latency=(now-started)/2;
    for(const c of state.cards)if(c.state==="playing")c.until=now+c.remaining-latency;
    const card=state.cards.find(c=>c.slot===focus);
    if(card?.state==="playing")play(card);
    else if(card&&card.state!=='ready')review(card);
    else list();
  }catch{
    if(id===version&&modal.open)failure(op==="post"?
      "Could not confirm that post. Reload before trying again. Each puzzle and slot can be used once today.":
      "Unable to sync. Check your connection and reload. A started timer keeps running.");
  }finally{
    clearTimeout(timeout);
    if(modal.open && controller===pending)unlock();
  }
}
let pending;
function unlock(){
  pending=null;
  loading=false;
  body.removeAttribute("aria-busy");
}
let feedVersion=0, lastFeed=0, returnURL="";
const feeds=document.querySelectorAll(".ytFeed108");
function showFeed(data){
  ++feedVersion;
  lastFeed=Date.now();
  for(const feed of feeds){
    feed.replaceChildren();
    if(!data?.cards.length){
      button(feed,!signedIn()?"Sign in to compete":!data?"Open challenges":data.owner?"Post today’s puzzles":"No puzzles posted today",()=>open());
      continue;
    }
    for(const card of data.cards){
      const b=button(feed,"",()=>open(card.slot,data.day,card.state));
      add(b,"strong","Puzzle "+card.slot);
      add(b,"span",data.owner?"Published · Preview":status(card));
      b.dataset.state=card.state;
    }
  }
}
async function refreshFeed(force=false){
  if(modal.open||window.inMatch||document.hidden||(!force&&Date.now()-lastFeed<30000))return;
  if(!signedIn()){showFeed(null);return;}
  const ticket=++feedVersion;
  try{
    const token=await access();
    if(!token||ticket!==feedVersion)return;
    const res=await fetch(project+"/rest/v1/rpc/youtube106",{
      method:"POST",headers:{apikey:publishable,Authorization:"Bearer "+token,"Content-Type":"application/json"},
      body:JSON.stringify({op:"list"}),signal:AbortSignal.timeout(10000),cache:"no-store"
    });
    if(!res.ok)throw Error();
    const data=await res.json();
    if(ticket===feedVersion)showFeed(data);
  }catch{if(ticket===feedVersion)showFeed(null);}
}
function open(slot=0,day="",mode=""){
  if(window.inMatch||modal.open)return;
  if(!signedIn()){location.assign(link);return;}
  returnURL=location.href===link?location.pathname:location.href;
  history.replaceState(null,"",link);
  clear();
  shufflePicks();
  modal.showModal();
  note("Loading today’s challenges…");
  if(mode==="ready"||mode==="playing")request("start",{slot,day},slot);
  else request("list",{},slot);
}
modal.querySelector("header button").onclick=()=>modal.close();
modal.addEventListener("close",()=>{
  pending?.abort();
  unlock();
  clear();
  if(returnURL&&location.href===link)history.replaceState(null,"",returnURL);
  refreshFeed(true);
});
document.querySelectorAll("[data-youtube106]").forEach(b=>b.onclick=()=>open());
const linked=["sprint","youtube"].includes(new URLSearchParams(location.search).get("go"));
window.addEventListener("academyReady",()=>linked?open():refreshFeed(true),{once:true});
window.addEventListener("visit",({detail})=>{
  if(detail==="home"||detail==="lab")refreshFeed();
});
window.addEventListener("focus",()=>refreshFeed());
window.addEventListener("online",()=>refreshFeed(true));
setInterval(()=>{
  if(["home","lab"].some(id=>!document.getElementById(id)?.classList.contains("hidden")))refreshFeed();
},60000);
window.addEventListener("identityChanged",()=>{modal.close();showFeed(null);});

const status=c=>({ready:"Start · 30s",playing:"Resume",missed:"Missed",expired:"Time up",
  closed:"Closed",solved:seconds(c.ms),preview:"Published · Preview"})[c.state];
// Suggestions are ephemeral. Only an explicit press of Publish writes a slot.
const suggestions=new Map();
let lastPositions=new Set();
const positionKey=fen=>fen.split(" ",4).join(" ");
const usedToday=([id,fen])=>state.cards.some(c=>c.id===id || c.fen && positionKey(c.fen)===positionKey(fen));
const themeName=t=>t.replace(/([A-Z0-9])/g," $1").replace(/^./,c=>c.toUpperCase());
function shufflePicks(){
  lastPositions=new Set([...suggestions.values()].map(p=>positionKey(p[1])));
  suggestions.clear();
}
function unambiguous(puzzle){
  // The ranked scorer accepts only one line. Avoid multiple mating finishes.
  const [,fen,moves]=puzzle;
  if(!moves?.length||moves.length%2===0)return false;
  try{
    const before=position(fen,moves.slice(0,-1));
    return before.moves().filter(m=>m.endsWith("#")).length<=1;
  }catch{return false;}
}
function nextPick(options,taken){
  while(options.length){
    const i=Math.floor(Math.random()*options.length);
    const candidate=options[i];
    options[i]=options[options.length-1];
    options.pop();
    const key=positionKey(candidate[1]);
    if(!taken.has(key)&&!lastPositions.has(key)&&unambiguous(candidate))return candidate;
  }
}
function publishButton(root,slot,puzzle){
  const id=puzzle[0],day=state.day;
  const send=button(root,"Publish puzzle "+slot,()=>{
    if(loading||!send.isConnected||!state.owner||state.previous||day!==state.day||
       state.cards.some(c=>c.slot===slot)||usedToday(puzzle))return;
    send.disabled=true;
    send.textContent="Publishing…";
    request("post",{id,slot});
  },"yt-gold");
  send.dataset.publish114=String(slot);
}
function previewPick(slot,puzzle){
  clear();
  const nav=action();
  button(nav,"Back to picks",list);
  add(nav,"strong","Puzzle "+slot+" · "+puzzle[0]);
  add(body,"p",themeName(puzzle[4])+" · "+puzzle[3]+" rating");
  playback(body,puzzle[1],puzzle[2]);
  note("Publishing locks this slot until midnight Pacific.");
  publishButton(body,slot,puzzle);
}
async function ownerPicks(root){
  const ticket=version,slots=[1,2,3].filter(slot=>!state.cards.some(c=>c.slot===slot));
  root.setAttribute("aria-label","Random puzzle suggestions");
  root.setAttribute("aria-busy","true");
  root.textContent="Choosing puzzles…";
  try{
    bank??=await puzzles();
    if(ticket!==version||!root.isConnected)return;
    for(const [slot,p] of suggestions)if(!slots.includes(slot)||usedToday(p))suggestions.delete(slot);
    const taken=new Set([...suggestions.values()].map(p=>positionKey(p[1])));
    const options=bank.filter(p=>!usedToday(p));
    for(const slot of slots){
      if(suggestions.has(slot))continue;
      const pick=nextPick(options,taken);
      if(!pick)throw Error();
      suggestions.set(slot,pick);
      taken.add(positionKey(pick[1]));
    }
    root.replaceChildren();
    const bar=add(root,"div","","yt-actions");
    add(bar,"strong","Random picks");
    button(bar,"Shuffle picks",()=>{if(!loading){shufflePicks();ownerPicks(root);}});
    add(root,"p","Preview any pick or publish it now. Published slots stay locked until midnight Pacific.");
    for(const slot of slots){
      const puzzle=suggestions.get(slot);
      const row=add(root,"div","","yt-pick114");
      row.dataset.id=puzzle[0];
      const preview=button(row,"",()=>previewPick(slot,puzzle),"yt-look114");
      preview.setAttribute("aria-label","Preview puzzle "+slot+" · "+puzzle[0]);
      add(preview,"strong",themeName(puzzle[4]));
      add(preview,"small","Preview · "+puzzle[3]+" Elo");
      publishButton(row,slot,puzzle);
    }
  }catch{
    if(ticket!==version||!root.isConnected)return;
    root.textContent="Couldn’t load suggestions. ";
    button(root,"Try again",()=>ownerPicks(root));
  }finally{root.removeAttribute("aria-busy");}
}
function list(){
  clear();
  const {day,owner,previous,cards,leaders}=state;
  const bar=action();
  add(bar,"strong",(previous?"Yesterday":"Today")+" · "+day);
  button(bar,previous?"Today":"Yesterday",()=>request(previous?"list":"yesterday"));
  if(owner&&!previous&&cards.length<3)ownerPicks(add(body,"section","","yt-picks114"));
  else add(body,"p","30 seconds each. One attempt per puzzle. A wrong move ends the attempt. Most solved wins, then fastest combined time on solved puzzles. Resets at midnight Pacific.");
  if(!cards.length&&(!owner||previous))note(previous?"No puzzles were posted.":"No puzzles yet today. Check back later for the next sprint.");
  for(const c of cards){
    const row=add(body,"div","","yt-row");
    add(row,"strong","Puzzle "+c.slot+(owner?" · "+c.id:""));
    const live=c.state==="playing"||c.state==="ready";
    button(row,status(c),()=>live?request("start",{slot:c.slot},c.slot):review(c),live?"yt-gold":"");
  }
  if(owner&&!previous){
    if(cards.length===3)note("Published on Home and in Puzzles. Your previews do not count toward scores.");
    const bar=action();
    if(cards.length<3)button(bar,"Pick a puzzle manually",picker);
    else add(bar,"small","All three puzzles published.");
    button(bar,"Copy challenge link",async e=>{
      const b=e.currentTarget;
      try{await navigator.clipboard.writeText(link);b.textContent="Copied";}
      catch{add(bar,"small",link);}
    });
  }
  const solved=cards.filter(c=>c.state==="solved");
  if(solved.length&&!owner){
    const total=solved.reduce((n,c)=>n+c.ms,0);
    button(action(),"Share score",async()=>{
      const {shareCard}=await import("./training.js?v=123");
      shareCard(solved.length+" of "+cards.length+" solved","Daily Sprint · "+seconds(total)+" · "+day,link,body);
    });
  }
  const title=action();
  add(title,"h3","Leaderboard");
  button(title,"Refresh",()=>request(previous?"yesterday":"list"));
  if(!leaders.length){note("No solves yet.");return;}
  const table=add(body,"table");
  const head=add(table,"thead"), tr=add(head,"tr");
  for(const s of ["#","Player","Solved","Time"])add(tr,"th",s);
  const rows=add(table,"tbody");
  for(const p of leaders){
    const row=add(rows,"tr","",p.mine?"yt-me":"");
    for(const s of [p.place,p.handle+(p.mine?" (you)":""),p.solved,seconds(p.total)])add(row,"td",s);
  }
}
function board(parent,game,black,tap,from=""){
  parent.replaceChildren();
  const choices=from?game.moves({square:from,verbose:true}):[];
  const last=game.history({verbose:true}).at(-1);
  for(let i=0;i<64;i++){
    const j=black?63-i:i, file=j%8, rank=8-Math.floor(j/8);
    const sq="abcdefgh"[file]+rank, piece=game.get(sq);
    const type=piece?pieceTypes.indexOf(piece.type):-1;
    const glyph=piece?(piece.color==="w"?"♔♕♖♗♘♙":"♚♛♜♝♞♟")[type]:"";
    const color=piece?.color==="w"?"white":"black";
    const shade=(file+rank)%2?"dark":"light";
    const tile=add(parent,tap?"button":"div",glyph,"yt-tile sq "+shade+" "+color);
    tile.dataset.square=sq;
    if(tap){tile.type="button";tile.onclick=()=>tap(sq,choices);}
    if(last?.from===sq||last?.to===sq)tile.classList.add("last");
    if(sq===from)tile.classList.add("selected");
    if(choices.some(m=>m.to===sq))tile.classList.add("legal");
    tile.setAttribute("aria-label",sq+(piece?(piece.color==="w"?" white ":" black ")+names[type]:" empty"));
    add(tile,"span",sq,"coord");
  }
}
function position(fen,moves){
  const game=new Chess(fen);
  for(const m of moves)game.move({from:m.slice(0,2),to:m.slice(2,4),promotion:m[4]});
  return game;
}
const side=game=>game.turn()==="w"?"White to move":"Black to move";
function play(c){
  clear();
  const game=position(c.fen,c.moves);
  const bar=action();
  add(bar,"strong","#"+c.slot+" · "+side(game));
  const timer=add(bar,"time","","yt-time");
  const progress=add(body,"progress");
  progress.max=30000;
  body.append(grid);
  const controls=action();
  const message=note(c.moves.length?"Opponent replied. Your move.":"Tap a piece, then its destination.");
  let from="",sent=false;
  function submit(m){
    if(sent||loading||performance.now()>=c.until)return;
    sent=true;
    message.textContent="Checking move…";
    request("move",{slot:c.slot,ply:c.moves.length,uci:m.from+m.to+(m.promotion||"")},c.slot);
  }
  function tap(sq,choices){
    if(sent||loading)return;
    controls.replaceChildren();
    const moves=choices.filter(m=>m.to===sq);
    if(moves.length===1)return submit(moves[0]);
    if(moves.length){
      message.textContent="Choose a promotion.";
      for(const m of moves)button(controls,names[pieceTypes.indexOf(m.promotion)],()=>submit(m));
      return;
    }
    from=from!==sq&&game.get(sq)?.color===game.turn()?sq:"";
    board(grid,game,game.turn()==="b",tap,from);
  }
  board(grid,game,game.turn()==="b",tap);
  function update(){
    const left=Math.max(0,c.until-performance.now());
    timer.textContent=(Math.ceil(left/100)/10).toFixed(1)+"s";
    progress.value=left;
    timer.classList.toggle("yt-warn",left<=5000);
    if(!left&&!loading&&!sent){
      clearInterval(tick);
      request("list",{},c.slot);
    }
  }
  tick=setInterval(update,80);
  update();
}
function playback(root,fen,moves){
  const game=new Chess(fen), black=game.turn()==="b";
  const label=add(root,"strong",side(game));
  root.append(grid);
  const bar=add(root,"div","","yt-actions");
  let ply=0;
  const back=button(bar,"Previous",()=>draw(ply-1));
  const step=add(bar,"small");
  const next=button(bar,"Next move",()=>draw(ply+1));
  function draw(n){
    ply=n;
    const g=position(fen,moves.slice(0,n));
    label.textContent=g.isCheckmate()?"Checkmate":side(g);
    board(grid,g,black);
    step.textContent=(n?g.history().at(-1)+" · ":"")+n+"/"+moves.length;
    back.disabled=n===0;
    next.disabled=n===moves.length;
  }
  draw(0);
}
function review(c){
  clear();
  const bar=action();
  add(bar,"strong","Puzzle "+c.slot+" · "+(c.state==="solved"?"Solved in ":"")+status(c));
  button(bar,"Standings",list);
  if(c.state==="solved")button(bar,"Share result",async()=>{
    const {shareCard}=await import("./training.js?v=123");
    shareCard(seconds(c.ms),"Daily Sprint · Puzzle "+c.slot+" · "+state.day,link,body);
  });
  playback(body,c.fen,c.moves);
}
async function picker(){
  clear();
  const id=version;
  note("Opening the puzzle library…");
  try{bank??=await puzzles();}catch{return id===version&&failure("Library unavailable. Reconnect and try again.");}
  if(id!==version)return;
  clear();
  const filters=action();
  button(filters,"Back",list);
  function filter(name,options){
    const select=add(filters,"select");
    select.setAttribute("aria-label",name);
    for(const [key,label] of options)select.add(new Option(label,key));
    select.onchange=()=>show(0);
    return select;
  }
  const theme=filter("Theme",[["","All themes"],...[...new Set(bank.map(p=>p[4]))].map(t=>[t,t.replace(/([A-Z0-9])/g," $1")])]);
  const rating=filter("Puzzle rating",[["0","All ratings"],["1","Under 1000"],["2","1000–1599"],["3","1600+"]]);
  const search=add(body,"input");
  search.placeholder="Find by puzzle ID";
  search.setAttribute("aria-label",search.placeholder);
  search.oninput=()=>show(0);
  const preview=add(body,"div");
  function show(index){
    const results=bank.filter(([id,fen,line,r,t])=>!usedToday([id,fen])
      &&(!theme.value||theme.value===t)&&(!+rating.value||+rating.value===(r<1000?1:r<1600?2:3))
      &&id.toLowerCase().includes(search.value.trim().toLowerCase()));
    preview.replaceChildren();
    if(!results.length){add(preview,"p","No matching puzzles.");return;}
    index=(index+results.length)%results.length;
    const [id,fen,moves,r,t]=results[index];
    const nav=add(preview,"div","","yt-actions");
    button(nav,"‹ Prev",()=>show(index-1));
    add(nav,"small",(index+1)+" / "+results.length);
    button(nav,"Next ›",()=>show(index+1));
    button(nav,"Shuffle",()=>show(Math.floor(Math.random()*results.length)));
    add(preview,"p",id+" · "+r+" · "+t.replace(/([A-Z0-9])/g," $1"));
    playback(preview,fen,moves);
    const slot=[1,2,3].find(n=>!state.cards.some(c=>c.slot===n));
    button(preview,"Publish puzzle "+slot,()=>{
      if(confirm("Publish "+id+" as puzzle "+slot+" for "+state.day+" Pacific? It cannot be replaced today.")){
        request("post",{id,slot});
      }
    },"yt-gold");
  }
  const available=bank.filter(p=>!usedToday(p));
  const start=available.findIndex(p=>p[0]===suggestions.get([1,2,3].find(n=>!state.cards.some(c=>c.slot===n)))?.[0]);
  show(start<0?Math.floor(Math.random()*available.length):start);
}
