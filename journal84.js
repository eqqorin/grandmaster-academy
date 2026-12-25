import {el,add} from "./state84.js?v=84";
import {Chess} from "./assets/chess.mjs";
import {rpc} from "./gallery.js?v=123";
import {signedIn} from "./account.js?v=220";
import {isMatch,localReviews} from "./match-history97.js?v=97";

const pools=["Bullet","Blitz","Rapid","Classical","Daily"];
el("pace84").add(new Option("All clocks",""));
for(const pool of pools){
  el("pool84").add(new Option(pool,pool));
  el("pace84").add(new Option(pool,pool));
}
const result=g=>g.result==="1/2-1/2"?"D":(g.side==="w")===(g.result==="1-0")?"W":"L";
const date=s=>new Date(s).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"});
let games=[],trends={},cursor,version=0,query;
function graph(){
  const parent=el("graph84"),series=trends[el("pool84").value];
  parent.replaceChildren();
  const samples=series?.points||[];
  if(!samples.length){add(parent,"p","No recorded rated results for this clock yet.");return;}
  const values=samples.map(p=>p.rating),hi=Math.max(...values),lo=Math.min(...values);
  const change=samples.reduce((sum,p)=>sum+p.delta,0);
  add(parent,"p",series.rating+" Elo · "+series.games+" rated games · "+(change>0?"+":"")+change+" across the last "+samples.length);
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg");
  svg.setAttribute("viewBox","0 0 600 130");
  svg.setAttribute("role","img");svg.setAttribute("aria-label","Rating trend from "+values[0]+" to "+values.at(-1));
  const points=values.map((v,i)=>[values.length===1?300:10+580*i/(values.length-1),hi===lo?65:120-110*(v-lo)/(hi-lo)]);
  const line=document.createElementNS(ns,"polyline");
  line.setAttribute("points",points.join(" "));line.setAttribute("stroke","currentColor");
  line.setAttribute("stroke-width","3");line.setAttribute("fill","none");svg.append(line);
  points.forEach(([x,y],i)=>{
    const node=document.createElementNS(ns,"circle"),title=document.createElementNS(ns,"title");
    title.textContent=date(samples[i].stamp)+" · "+values[i];node.append(title);
    for(const [k,v] of Object.entries({cx:x,cy:y,r:4,fill:"currentColor"}))node.setAttribute(k,v);
    svg.append(node);
  });
  parent.append(svg);add(parent,"small",date(samples[0].stamp)+" – "+date(samples.at(-1).stamp)+" · Range "+lo+"–"+hi+" Elo");
}
function stored(key){
  try{const rows=JSON.parse(localStorage.getItem(key));return Array.isArray(rows)?rows:[];}catch{return [];}
}
function repertoire(){
  const parent=el("lines84");
  parent.replaceChildren();
  add(parent,"p","Exact move order and color in "+games.length+" online games loaded with these filters.");
  const lines=stored("gm-lines");
  if(!lines.length)add(parent,"small","Save a line to your repertoire to see how it scores.");
  for(const line of lines){
    try{
      const chess=new Chess();
      chess.loadPgn(line.pgn);
      const moves=chess.history({verbose:true}).map(m=>m.lan);
      if(!moves.length)continue;
      const group=games.filter(g=>g.side===line.side&&moves.every((m,j)=>m===g.moves[j]));
      const wins=group.filter(g=>result(g)==="W").length,draws=group.filter(g=>result(g)==="D").length;
      add(parent,"p",line.name+" · "+(line.side==="w"?"White":"Black")+" · "+(group.length?
        wins+" W / "+draws+" D / "+(group.length-wins-draws)+" L · "+Math.round(100*wins/group.length)+"% wins":"No matches"));
    }catch{add(parent,"small","This saved line could not be read.");}
  }
}
function showPractice(){
  const root=el("practiceRows97");
  root.replaceChildren();
  const {rows,temporary}=localReviews();
  if(temporary)add(root,"small","Storage unavailable. Some recent games may only last for this visit.");
  if(!rows.length)add(root,"p","Your bot games, practice sessions and saved imports will appear here.");
  else add(root,"small","Up to 20 recent games of each type on this device.");
  for(const row of rows){
    const b=add(root,"button",[row.type,row.name,date(row.stamp)].filter(Boolean).join(" · "));
    b.type="button";
    b.onclick=()=>{
      if(window.inMatch||!b.isConnected)return;
      try {
        const game=new Chess();
        game.loadPgn(row.pgn);
        window.academyReview(row.pgn,row.side==="b"?"b":"w");
      }catch{
        b.disabled=true;
        b.textContent+=" · Unable to read saved moves";
      }
    };
  }
}
async function review(g,button,second=false){
  if(window.inMatch)return;
  button.disabled=true;
  try{
    const chess=new Chess(),me=window.academyHome84?.name||"You",them=g.opponent||"Former player";
    const gen=version;
    for(const [i,u] of g.moves.entries()){
      if(i && i%20===0)await new Promise(resolve=>setTimeout(resolve,0));
      if(gen!==version||window.inMatch||el("journal84").classList.contains("hidden"))return;
      chess.move(u);
    }
    chess.header("White",g.side==="w"?me:them,"Black",g.side==="b"?me:them,"Result",g.result,"Event","Academy",
      "TimeControl",g.seconds>=86400?"1/"+g.seconds:g.seconds+"+"+g.inc);
    if(second)window.openSecond97(chess.pgn(),g.side);
    else window.academyReview(chess.pgn(),g.side,g.rated===false?g.id:undefined,g.id);
  }catch{el("journalStatus84").textContent="Couldn’t replay this game.";}
  finally{button.disabled=false;}
}
function showRows(){
  const root=el("matches84");root.replaceChildren();
  for(const g of games){
    const group=add(root,"div","");
    group.className="journalRow88";
    const b=add(group,"button",""),outcome={W:"Win",D:"Draw",L:"Loss"}[result(g)];
    b.dataset.score=result(g);
    if(g.opponent){
      add(b,"strong",outcome+" · Review game");
      const who=add(group,"button",g.opponent);
      who.dataset.opponent88=g.opponent;
      who.setAttribute("aria-label",g.opponent+" · View stats");
    }else add(b,"strong",outcome+" · vs Former player");
    add(b,"span",date(g.stamp)+" · "+(g.side==="w"?"White":"Black"));
    const clock=g.seconds>=86400?g.seconds/86400+"d":g.seconds/60+"+"+g.inc;
    add(b,"small",[g.pool+" "+clock,g.rated?"Rated":"Casual",g.reason].filter(Boolean).join(" · "));
    if(!g.moves.length){b.disabled=true;add(b,"small","No moves played");}
    else {
      b.onclick=()=>review(g,b);
      const second=add(group,"button","Second Chance");
      second.className="second97";
      second.setAttribute("aria-label","Second Chance · "+(g.opponent||"Former player")+" · "+date(g.stamp));
      second.onclick=()=>review(g,second,true);
    }
  }
  el("journalStatus84").textContent=games.length?games.length+(games.length===1?" match":" matches")+" · Select a game to review":
    Object.values(query).some(Boolean)?"No matches with these filters.":"No completed casual or rated matches yet.";
  repertoire();
}
async function load(more=false){
  const epoch=++version;
  if(!more){
    cursor=null;games=[];
    query={opponent_name:el("opponent84").value.trim(),pace:el("pace84").value,
      outcome:el("result84").value,seat:el("side84").value,mode:el("mode84").value,since_day:el("since84").value||null};
    el("matches84").replaceChildren();
  }
  el("more84").hidden=true;
  if(!signedIn()){
    trends={};graph();repertoire();
    el("journalStatus84").textContent="Sign in to view your completed casual and rated matches.";
    return;
  }
  el("journalStatus84").textContent="Loading games…";
  try{
    const data=await rpc("academy_game_log",{...query,
      before_time:cursor?.stamp||null,before_id:cursor?.id||null});
    if(epoch!==version)return;
    if(!Array.isArray(data?.games))throw Error();
    games.push(...data.games.filter(g=>isMatch(g)&&Array.isArray(g.moves)&&
      (!query.mode||g.rated===(query.mode==="rated"))));
    // Advance through raw pages even if an entire page is excluded.
    cursor=data.more?data.games.at(-1):null;
    if(!more){
      trends=data.trends||{};
      el("pool84").value=query.pace||pools.find(p=>trends[p]?.points?.length)||"Rapid";
      graph();
    }
    showRows();
  }catch{
    if(epoch!==version)return;
    showRows();el("journalStatus84").textContent="Online history unavailable. Reconnect and search again.";
  }finally{if(epoch===version)el("more84").hidden=!cursor;}
}
window.addEventListener('archiveLive286',({detail})=>{
 if(detail.changed.includes('game')&&!el('journal84').classList.contains('hidden'))showPractice();
});
export function show(){showPractice();load();}
window.addEventListener("identityChanged",()=>{
  ++version;
  games=[];trends={};cursor=null;
  for(const id of ["matches84","practiceRows97","graph84","lines84","journalStatus84"])el(id).replaceChildren();
  el("more84").hidden=true;
  if(!el("journal84").classList.contains("hidden"))show();
});
el("pool84").onchange=graph;
el("mode84").onchange=show;
el("lookup84").onclick=show;
el("more84").onclick=()=>load(true);
el("opponent84").onkeydown=e=>{if(e.key==="Enter")show();};
el("reset84").onclick=()=>{
  for(const id of ["opponent","pace","result","side","mode","since"])el(id+"84").value="";
  show();
};
