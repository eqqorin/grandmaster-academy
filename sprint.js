import {Chess} from "./assets/chess.mjs";
import {rpc,flag} from "./gallery.js?v=80";
import {access} from "./account.js?v=cloud61";

const el=id=>document.getElementById(id);
const start=el("sprintStart"), status=el("sprintStatus"), panel=el("sprintPlay"),
  board=el("sprintBoard"), period=el("sprintPeriod"), refresh=el("sprintRefresh");
const frames=["","Gold","Silver","Bronze"];
const seconds=ms=>(ms/1000).toFixed(3)+"s";
const verdict={miss:"Missed",solved:"Solved",expired:"Time expired",review:"Held for review",open:"In progress"};
let active=false, epoch=0, ticket=0, timer, round=null, eventDay, slot, actions=[], busy=false;
function add(parent,tag,text,cls=""){
  const n=document.createElement(tag);
  n.className=cls;
  n.textContent=text;
  parent.append(n);
  return n;
}
function medal(root,rank){
  if(!frames[rank])return;
  root.dataset.podium=String(rank);
  add(root,"small","♛ "+frames[rank]+" sprint frame","sprintMedal");
}
function summary(r){
  return "#"+r.place+" · "+r.solves+" solved · "+seconds(r.average)+" avg · "+r.percentile+" percentile";
}
function standings(data){
  const mine=el("sprintMine"), list=el("sprintLeaders");
  mine.replaceChildren();list.replaceChildren();
  delete mine.dataset.podium;
  add(mine,"strong",data.mine?"Your rank "+summary(data.mine):data.account?"No ranked solves this period.":"Sign in to see your rank.");
  medal(mine,data.medal);
  el("sprintCount").textContent=data.entrants?"Top "+data.leaders.length+" of "+data.entrants+" ranked players":"No verified solves yet.";
  for(const row of data.leaders){
    const card=add(list,"button","","sprintRow");
    card.onclick=()=>window.openAcademyPlayer(row.handle);
    if(row.mine)card.classList.add("sprintSelf");
    add(card,"strong","#"+row.place+"  ").append(flag(row.code),row.handle+(row.mine?" · You":""));
    add(card,"span",row.solves+" solved · "+seconds(row.average)+" avg");
    medal(card,row.medal);
  }
}
function overview(data,message){
  eventDay=data.day;
  actions=data.attempts;
  el("sprintDay").textContent="Daily five · "+eventDay+" UTC";
  const track=el("sprintTrack");
  track.replaceChildren();
  for(let n=1;n<=5;n++){
    const a=actions.find(x=>x.slot===n);
    const cell=add(track,"div","","sprintCell");
    add(cell,"small","No. "+n);
    add(cell,"span",!a?"—":a.status==="solved"?seconds(a.elapsed):verdict[a.status]);
    if(a)cell.dataset.result=a.status;
  }
  const opened=actions.find(a=>a.status==="open");
  slot=opened?.slot??actions.length+1;
  start.hidden=false;
  start.disabled=false;
  start.onclick=()=>play(null);
  if(!data.ready){
    start.hidden=true;status.textContent="Today's positions are not ready. Check back shortly.";
  } else if(!data.account||!data.named){
    status.textContent="A verified account and public player name are required for ranked puzzles.";
    start.textContent=data.account?"Choose player name":"Sign in";
    start.onclick=()=>page(data.account?"online":"account");
  } else if(slot>5){
    start.hidden=true;
    status.textContent=(message||"")+" Daily set finished. Return at midnight UTC.";
  } else {
    status.textContent=message||(opened?"Clock running. Resume the same position.":"Start when ready. Your first legal move is final.");
    start.textContent=(opened?"Resume":"Start")+" puzzle "+slot+" of 5";
  }
}
function closeRound(){
  clearInterval(timer);
  round=null;
  panel.hidden=true;
  board.replaceChildren();
  busy=false;
  refresh.disabled=false;
  period.disabled=false;
}
async function load(message=""){
  if(!active)return;
  const id=++ticket, current=epoch;
  const body={span:period.value};
  if(!round){start.disabled=true;status.textContent=message||"Loading standings…";}
  try{
    const token=await access();
    if(id!==ticket||current!==epoch)return;
    const data=await rpc("sprint_board",body,token);
    if(id!==ticket||current!==epoch||!active)return;
    standings(data);
    if(!round&&!busy)overview(data,message);
  }catch{
    if(current===epoch&&id===ticket&&!round)status.textContent="Could not refresh results. Check your connection and refresh.";
  }
}
function select(square){
  if(!round||busy)return;
  if(performance.now()>=round.until){tick();return;}
  const {game}=round;
  if(game.get(square)?.color===game.turn()){
    round.from=square;
    const moves=game.moves({square,verbose:true});
    for(const b of board.children){
      b.classList.toggle("selected",b.dataset.square===square);
      b.classList.toggle("legal",moves.some(m=>m.to===b.dataset.square));
    }
    el("sprintPrompt").textContent="Choose a marked destination. Your move will be submitted.";
    return;
  }
  if(!round.from)return;
  const move=game.moves({square:round.from,verbose:true}).find(m=>m.to===square);
  if(move)play(move.lan);
}
function tick(){
  if(!round||busy)return;
  const left=Math.max(0,round.until-performance.now());
  const time=el("sprintClock");
  time.textContent="0:"+String(Math.ceil(left/1000)).padStart(2,"0");
  time.dataset.urgent=String(left<=5000);
  if(!left)play(null);
}
function showPosition(data){
  const game=new Chess(data.fen), black=game.turn()==="b";
  round={game,until:performance.now()+data.remaining,from:null};
  start.hidden=true;
  panel.hidden=false;
  status.textContent="Puzzle "+slot+" of 5 · Checkmate in one";
  el("sprintTurn").textContent=black?"Black to move":"White to move";
  el("sprintPrompt").textContent="Select a piece. The first legal move counts.";
  board.replaceChildren();
  for(let i=0;i<64;i++){
    const j=black?63-i:i,f=j%8,r=j>>3,s="abcdefgh"[f]+(8-r),p=game.get(s);
    const ix=p?"kqrbnp".indexOf(p.type):-1;
    const b=add(board,"button",p?(p.color==="w"?"♔♕♖♗♘♙":"♚♛♜♝♞♟")[ix]:"",
      "sq "+((r+f)%2?"dark":"light")+(p?.color==="w"?" white":" black"));
    b.dataset.square=s;
    b.setAttribute("aria-label",s+(p?(p.color==="w"?" White ":" Black ")+["king","queen","rook","bishop","knight","pawn"][ix]:" empty"));
    b.onclick=()=>select(s);
    add(b,"span",s,"coord");
  }
  clearInterval(timer);
  timer=setInterval(tick,100);
  tick();
  panel.scrollIntoView({block:"nearest"});
}
async function play(move){
  if(!active||busy||!eventDay||slot>5)return;
  const current=epoch;
  ticket++;
  clearInterval(timer);
  busy=true;
  refresh.disabled=period.disabled=start.disabled=true;
  status.textContent=move?"Checking move…":"Checking the server clock…";
  try{
    const token=await access();
    if(!token)throw Error("Sign in");
    if(current!==epoch)return;
    const data=await rpc("sprint_play",{event_date:eventDay,puzzle_no:slot,played:move},token);
    if(current!==epoch)return;
    busy=false;
    if(data.status==="open"){window.academySound?.play("move");showPosition(data);return;}
    if(data.status==="solved" || data.status==="miss") window.academySound?.play(data.status==="solved"?"win":"incorrect");
    closeRound();
    await load(verdict[data.status]+" · "+seconds(data.elapsed)+".");
  }catch{
    if(current!==epoch)return;
    closeRound();
    start.hidden=true;
    status.textContent="Result unconfirmed. Refresh results to check the server before continuing.";
  }
}
function reset(){
  epoch++;ticket++;
  closeRound();
  eventDay=null;
  el("sprintMine").replaceChildren();
  el("sprintTrack").replaceChildren();
  el("sprintLeaders").replaceChildren();
  if(active)load();
}
window.addEventListener("visit",e=>{
  active=e.detail==="sprint";
  reset();
});
window.addEventListener("identityChanged",reset);
window.addEventListener("online",()=>{if(active&&!busy&&!round)load();});
document.addEventListener("visibilitychange",()=>{
  if(!document.hidden&&active&&!busy){if(round)play(null);else load();}
});
period.onchange=()=>load();
refresh.onclick=()=>load();
window.addEventListener("sprintProfile",async({detail:{root,handle}})=>{
  try{
    const data=await rpc("sprint_board",{span:"all",lookup_name:handle});
    if(!root.isConnected)return;
    if(data.profile)add(root,"p","Royal Sprint · "+summary(data.profile));
    medal(root,data.profileMedal);
  }catch{} // Keep multiplayer records available independently.
});
