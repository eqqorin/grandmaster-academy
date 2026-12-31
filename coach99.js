import { Chess } from "./assets/chess.mjs";
import { el, add, get, save, today } from "./state84.js?v=84";
import { openings, puzzles } from "./library-data.js?v=76";
import { drills, openDrill } from "./training.js?v=123";

const start = new Chess().fen();
const kinds = ["capture","mate","check","blunder"];
const labels = {capture:"Missed captures", mate:"Missed mates in one", check:"Missed checks", blunder:"Blunders"};
const cues = {
  capture:"Before playing a quiet move, list every capture and calculate the strongest recapture.",
  mate:"Trace the king’s escape squares before choosing a check. Can a piece block or capture the attacker?",
  check:"List your checks, then find the strongest reply to each one.",
  blunder:"Before you move, look for the opponent’s next check, capture or double attack."
};
const arr=x=>Array.isArray(x)?x:[];
const count=(n,s)=>n+" "+s+(n===1?"":"s");
const dayOfWeek=d=>d-((d+3)%7);
const validN=n=>Number.isSafeInteger(n)&&n>=0;
const validID=s=>typeof s==="string"&&/^[a-z0-9.]{1,60}$/i.test(s);
const decimal=n=>n===null?"—":Number(n.toFixed(1)).toString();
const rate=(hits,n)=>n?100*hits/n:null;
const unit=(n,s)=>n===null?"—":decimal(n)+s;
const eligible=(g)=>validID(g?.source)&&["b","w"].includes(g.side)&&validN(g.day)&&
  validN(g.all?.n)&&g.all.n>0&&Number.isFinite(g.all.score)&&g.all.score>=0&&g.all.score<=100&&
  validN(g.blunders)&&g.blunders<=g.all.n;
const sideName=s=>s==="w"?"White":"Black";
const theme=s=>typeof s!=="string"?null:s.endsWith("#")?"mate":s.includes("x")?"capture":s.endsWith("+")?"check":null;
const position=s=>s.split(" ").slice(0,4).join(" ");

// review66 also fires for a cached analysis. training.js turns it into
// reviewCardsChanged with the selected side and a stable main-line key.
// Keep counters, not a second copy of engine rows or game metadata.
export function decisions(rows) {
  const result={capture:[0,0],mate:[0,0],check:[0,0]};
  let largest=0;
  for(const row of rows) {
    if(!Number.isFinite(row.loss)||typeof row.san!=="string"||typeof row.best!=="string")continue;
    const skill=theme(row.best);
    const missed=row.loss>=.65&&row.played!==row.bestU;
    if(skill) {
      result[skill][0]++;
      if(skill==="mate"?!row.san.endsWith("#"):missed)result[skill][1]++;
    }
    const move=Number(row.turn);
    if(missed&&row.loss>largest&&Number.isInteger(move)&&move>=1&&move<=12&&
      (row.fen?.split(" ")[0].match(/[qrbn]/gi)||[]).length>4){
      largest=row.loss;
      result.problem=[move,row.san,row.bestU];
    }
  }
  return result;
}
function remember({source,rows}){
  if(!validID(source)||!rows?.length||window.inMatch)return;
  const games=get("memory85",[]);
  const entry=arr(games).find(g=>g.source===source&&g.side===rows[0].side);
  if(!entry||entry.all?.n!==rows.length)return;
  entry.coach99=decisions(rows);
  save("memory85",games);
}
export function history99(rows,day) {
  const seen=new Set();
  return arr(rows).filter(g=>{
    if(!eligible(g)||g.day>day||seen.has(g.source))return false;
    seen.add(g.source);return true;
  }).sort((a,b)=>b.day-a.day).slice(0,80);
}
export function summarize(games) {
  const skills=Object.fromEntries(kinds.map(key=>[key,{skill:key,n:0,missed:0,games:0,affected:0}]));
  let n=0,points=0;
  const phases={opening:[0,0],endgame:[0,0]};
  for(const g of games){
    n+=g.all.n;points+=g.all.n*g.all.score;
    for(const key in phases){
      const r=g[key];
      if(!validN(r?.n)||!Number.isFinite(r.score)||r.score<0||r.score>100)continue;
      phases[key][0]+=r.n;phases[key][1]+=r.n*r.score;
    }
    for(const key of kinds){
      const [total,missed]=key==="blunder"?[g.all.n,g.blunders]:arr(g.coach99?.[key]);
      if(!validN(total)||!validN(missed)||missed>total)continue;
      const s=skills[key];
      s.n+=total;s.missed+=missed;s.games++;s.affected+=Number(missed>0);
    }
  }
  const area=Object.entries(phases).filter(([,v])=>v[0]>=10)
    .map(([key,[moves,score]])=>({key,moves,score:score/moves})).sort((a,b)=>b.score-a.score);
  const strength=games.length>=2&&area.length===2&&area[0].score-area[1].score>=1?area[0]:null;
  const weak=kinds.slice(0,3).map(k=>skills[k]).filter(s=>s.missed)
    .sort((a,b)=>b.affected-a.affected||b.missed-a.missed||b.missed/b.n-a.missed/a.n)[0];
  return {n,games:games.length,accuracy:n?points/n:null,blunders:rate(skills.blunder.missed,n),
    captures:skills.capture.games?skills.capture.missed/skills.capture.games:null,
    skills,strength,weak:weak||(skills.blunder.missed?skills.blunder:null)};
}
export function compareWeeks(games,day){
  const from=dayOfWeek(day);
  return [from-7,from].map(first=>summarize(games.filter(g=>g.day>=first&&g.day<first+7&&g.day<=day)));
}
export function followUp(games,goal) {
  if(!kinds.includes(goal?.skill)||!Array.isArray(goal.sources)||!validN(goal.day)||
    !validN(goal.n)||!goal.n||!validN(goal.missed)||goal.missed>goal.n)return null;
  const newer=games.filter(g=>g.day>=goal.day&&!goal.sources.includes(g.source));
  const now=summarize(newer).skills[goal.skill];
  return {now,prior:rate(goal.missed,goal.n),current:rate(now.missed,now.n),skill:goal.skill};
}

// Index only complete named lines. A shared prefix alone cannot identify
// a variation. Color and first twelve full moves match the review report.
export function indexOpenings(rows){
  const map=new Map();
  for(const {name,pgn} of rows){
    if(!name||!pgn)continue;
    const line=pgn.replace(/\d+\.\s*/g,"").trim().split(/\s+/);
    if(line.length>=2&&line.length<=24)map.set(line.join(" "),name.split(":")[0]);
  }
  return map;
}
export function openingGame(record,index){
  if(record.start!==start||typeof record.moves!=="string")return null;
  try{
    const game=new Chess(), line=[];
    const [turn,played,best]=arr(record.coach99?.problem);
    let name="",problem=null;
    for(const move of record.moves.trim().split(" ").slice(0,24)){
      const fen=game.fen();
      const actual=game.move(move);
      const number=Math.ceil((line.length+1)/2);
      const bestU=turn===number&&actual.san===played?best:
        !record.coach99&&record.turn?.fen===fen?record.turn.bestU:null;
      if(actual.color===record.side&&typeof bestU==="string"){
        const better=new Chess(fen).move(bestU);
        problem={fen,number:number+(record.side==="w"?".":"…"),played:actual.san,best:better.san,bestU};
      }
      line.push(actual.san);
      name=index.get(line.join(" "))||name;
    }
    if(line.length<2)return null;
    return {side:record.side, name:name||"1. "+line.slice(0,2).join(" "),problem};
  }catch{return null;}
}
export function openingGroups(records,index){
  const groups=new Map();
  for(const g of records){
    const row=openingGame(g,index);
    if(!row)continue;
    const key=row.name+"|"+row.side;
    if(!groups.has(key))groups.set(key,{...row,games:0,wins:0,draws:0,losses:0,n:0,sum:0,examples:0});
    const group=groups.get(key);
    group.games++;
    if(row.problem){group.examples++;group.problem??=row.problem;}
    if(g.result==="1/2-1/2")group.draws++;
    else if(["1-0","0-1"].includes(g.result)){
      if((row.side==="w")===(g.result==="1-0"))group.wins++;else group.losses++;
    }
    if(validN(g.opening?.n)&&Number.isFinite(g.opening.score)){
      group.n+=g.opening.n;group.sum+=g.opening.n*g.opening.score;
    }
  }
  return [...groups.values()].sort((a,b)=>b.games-a.games||b.examples-a.examples);
}
export function workoutRows(bank,skill,rating,wins,seed,limit){
  const candidates=bank.map((r,i)=>({r,cost:Math.abs(r[3]-rating)+((i+seed*17)%61)+(wins?.[r[0]]?4000:0)}))
    .sort((a,b)=>a.cost-b.cost);
  const chosen=[],seen=new Set();
  for(const {r} of candidates){
    if(skill==="mate"&&r[2].length!==1)continue;
    const key=position(r[1]);
    if(seen.has(key))continue;
    if(skill!=="blunder"){
      try {if(theme(new Chess(r[1]).move(r[2][0]).san)!==skill)continue;}
      catch {continue;}
    }
    seen.add(key);chosen.push(r);
    if(chosen.length===limit)break;
  }
  return chosen;
}

function button(root,label,fn,primary=false){
  const b=add(root,"button",label);
  b.type="button";b.onclick=()=>{if(!window.inMatch)fn(b);};
  if(primary)b.className="primary";
  return b;
}
function fold(root,id,label){
  const d=add(root,"details","");d.id=id;add(d,"summary",label);
  return d;
}
function weekly(root,games,day){
  const d=fold(root,"coachWeek99","Weekly improvement");
  const [last,now]=compareWeeks(games,day);
  const table=add(d,"table","");
  const heading=add(table,"tr","");
  for(const h of ["Measure","Last week","This week"])add(heading,"th",h);
  for(const [key,label,suffix] of [["games","Reviews",""],["n","Moves",""],["accuracy","Accuracy","%"],
    ["blunders","Blunders / 100 moves",""],["captures","Missed captures / game",""]]){
    const row=add(table,"tr","");add(row,"th",label);
    for(const s of [last,now])add(row,"td",unit(s[key],suffix));
  }
  if(now.games>=3&&last.games>=3){
    const delta=now.accuracy-last.accuracy;
    add(d,"p",Math.abs(delta)<.05?"Accuracy held steady.":"Accuracy "+(delta>0?"rose ":"fell ")+decimal(Math.abs(delta))+" percentage points.");
  }else add(d,"p","Review at least three games in each week to compare accuracy.");
  add(d,"small","Weeks start Monday UTC. Accuracy is weighted by moves. Capture counts cover "+
    last.skills.capture.games+" reviews last week and "+now.skills.capture.games+" this week. Reanalyze older games to include them.");
}
let generation=0;
function openingReport(root,games,ticket){
  const d=fold(root,"coachOpenings99","Opening report");
  let loaded=false;
  d.ontoggle=async()=>{
    if(!d.open||loaded||window.inMatch)return;
    loaded=true;
    const message=add(d,"small","Matching reviewed games…");
    let book=[];
    try {book=await openings();}catch{}
    if(window.inMatch||generation!==ticket)return;
    const groups=openingGroups(games.slice(0,20),indexOpenings(book));
    message.textContent=groups.length?
      "Up to 20 recent reviews from the starting position. Results use your selected side. Unknown results are excluded from W/D/L.":
      "Review a game from the starting position with moves by both players.";
    if(!book.length&&groups.length)add(d,"small","Opening names unavailable. Showing first moves.");
    for(const row of groups) {
      const box=add(d,"div","");box.className="opening99";
      add(box,"strong",row.name+" · "+sideName(row.side));
      add(box,"small",count(row.games,"game")+" · "+row.wins+"W "+row.draws+"D "+row.losses+"L"+
        (row.n?" · "+decimal(row.sum/row.n)+"% opening accuracy":""));
      if(!row.problem)continue;
      const p=row.problem;
      add(box,"p","You played "+p.number+" "+p.played+". Crownforge preferred "+p.best+".");
      button(box,"Retry move "+p.number,()=>{
        const match=drills(100).find(c=>c.fen===p.fen&&c.bestU===p.bestU);
        if(match)openDrill(match);
        else window.arena85?.(p.fen,row.side);
      });
    }
  };
}
function tracking(root,games,weak){
  const box=add(root,"div","");box.id="coachFollow99";
  const result=followUp(games,get("follow99"));
  if(result){
    const {skill,now,prior,current}=result;
    const unit=skill==="blunder"?"moves":"opportunities";
    add(box,"strong","Tracking · "+labels[skill]);
    add(box,"p","Baseline "+decimal(prior)+"%. "+(current===null?"Waiting for matching moves in a new review.":
      "Since then, "+now.missed+" misses in "+now.n+" "+unit+" ("+decimal(current)+"%)."));
    if(current!==null)add(box,"small",now.games<3||now.n<5?
      "Early sample. Keep reviewing new games.":current<prior?"The miss rate has fallen.":current>prior?"The miss rate has risen.":"The miss rate is unchanged.");
  }
  if(!weak||result?.skill===weak.skill)return;
  button(box,(result?"Switch focus to ":"Track ")+labels[weak.skill].toLowerCase(),()=>{
    save("follow99",{day:today(),skill:weak.skill,sources:games.map(g=>g.source),n:weak.n,missed:weak.missed});
    window.dispatchEvent(new Event("save85"));render();
  });
}
function render(){
  const root=el("coach99");if(!root||window.inMatch)return;
  const ticket=++generation,day=today(),games=history99(get("memory85"),day);
  root.replaceChildren();
  const panel=add(root,"article","");panel.className="panel";
  const title=add(panel,"h3","Coach memory");
  if(!games.length){
    add(panel,"p","Review a finished game to see which moves to practice and how your openings hold up.");
    button(panel,"Choose a game",()=>page("journal84"));return;
  }
  const sample=games.slice(0,20),summary=summarize(sample),weak=summary.weak;
  add(title,"small",count(sample.length,"review")+" · "+count(summary.n,"move"));
  if(weak){
    add(panel,"strong",labels[weak.skill]+" · "+weak.missed+" of "+weak.n+
      (weak.skill==="blunder"?" moves":weak.n===1?" opportunity":" opportunities"));
    add(panel,"small","Seen in "+weak.affected+" of "+count(weak.games,"review")+".");
    add(panel,"p",cues[weak.skill]);
  }else add(panel,"p","No recurring tactical misses recorded yet. Review your next game to keep building your profile.");
  if(summary.strength)add(panel,"small","Stronger phase · "+(summary.strength.key==="opening"?"Opening":"Endgame")+
    " accuracy "+decimal(summary.strength.score)+"% across "+count(summary.strength.moves,"move")+".");
  if((weak?.games??sample.length)<3)add(panel,"small","Early sample. A single review can change your focus.");
  const skill=weak?.skill||"blunder",sources=new Set(sample.map(g=>g.source));
  const card=weak&&drills(100).find(c=>sources.has(c.source)&&!c.solved&&
    (skill==="blunder"?c.loss>=2.5:theme(c.best)===skill));
  const actions=add(panel,"div","");actions.className="actions99";
  const workout=button(actions,card?"Train 2 puzzles + your position":"Train 3 positions",async control=>{
    control.disabled=true;
    try{
      const [bank,{startPlan84}]=await Promise.all([puzzles(),import("./academy.js?v=170")]);
      if(window.inMatch||generation!==ticket)return;
      let wins;
      try{wins=JSON.parse(localStorage.getItem("gm-study"))?.wins;}catch{}
      const rows=workoutRows(bank,skill,window.academyPuzzle97?.().rating||1000,wins,day,card?2:3);
      if(rows.length!==(card?2:3))throw Error();
      startPlan84(rows,()=>{},()=>card?openDrill(card):page("coach"),"Coach memory · "+(weak?labels[skill]:"Mixed tactics"));
    }catch{control.textContent="Reconnect and retry workout";}
    finally{control.disabled=false;}
  },true);
  workout.id="coachWorkout99";
  tracking(panel,games,weak);
  weekly(panel,games,day);
  openingReport(panel,games,ticket);
  const about=fold(panel,"coachNotes99","How the coach counts");
  add(about,"small","Focus uses your 20 most recent reviews, prioritizing the issue found in the most games. The weekly report uses up to 80. Reviewing the same moves again replaces the selected side’s analysis.");
  add(about,"small","Each move is grouped by the engine’s first choice, in order of mate in one, capture, then check. Missing a stronger check or capture counts when the evaluation falls by at least 0.65 pawns. Follow-up compares misses per opportunity in newly reviewed games. Blunders use all reviewed moves.");
}
if(typeof document!=="undefined"){
  window.addEventListener("reviewCardsChanged",({detail})=>{
    if(detail&&!window.inMatch)queueMicrotask(()=>remember(detail));
  });
  window.addEventListener("visit",({detail})=>{
    generation++;
    if(detail==="coach")render();
  });
}
