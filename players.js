import {outcomeChart} from "./opponent88.js?v=123";
import {showCard} from "./custom82.js?v=124";
import {Chess} from "./assets/chess.mjs";
import {rpc,renderBoard,flag} from "./gallery.js?v=123";
import {mountProfile124} from "./profiles124.js?v=170";

const el=id=>(globalThis.academyViews ?? document).getElementById(id);
const status=message=>{el("playersStatus").textContent=message};
const result={W:"Win",D:"Draw",L:"Loss"};
const clock=g=>(g.rated?"Rated":"Casual")+" · "+(g.seconds>=86400?g.seconds/86400+" d/move":g.seconds/60+" min + "+g.inc+" sec");
function player(el,code) {
  el.dataset.handle131=el.textContent.replace(/^vs /,"");
  const icon=flag(code);
  if (icon) el.prepend(icon);
}
function add(parent,tag,text,cls=""){
  const n=document.createElement(tag);
  n.className=cls;
  n.textContent=text;
  parent.append(n);
  return n;
}
function button(root,label,fn,cls=""){
  const b=add(root,"button",label,cls);
  b.type="button";
  b.onclick=fn;
  return b;
}
let active=false,serial=0,query="",handle=null,mode="all",directoryPage=0,historyPage=0;
let replay=null, origin=null, linked=null;
const content=el("playerContent"),pages=el("playerPages"),archive=el("gameArchive");
function paginate(index,more){
  pages.hidden=!more && !index;
  el("playersPrev").disabled=!index;
  el("playersNext").disabled=!more;
  el("playerPage").textContent="Page "+(index+1);
}
function choose(name){
  handle=name;
  historyPage=0;
  mode="all";
  load();
}
function directory(data){
  const rows=data.players;
  status(rows.length ? "Select a player to see their record and games. Sorted by Elo." :
    query?"No players found. Try a shorter name.":"No players to display.");
  const grid=add(content,"div","","playerDirectory");
  for(const p of rows.slice(0,12)){
    const card=button(grid,"",()=>choose(p.handle),"playerTile");
    player(add(card,"strong",p.handle),p.code);
    add(card,"span",p.rating+" Elo");
    add(card,"small","Stats & games →");
  }
  paginate(directoryPage,rows.length>12);
}
function profile(p){
  button(content,"← Player directory",()=>choose(null));
  if(p.missing){status("This player could not be found.");return;}
  status("Public record · Joined "+p.joined);
  const head=add(content,"div","","panel playerSummary");
  player(add(head,"h2",p.handle),p.region);
  const mine=showCard(head,p.handle);
  add(head,"strong",p.rating+" Elo · Overall","overall124");
  window.dispatchEvent(new CustomEvent("friendProfile66",{detail:{handle:p.handle,head}}));
  const filters=add(head,"div","","controls");
  for(const [id,label] of [["all","All games"],["rated","Rated"],["casual","Casual"]]){
    const b=button(filters,label,()=>{mode=id;historyPage=0;load();});
    b.setAttribute("aria-pressed",String(mode===id));
  }
  mountProfile124(head,p,mine,outcomeChart(p),rpc,historyPage);
  add(content,"h3","Game history");
  if(!p.recent.length)add(content,"p","No completed games in this category.");
  for(const g of p.recent){
    const row=add(content,"article","","panel archiveRow");
    const details=add(row,"div","");
    const localTime = g.stamp ? new Date(g.stamp).toLocaleString(undefined,{month:"short",day:"numeric",year:"numeric",hour:"numeric",minute:"2-digit"}) : g.date;
    add(details,"small",localTime+" · "+clock(g));
    const opponent=g.opponent||"Guest";
    player(add(details,"strong",p.handle),p.region);
    if(g.opponent)player(button(details,"vs "+opponent,()=>choose(g.opponent),"opponentLink"),g.region);
    else add(details,"strong","vs Guest");
    const delta=g.rated && Number.isFinite(g.change)?" · "+(g.change>0?"+":"")+g.change+" Elo":"";
    add(details,"span",(g.white?"White":"Black")+" · "+g.reason+delta);
    add(row,"strong",result[g.outcome],"outcome"+g.outcome);
    const b=button(row,g.moves.length?"Replay":"No moves",()=>startReplay(p,g,b));
    b.disabled=!g.moves.length;
    b.setAttribute("aria-label",b.textContent+" against "+opponent+" on "+localTime);
  }
  paginate(historyPage,10*(historyPage+1)<p.games);
}
async function load(){
  const ticket=++serial;
  replay=null;
  origin=null;
  archive.hidden=pages.hidden=true;
  content.hidden=false;
  content.replaceChildren();
  status("Loading players…");
  if(handle){
    const loading=add(content,"div","","panel waitProfile124");
    loading.setAttribute("aria-hidden","true");
    for(let i=0;i<3;i++)add(loading,"span","");
  }
  try{
    const data=await rpc("academy_players",{search_name:query,exact_name:handle,
      page_no:handle?historyPage:directoryPage,game_mode:mode});
    if(!active||ticket!==serial)return;
    content.replaceChildren();
    if(handle)profile(data);else directory(data);
  }catch{
    if(!active||ticket!==serial)return;
    content.replaceChildren();
    status("Player records unavailable. Check your connection.");
    button(content,"Retry",load);
  }
}
function startReplay(p,g,source){
  const white=g.white?p.handle:g.opponent||"Guest", black=g.white?g.opponent||"Guest":p.handle;
  const chess=new Chess(),moves=[],positions=[chess.fen()];
  try{
    for(const u of g.moves){
      moves.push(chess.move(u));
      positions.push(chess.fen());
    }
  }catch{status("This game has an unreadable move. Choose another game.");return;}
  chess.header("White",white,"Black",black,"Result",g.result,"Event",g.rated?"Academy rated":"Academy casual",
    "Date",g.date.replaceAll("-","."),"TimeControl",g.seconds>=86400?"1/"+g.seconds:g.seconds+"+"+g.inc);
  replay={moves,positions,flipped:!g.white,buttons:[],pgn:chess.pgn(),index:0,paged:!pages.hidden};
  origin=source;
  content.hidden=pages.hidden=true;
  archive.hidden=false;
  el("archiveTitle").textContent=white+" vs "+black;
  el("archiveResult").textContent=g.result+" · "+g.reason+" · "+clock(g);
  const list=el("archiveMoves");
  list.replaceChildren();
  moves.forEach((m,i)=>{
    if(!(i%2))add(list,"span",1+i/2+".");
    const b=button(list,m.san,()=>seek(i+1));
    b.setAttribute("aria-label","Move "+(1+Math.floor(i/2))+" "+(i%2?"Black ":"White ")+m.san);
    replay.buttons.push(b);
  });
  el("archiveReview").hidden=moves.length>240;
  el("archiveTitle").focus();
  archive.scrollIntoView({block:"start"});
  seek(0);
}
function seek(index){
  const r=replay;
  if(!r||index<0||index>r.moves.length)return;
  r.buttons[r.index-1]?.removeAttribute("aria-current");
  r.index=index;
  const board=new Chess(r.positions[index]),last=r.moves[index-1];
  renderBoard(el("archiveBoard"),board,last,r.flipped,"Replay board");
  const current=r.buttons[index-1],list=el("archiveMoves");
  if(current){
    current.setAttribute("aria-current","step");
    list.scrollTop=Math.max(0,current.offsetTop-list.clientHeight/2);
  }else list.scrollTop=0;
  el("archiveStart").disabled=el("archivePrev").disabled=index===0;
  el("archiveNext").disabled=el("archiveEnd").disabled=index===r.moves.length;
  el("archiveTurn").textContent=(last?"Ply "+index+" of "+r.moves.length+" · "+last.san:"Starting position")+
    (index===r.moves.length?" · Game over":board.turn()==="w"?" · White to move":" · Black to move");
}
el("archiveStart").onclick=()=>seek(0);
el("archivePrev").onclick=()=>seek(replay.index-1);
el("archiveNext").onclick=()=>seek(replay.index+1);
el("archiveEnd").onclick=()=>seek(replay.moves.length);
el("flipArchive").onclick=()=>{replay.flipped=!replay.flipped;seek(replay.index);};
el("closeArchive").onclick=()=>{
  archive.hidden=true;
  pages.hidden=!replay.paged;
  content.hidden=false;
  replay=null;
  origin?.focus();
};
el("archiveReview").onclick=()=>{
  const box=el("reviewPGN");
  if(box.value.trim() && box.value!==replay.pgn && !confirm("Replace the current game in Game Review?"))return;
  box.value=replay.pgn;
  page("gameReview");
};
el("playerSearch").onsubmit=e=>{
  e.preventDefault();
  query=el("playerQuery").value.trim();
  directoryPage=0;
  choose(null);
};
el("allPlayers").onclick=()=>{
  el("playerQuery").value=query="";
  directoryPage=0;
  choose(null);
};
function changePage(delta){
  if(handle)historyPage+=delta;else directoryPage+=delta;
  load();
  el("playerSearch").scrollIntoView({block:"nearest"});
}
el("playersNext").onclick=()=>changePage(1);
el("playersPrev").onclick=()=>changePage(-1);
window.openAcademyPlayer=name=>{
  if(window.inMatch)return;
  linked=name;
  page("players");
};
window.addEventListener("visit",({detail})=>{
  active=detail==="players";
  if(!active){serial++;content.replaceChildren();return;}
  choose(linked);
  linked=null;
});
window.addEventListener("identityChanged",()=>{
  // Never retain a private analysis or rating series across accounts.
  serial++;
  content.replaceChildren();
  archive.hidden=pages.hidden=true;
  handle=linked=replay=origin=null;
  if(active)choose(null);
});
window.addEventListener("rewardsChanged115",({detail})=>{
  if(!active||!handle||detail?.handle!==handle)return;
  const area=content.querySelector(".playerSummary h2");
  const face=area?.querySelector(".portrait82");
  if(!face)return;
  if(!detail.frame)delete face.dataset.frame115;
  // The Rewards listener updates its session snapshot in the same event.
  queueMicrotask(()=>{
    if(area.isConnected)window.dispatchEvent(new CustomEvent("look115",{detail:{handle,area,face}}));
  });
});
