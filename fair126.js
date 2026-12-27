import {onDashboard} from "./bindings218.js";
import {rpc,renderBoard} from "./gallery.js?v=123";
import {signedIn} from "./account.js?v=220";
import {Chess} from "./assets/chess.mjs";
import {createFairReports} from "./fair-report186.js";

const currentEngine="stockfish-19.0.2-lite-single";
const engineLabel=id=>id===currentEngine?"Stockfish 19 Lite":id==="legacy"?"Stockfish 10 (previous)":"Earlier scan";
const el=id=>(globalThis.academyViews ?? document).getElementById(id);

const call=(op,payload={})=>rpc("academy_fair126",{op,payload});
function add(root,tag,text,cls){
  const n=document.createElement(tag);
  if(cls)n.className=cls;
  if(text!=null)n.textContent=text;
  if(tag==="button")n.type="button";
  root.append(n);
  return n;
}
function button(root,text,fn,cls){
  const control=add(root,"button",text,cls);
  control.onclick=fn;
  return control;
}

// The server derives both seats from this game and the current session.
// No free text, displayed handle, engine score or side is accepted.
const reported=createFairReports();
function reportState(control,id){
  const state=reported.state(id);
  control.disabled=state==="pending"||state==="sent";
  control.textContent=state==="pending"?"Sending report…":state==="sent"?"Report sent":
    state==="failed"?"Report unavailable · Retry":"Report for fair play";
  control.setAttribute("aria-busy",String(state==="pending"));
}
function updateReportControls(id){
  for(const control of (globalThis.academyViews ?? document).querySelectorAll("[data-fair126]"))
    if(control.dataset.fair126===id)reportState(control,id);
}
window.addEventListener("completed68",({detail:{game,actions}})=>{
  if(!signedIn()||!game.rated||!game.moves?.length||!["1-0","0-1","1/2-1/2"].includes(game.result))return;
  if(actions.querySelector("[data-fair126]"))return;
  const id=game.id, owner=window.academyLocalProfile;
  const control=button(actions,"Report for fair play",async()=>{
    if(owner!==window.academyLocalProfile||!signedIn()||window.inMatch||
      ["sent","pending"].includes(reported.state(id))||
       !confirm("Send this rated game for private fair-play review? An admin can see the game and move times. No automatic penalty will apply."))return;
    const ticket=reported.start(id);
    if(!ticket)return;
    updateReportControls(id);
    let saved=false;
    try{
      const result=await call("report",{id});
      saved=result?.ok===true;
    }catch{}
    if(owner!==window.academyLocalProfile||!signedIn())return;
    if(reported.finish(ticket,saved))updateReportControls(id);
  });
  control.dataset.fair126=id;
  reportState(control,id);
});

window.addEventListener("identityChanged",()=>reported.reset());
onDashboard(panel=>{
const dlg=el("fair126");
const reasons={
  whiteReport:"White reported",blackReport:"Black reported",pair:"Repeated matchup",
  whiteTiming:"White · Regular timing",blackTiming:"Black · Regular timing",
  whiteEngine:"White · Repeated engine matches",blackEngine:"Black · Repeated engine matches"
};
const date=new Intl.DateTimeFormat(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
const pace=ms=>(ms/1000).toFixed(2)+" s";
const limit=g=>g.seconds>=86400?g.seconds/86400+"d":(g.seconds/60)+"+"+g.inc;
const filters={all:"All rated games",pending:"Needs review",unscanned:"Not scanned",reviewed:"Reviewed"};
let view="all", page=0, generation=0, active, status, results, bar, stop;
const allowed=()=>dlg.open && !panel.hidden && panel.open && signedIn() && !window.inMatch;
function close(){
  generation++;
  active?.abort();active=null;
  if(dlg.open)dlg.close();
  dlg.replaceChildren();
}
window.addEventListener("identityChanged",close);
for(const event of ["liveStart","visit","pagehide"])window.addEventListener(event,close);
dlg.addEventListener("close",()=>{if(!dlg.open)close();});
new MutationObserver(()=>{if(dlg.open&&!allowed())close();})
  .observe(panel,{attributes:true,attributeFilter:["open","hidden"]});
function subtitle(root,label,text){
  const p=add(root,"p");
  add(p,"strong",label+" ");
  p.append(text);
}
function player(root,name,side,s){
  const col=add(root,"div");
  add(col,"small",side);
  add(col,"h4",name);
  if(s.reported)add(col,"b","Reported in this game","flag126");
  if(s.reports)subtitle(col,"Reporting opponents",s.reports+" in 30 days");
  if(s.samples)subtitle(col,"Move timing",pace(s.mean)+" average · "+pace(s.spread)+" SD · "+s.samples+" moves");
  if(s.regularGames)subtitle(col,"Regular timing",s.regularGames+" games in 30 days");
  if(s.scan){
    const a=s.scan;
    subtitle(col,engineLabel(s.engine),a.checked?a.matched+" of "+a.checked+" moves matched":"No comparable moves");
    if(a.critical)subtitle(col,"Clear choices",a.criticalMatched+" of "+a.critical+" matched");
    if(a.checked<6)add(col,"p","Too few choices for a reliable comparison.");
  }
  if(s.games>0)subtitle(col,"30 days · "+engineLabel(s.engine||currentEngine),s.matched+" of "+s.checked+" matched · "+s.hits+" of "+s.critical+" clear choices");
  if(!s.samples&&!s.scan&&!s.reports)add(col,"p","No timing sample or engine comparison.");
}
async function replay(box,g,control){
  const version=generation;
  control.disabled=true;
  try{
    const {moves}=await call("game",{id:g.id});
    if(!allowed()||version!==generation||!box.isConnected)return;
    if(!Array.isArray(moves)||moves.length!==g.plies)throw Error();
    const board=new Chess(),history=moves.map(u=>board.move(u));
    const wrap=add(box,"div",null,"replay126");
    const display=add(wrap,"div",null,"board fairBoard126");
    display.setAttribute("role","img");
    const info=add(wrap,"div"), label=add(info,"strong"), controls=add(info,"div",null,"actions126");
    const back=button(controls,"Previous",()=>show(index-1));
    const next=button(controls,"Next",()=>show(index+1));
    const pick=add(info,"select");
    pick.setAttribute("aria-label","Jump to move");
    add(pick,"option","Starting position").value=0;
    for(const [i,m] of history.entries())add(pick,"option",(1+Math.floor(i/2))+(i%2?"… ":". ")+m.san).value=i+1;
    let index=0;
    function show(n){
      index=n;pick.value=n;
      const m=history[n-1];
      label.textContent=m?"Ply "+n+" of "+moves.length+" · "+m.san:"Starting position";
      back.disabled=!n;next.disabled=n===moves.length;
      renderBoard(display,new Chess(m?.after),m,false,label.textContent);
    }
    pick.onchange=()=>show(Number(pick.value));
    show(moves.length);
    control.remove();
  }catch{
    control.disabled=false;control.textContent="Retry replay";
  }
}
function gameCard(root,g,openId){
  const item=add(root,"details",null,"game126");
  const summary=add(item,"summary");
  const intro=add(summary,"span");
  add(intro,"strong",g.white+" vs "+g.black);
  add(intro,"small",date.format(new Date(g.stamp))+" · "+limit(g)+" · "+g.result+" · "+g.reason);
  const tags=add(intro,"span",null,"tags126");
  if(g.reviewed)add(tags,"span","Reviewed");
  for(const flag of g.flags)add(tags,"span",reasons[flag]||"Review signal",g.reviewed?"":"flag126");
  if(!g.reviewed&&!g.flags.length)add(tags,"span",g.w.scan?"Scanned":g.unscanned?"Awaiting scan":"Short game");
  const detail=add(item,"div",null,"detail126");
  if(g.flags.includes("pair")){
    subtitle(detail,"Last 24 hours",g.meetings+" games together · "+g.early+" early resignations · "+
      g.abandoned+" early timeouts · "+(g.swing>0?"+":"")+g.swing+" net rating points for "+g.white);
  }
  const duo=add(detail,"div",null,"players126");
  player(duo,g.white,"White",g.w);player(duo,g.black,"Black",g.b);
  const actions=add(detail,"div",null,"actions126");
  if(g.plies)button(actions,"Replay game",e=>replay(detail,g,e.currentTarget));
  if(g.plies>=32&&g.plies<=600)button(actions,g.w.scan?"Recheck on this device":"Compare moves",()=>scan([g]));
  if(!g.reviewed)button(actions,"Mark reviewed",async e=>{
    if(!allowed()||active)return;
    const v=generation, control=e.currentTarget;
    control.disabled=true;
    try{
      if((await call("review",{id:g.id}))?.ok!==true)throw Error();
      if(v===generation)load("Marked reviewed. No penalty applied.");
    }catch{
      if(v===generation){status.textContent="Couldn’t save this review. Try again.";control.disabled=false;}
    }
  });
  if(g.id===openId)item.open=true;
}

function aggregate({checked,matched,critical,criticalMatched}){
  return {checked,matched,critical,criticalMatched};
}
async function scan(selected){
  if(active||!allowed())return;
  const v=++generation, controller=active=new AbortController(), signal=controller.signal;
  const current=()=>v===generation&&allowed();
  let count=0, failed=false;
  stop.hidden=false;bar.inert=results.inert=true;
  try{
    status.textContent="Preparing Stockfish 19 Lite…";
    const {analyze126}=await import("./fair-engine126.mjs?v=179");
    const rows=selected || (await call("dashboard",{filter:"unscanned",page:0})).games.slice(0,5);
    for(const g of rows){
      if(!current()||signal.aborted)break;
      const {moves}=await call("game",{id:g.id});
      if(!current()||signal.aborted)break;
      if(!Array.isArray(moves)||moves.length!==g.plies)throw Error();
      const scan=await analyze126(moves,{signal,onProgress:(done,total)=>{
        if(current())status.textContent="Game "+(count+1)+" of "+rows.length+" · "+g.white+" vs "+g.black+
          " · "+done+" of "+total+" positions";
      }});
      if(!current()||signal.aborted)break;
      if(scan.engine!==currentEngine)throw Error();
      const saved=await call("scan",{id:g.id,engine:scan.engine,depth:scan.depth,white:aggregate(scan.white),black:aggregate(scan.black)});
      if(saved?.ok!==true)throw Error();
      count++;
    }
  }catch{failed=!signal.aborted;}
  finally{
    if(active===controller)active=null;
    if(current()){
      stop.hidden=true;bar.inert=results.inert=false;
      const msg=failed?"Comparison incomplete. Refresh to retry. ":signal.aborted?"Comparison stopped. ":"";
      if(selected&&count&&view==="unscanned"){view="all";page=0;}
      load(msg+count+(count===1?" game scanned.":" games scanned."),selected?.[0].id);
    }
  }
}

function render(data,openId){
  bar.replaceChildren();results.replaceChildren();
  const stats=add(bar,"div",null,"counts126");
  for(const [name,n] of [["Rated games",data.total],["Need review",data.pending],["Puzzle patterns",data.puzzleCount]]){
    const stat=add(stats,"div");
    add(stat,"small",name);add(stat,"strong",n.toLocaleString());
  }
  const tools=add(bar,"div",null,"actions126");
  const filter=add(tools,"select");
  filter.setAttribute("aria-label","Filter rated games");
  for(const [key,label] of Object.entries(filters))add(filter,"option",label).value=key;
  filter.value=view;
  filter.onchange=()=>{view=filter.value;page=0;load();};
  button(tools,"Refresh",()=>load());
  if(data.unscanned)button(tools,"Scan "+Math.min(5,data.unscanned)+(data.unscanned===1?" game":" games"),()=>scan(null),"primary126");
  if(data.puzzleCount){
    const d=add(results,"details",null,"game126 puzzle126");
    add(d,"summary","Unusual puzzle pace · "+data.puzzleCount);
    const body=add(d,"div",null,"detail126");
    add(body,"p","Fast results across multiple days. Players may know these puzzles from practice or videos.");
    for(const row of data.puzzles){
      const entry=add(body,"div",null,"entry126");
      add(entry,"strong",row.handle+" · "+(row.kind==="rush"?"Ranked Tactics Trial":"Daily Sprint"));
      add(entry,"small",row.attempts+(row.kind==="rush"?" runs":" solves")+" over "+row.days+
        " days · "+pace(row.mean)+" per decision on average · Last seen "+row.latest);
    }
    if(data.puzzleCount>data.puzzles.length)add(body,"p","Showing the 50 most recent patterns.");
  }
  const head=add(results,"div",null,"row126");
  add(head,"h3",filters[view]);
  add(head,"small",data.count? (page*12+1)+"–"+Math.min((page+1)*12,data.count)+" of "+data.count:"0 games");
  if(!data.games.length)add(results,"p",data.total?"No games match this filter.":"No rated games have finished in the last 30 days.","empty126");
  const cards=data.games.map(g=>{
    gameCard(results,g,openId);
    return results.lastElementChild;
  });
  if(cards.length>1){
    const search=add(tools,"input");
    search.type="search";
    search.placeholder="Player on this page";
    search.setAttribute("aria-label","Filter this page by player");
    const count=add(tools,"output");
    search.oninput=()=>{
      const q=search.value.trim().toLowerCase();
      let visible=0;
      cards.forEach((card,i)=>{
        const g=data.games[i];
        card.hidden=![g.white,g.black].some(name=>String(name).toLowerCase().includes(q));
        if(!card.hidden)visible++;
      });
      count.textContent=q?visible+" of "+cards.length+" games on this page":"";
    };
  }
  if(data.count>12){
    const pager=add(results,"div",null,"actions126");
    button(pager,"Previous page",()=>{page--;load();}).disabled=page===0;
    button(pager,"Next page",()=>{page++;load();}).disabled=(page+1)*12>=data.count;
  }
  const guide=add(results,"details",null,"guide126");
  add(guide,"summary","How to interpret the evidence");
  add(guide,"p","Check the game and consider several opponents. Reports and unusual patterns are leads for review. Marking a game reviewed never affects an account, score or rating.");
  subtitle(guide,"Timing.","Regular intervals can occur naturally. SD measures how much move times vary. Timing checks skip opening moves, very fast moves, short clocks, correspondence games and time pressure.");
  subtitle(guide,"Repeated matchups.","The last 24 hours are checked for repeated early resignations, early timeouts or large one-sided rating changes between the same players.");
  subtitle(guide,"Stockfish 19 Lite.","The server checks every minute for finished rated games. If a search exceeds its time budget, the server retries and skips incomplete comparisons. You can recheck games here without the server limit. Both use depth 9, with up to 18 positions per side after move 10. They skip checks, recaptures, near ties and positions with little choice. Clear choices have a larger gap between the top two moves. 30-day totals keep different engine versions separate. Rechecking a game replaces its earlier comparison.");
  add(guide,"p","Games with 32 to 600 plies can be scanned. A ply is one move by one side. On-device rechecks validate the full engine variation before counting a choice. A pattern of high agreement requires samples across multiple games. It cannot establish whether a player used outside help.");
  add(guide,"p","Sprint pace excludes one-move puzzles. Puzzle patterns and game reports stay private.");
}
async function load(message="",openId){
  if(!allowed()||active)return;
  const id=++generation;
  status.textContent="Checking finished games and puzzles…";
  bar.inert=true;results.replaceChildren();
  try{
    const data=await call("dashboard",{filter:view,page});
    if(!allowed()||id!==generation)return;
    if(!Array.isArray(data?.games)||!Array.isArray(data?.puzzles))throw Error();
    if(!data.games.length&&page>0){page=0;return load(message,openId);}
    render(data,openId);
    status.textContent=message;
    dlg.scrollTop=0;
  }catch{
    if(!allowed()||id!==generation)return;
    bar.replaceChildren();results.replaceChildren();
    status.textContent="Couldn’t load fair play. Check your admin sign-in and connection.";
    button(results,"Try again",()=>load());
  }finally{if(id===generation)bar.inert=false;}
}

el("openFair126").onclick=()=>{
  if(!signedIn()||window.inMatch||panel.hidden||!panel.open||dlg.open)return;
  dlg.replaceChildren();view="pending";page=0;
  const heading=add(dlg,"div",null,"heading115");
  const row=add(heading,"div",null,"titleLine115");
  add(row,"h2","Fair play","").id="fairTitle126";
  button(row,"×",close,"close115").setAttribute("aria-label","Close fair play");
  add(heading,"small","Stockfish 19 Lite · Last 30 days · Private review · No automatic penalties");
  const body=add(dlg,"div",null,"content115");
  bar=add(body,"div");
  const progress=add(body,"div",null,"row126");
  status=add(progress,"p");status.setAttribute("role","status");
  stop=button(progress,"Stop scan",()=>active?.abort());
  stop.hidden=true;
  results=add(body,"div");
  dlg.showModal();load();
};

});
