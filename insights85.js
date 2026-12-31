import {Chess} from "./assets/chess.mjs";
import {topicMotifs264,motifNames264} from "./daily254.mjs";
import {drills264} from "./drills264.mjs";
import {summarizeReviewSample195} from "./review-sample195.js";
import {el,add,save,get,today} from "./state84.js?v=84";
import {drills,openDrill,accuracy} from "./training.js?v=123";
import {homePuzzle,guide84,startPlan84} from "./academy.js?v=170";

const names={p:"pawn",n:"knight",b:"bishop",r:"rook",q:"queen",k:"king"};
const week=d=>Math.floor((d+3)/7);
const history=()=>get("memory85",[]);
function button(root,text,fn){
  const b=add(root,"button",text);
  b.onclick=fn;return b;
}
function phase(r){
  const material=(r.fen.split(" ")[0].match(/[qrbn]/gi)||[]).length;
  return material<=4?"endgame":+r.turn<=12?"opening":"middle";
}
function focus(rows){
  return rows.filter(r=>r.played!==r.bestU && (r.needsReview ?? r.loss>=0.65))
    .sort((a,b)=>Math.min(b.loss,100)-Math.min(a.loss,100))[0];
}
function diagnosis(row,card){
  const g=new Chess(row.fen);
  const played=g.move(row.played);
  const actual=row.reply?g.move(row.reply):null;
  const g2=new Chess(row.fen),best=g2.move(row.bestU);
  const name=card?.theme||"Improve the position";
  const turn=" on move "+row.turn+".";
  let title="A stronger move was available"+turn,theme=name;
  if(g2.isCheckmate())title="You missed checkmate"+turn;
  else if(name==="Prevent checkmate")title="You allowed mate in one"+turn;
  else if(actual?.captured && actual.captured!=="p" && !played.captured){
    title="Your "+names[actual.captured]+" was taken on "+actual.to+" after move "+row.turn+".";
    theme="Piece safety";
  }else if(best.promotion)title="You missed a promotion"+turn;
  else if(best.captured)title="You missed a capture on "+best.to+turn;
  else if(name==="Knight fork")title="You missed a knight fork"+turn;
  const tip={
    "Piece safety":"Before moving, check which pieces lose their last defender.",
    "Missed checkmate":"Count the king’s escapes, then check every block and capture.",
    "Prevent checkmate":"Look for your opponent’s checks first. Leave your king a safe square.",
    "Knight fork":"Trace the squares your knight attacks from each possible landing square.",
    "Find the capture":"Compare the value of the captured piece with the strongest recapture.",
    "Promotion":"Count the pawn moves and check for a forcing promotion.",
    "Endgame technique":"Compare king activity and pawn races before trading."
  }[theme]||"Compare checks, captures and direct threats before committing.";
  return {title,theme,tip};
}
// Both coach entry points use the same objectives as the five-puzzle plan.
// Prefer an unpracticed board at a comparable level. A one-board exercise
// does not consume attempts from the student's daily or competitive set.
export function matchedExercise264(topic,rating){
  if(!Object.hasOwn(topicMotifs264,topic))return null;
  const motif=topicMotifs264[topic];
  if(motif==="mateIn1")return homePuzzle(rating,motif);
  const candidates=drills264.filter(r=>r[4]===motif);
  if(!candidates.length)return null;
  const history=get("coach254",{});
  const recent=new Set([...(history?.workout?.ids||[]),...(history?.trials||[]).map(t=>t.id)]);
  try{
    const study=JSON.parse(localStorage.getItem("gm-study"));
    for(const row of candidates)if(study?.tries?.[row[0]]||study?.wins?.[row[0]])recent.add(row[0]);
  }catch{}
  const level=Number(rating)||Number(window.academyHome84?.rating)||get("rating",800);
  const cost=row=>Math.abs(row[3]-level)+(recent.has(row[0])?300:0);
  candidates.sort((a,b)=>cost(a)-cost(b));
  const row=candidates[0];
  return {fen:row[1],rating:row[3],topic:motifNames264[motif],open(){
    if(window.inMatch||el("coach").classList.contains("hidden"))return;
    el("motif").value="";
    startPlan84([row],()=>{},()=>page("coach"),"Extra practice · "+topic);
  }};
}
function replay(entry){
  if(window.inMatch)return;
  try{
    const game=new Chess(entry.start);
    for(const lan of entry.moves.split(" "))game.move(lan);
    game.setHeader("Result",entry.result);
    window.academyReview(game.pgn(),entry.side);
  }catch{el("reviewHint85").hidden=false;el("reviewHint85").textContent="Unable to open this saved game.";page("gameReview");}
}
function tryPosition(c){
  const card=drills(100).find(d=>d.fen===c.fen&&d.bestU===c.bestU);
  if(card)openDrill(card);
  else window.arena85(c.fen,c.side);
}
// In these existing positions the solver can rescue an attacked, unguarded
// piece with a forcing move. tests/safety85.mjs checks every listed line.
export const safetyIds=["06FnM", "06rUI", "0GlLG", "02Lqe", "01Yjm", "005N7", "00Ui0", "01P8L", "00TAb", "00jOm", "017xQ", "016Im", "00H8a", "00HLP", "001om", "01pl8", "005nD", "00L84", "01Kjm", "003jH", "00Y6y", "00ft3", "0008Q", "03mUY", "01dKr", "00QnO", "0147O", "00lA1", "01HAa", "00CXr", "004Ax", "0BdVI", "01epa", "003Ec", "01aGQ", "00gEe", "010rQ", "03wfZ", "04QI4", "01iEd", "04kbx", "0ULQe", "054Xh"];
async function safetyPractice(){
  try{
    const {puzzles}=await import("./library-data.js?v=76");
    const pool=(await puzzles()).filter(x=>safetyIds.includes(x[0]));
    if(window.inMatch||el("coach").classList.contains("hidden"))return;
    const target=get("rating",800);
    pool.sort((a,b)=>Math.abs(a[3]-target)-Math.abs(b[3]-target));
    const row=pool[(today()+get("safetyCount85",0))%Math.min(8,pool.length)];
    startPlan84([row],()=>save("safetyCount85",get("safetyCount85",0)+1),()=>page("coach"),
      "Piece safety · Rescue the loose piece with a threat");
  }catch{if(!window.inMatch)guide84("Beginner",2).open();}
}
function practice(c){
  if(c.theme==="Piece safety"){
    // Use real prior mistakes to teach defensive choices before generic tactics.
    const similar=history().find(e=>e.turn?.theme===c.theme && e.turn.fen!==c.fen);
    if(similar)return tryPosition(similar.turn);
    return safetyPractice();
  }
  const puzzle=matchedExercise264(c.theme,get("rating",800));
  if(puzzle)puzzle.open();else tryPosition(c);
}
function describe(root,entry){
  root.replaceChildren();
  const c=entry?.turn;
  root.hidden=!c;
  if(!c)return;
  const sample=history().slice(0,5);
  const count=sample.filter(e=>Array.isArray(e.themes)&&e.themes.includes(c.theme)).length;
  const recovered=drills(100).find(d=>d.fen===c.fen&&d.bestU===c.bestU&&d.solved);
  add(root,"small",c.theme+(recovered?recovered.lastHelp?" · Practiced with help":" · Solved on retry":" · Last review"));
  add(root,"h3",c.title);
  add(root,"p",(count>1?"This came up in "+count+" of your last "+sample.length+" reviewed games. ":"")+c.tip);
  const controls=add(root,"div","");controls.className="line84";
  button(controls,"Replay position",()=>tryPosition(c));
  button(controls,"Practice weakness",()=>practice(c));
  if(entry.lost)button(controls,"Comeback Challenge",()=>window.arena85(c.fen,c.side,c));
}
function sample(period){
  const items=history().filter(e=>week(e.day)===period);
  return summarizeReviewSample195(items,get("ratings85",{})[period]??null);
}
function recentTrend(){
  const now=week(today()),a=sample(now-1),b=sample(now);
  const trend=["opening","endgame"].filter(k=>b[k]!=null&&a[k]!=null)
    .sort((x,y)=>(b[x]-a[x])-(b[y]-a[y]));
  return {a,b,k:trend[0]};
}
window.coachFocus85=()=>{
  const {a,b,k}=recentTrend();
  if(k && b[k]<a[k])return [k==="opening"?"Openings":"Endgames",
    "Your "+k+" accuracy is down "+(a[k]-b[k])+" percentage points from last week. Try a focused set."];
  const recent=history().filter(e=>e.day>today()-7 && e.turn).slice(0,5);
  if(!recent.length)return null;
  const byTheme=new Map();
  for(const {turn} of recent)byTheme.set(turn.theme,(byTheme.get(turn.theme)||0)+1);
  const [theme,n]=[...byTheme].sort((a,b)=>b[1]-a[1])[0];
  return [theme,n===1?"Your latest turning point can guide today’s practice.":n+" recent reviews point to the same issue."];
};
function compare(){
  const root=el("comparison85"),{a,b,k}=recentTrend();
  root.replaceChildren();
  const table=add(root,"table",""),tr=add(table,"tr","");
  for(const title of ["Per review","Last week","This week"])add(tr,"th",title);
  for(const [k,name,unit] of [["games","Reviews",""],["accuracy","Accuracy","%"],["blunders","Blunders / game",""],["opening","Opening","%"],["endgame","Endgame","%"],["rating","Academy Elo",""]]){
    const row=add(table,"tr","");add(row,"th",name);
    add(row,"td",a[k]===null?"—":a[k]+unit);
    const cell=add(row,"td",b[k]===null?"—":b[k]+unit);
    if(k!=="games" && a[k]!==null&&b[k]!==null&&a[k]!==b[k]){
      const up=b[k]>a[k];cell.textContent+=up?" ↑":" ↓";cell.className=up!==(k==="blunders")?"better85":"lower85";
    }
  }
  add(root,"small","Weeks start Monday UTC. Accuracy uses your reviewed moves. Elo is the latest observed Home rating each week. A dash means there’s no sample.");

  if(k && b[k]!==a[k]){
    const change=b[k]-a[k];
    add(root,"p","Your "+k+" accuracy "+(change<0?"fell ":"rose ")+Math.abs(change)+" percentage points.");
    button(root,change<0?"Train "+k+"s":"Continue "+k+" practice",()=>guide84(el("layout84").value==="auto"?
      get("rating",800)<800?"Beginner":get("rating",800)<1600?"Intermediate":"Advanced":el("layout84").value,k==="opening"?4:3).open());
  }else if(!b.games)button(root,"Review a game",()=>page("journal84"));
}
window.addEventListener("home84",({detail})=>{
  if(!Number.isFinite(detail.rating))return;
  const now=week(today()),data=get("ratings85",{});
  if(data[now]===detail.rating)return;
  save("ratings85",{[now-1]:data[now-1]??null,[now]:detail.rating});
});
function recoveries(){
  const root=el("record85"),attempts=get("recoveries85",[]);
  root.replaceChildren();
  const won=attempts.filter(x=>x.saved).length;
  add(root,"p",attempts.length?"Recovered "+won+" of "+attempts.length+" attempts · "+Math.round(100*won/attempts.length)+"%":
    "Open a reviewed loss and try to save it against Crownforge. A win or draw counts as a recovery.");
  const count=new Map();
  for(const r of attempts)if(!r.saved)count.set(r.theme,(count.get(r.theme)||0)+1);
  const top=[...count].sort((a,b)=>b[1]-a[1])[0];
  if(top)add(root,"small","Most frequent setback · "+top[0]+" ("+top[1]+")");
  const losses=history().filter(e=>e.turn&&e.lost);
  for(const {turn:c} of losses.slice(0,4)){
    button(root,c.number+" "+c.san+" · "+c.theme,()=>window.arena85(c.fen,c.side,c));
  }
  if(!losses.length)button(root,"Find a game to review",()=>page("journal84"));
}
window.addEventListener("reviewCardsChanged",({detail:{source,rows,cards,all:current}})=>{
  if(!rows.length || !current?.length)return;
  const worst=focus(rows),side=rows[0].side,result=el("trainingSide").dataset.result||"*";
  const lost=result===(side==="w"?"0-1":"1-0");
  const old=history(),prior=old.find(x=>x.source===source);
  const stats=group=>{
    const scored=group.filter(r=>r.quality!==null);
    return {n:scored.length,score:scored.length?accuracy(scored):0};
  };
  const card=r=>cards.find(c=>c.fen===r.fen);
  const themes=[...new Set(rows.filter(r=>card(r)).map(r=>diagnosis(r,card(r)).theme))];
  const turn=worst?{...diagnosis(worst,card(worst)),fen:worst.fen,bestU:worst.bestU,
    side,number:worst.number,san:worst.san}:null;
  const entry={source,side,lost,result,turn,themes,day:prior?.day??today(),start:current[0].fen,
    moves:current.map(r=>r.played).join(" "),all:stats(rows),blunders:rows.filter(r=>r.label==="Blunder").length,
    opening:stats(rows.filter(r=>phase(r)==="opening")),endgame:stats(rows.filter(r=>phase(r)==="endgame"))};
  save("memory85",[entry,...old.filter(x=>x.source!==source)].slice(0,80));
  const root=el("turn85");root.replaceChildren();root.hidden=false;
  if(!turn){
    window.findComeback85=false;
    add(root,"small","No major missed moves for this side at this depth.");return;
  }
  const b=button(root,"Turning point · "+turn.number+" "+turn.san,()=>window.jump85(current.indexOf(worst)));
  b.title=turn.title+" "+turn.tip;
  if(lost)button(root,"Comeback Challenge",()=>window.arena85(turn.fen,side,turn));
  else button(root,"Try again",()=>tryPosition(turn));
  const text=add(root,"p",turn.title+" "+turn.tip);
  text.hidden=true;
  b.onclick=()=>{text.hidden=false;window.jump85(current.indexOf(worst));};
  if(window.findComeback85){
    window.findComeback85=false;
    if(lost && !el("gameReview").classList.contains("hidden"))window.jump85(current.indexOf(worst));
  }
});
window.addEventListener("visit",({detail})=>{
  if(detail==="coach"){
    describe(el("coachTurn85"),history()[0]);compare();recoveries();
  }
  if(detail==="journal84"){
    const root=el("saved85"),box=root.querySelector("div");box.replaceChildren();
    root.hidden=!history().length;
    for(const e of history().slice(0,12)){
      button(box,new Date(e.day*86400000).toISOString().slice(0,10)+" · "+(e.side==="w"?"White":"Black")+
        " · "+e.result+" · "+e.all.score+"% · "+e.moves.split(" ").length+" plies",()=>replay(e));
    }
  }
});
