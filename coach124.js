import { el, add, get, save } from "./state84.js?v=84";
import { courses } from "./courses.js?v=83";
import { puzzles } from "./library-data.js?v=76";
import { isMatch } from "./match-history97.js?v=97";
import { personalGames117 } from "./training117.js?v=170";
import { summarize, workoutRows } from "./coach99.js?v=170";

// Each focus connects a specific pattern to a matching lesson and sparring
// partner. Result labels alone never imply a blunder or an engine evaluation.
const themes={
  safety:["Protect your pieces","Find a loose piece, then check whether a forcing move can rescue it.",[],[2,6,28,32],"trickster"],
  defense:["Spot the mating threat","Solve from the attacking side first. Then defend f7 in the lesson.",["mateIn1","mateIn2"],[2],"raider"],
  mate:["Close every escape","Trace the king’s exits before you deliver the final check.",["mateIn1"],[3,4,19,20],"guardian"],
  attack:["Calculate the finish","After each check, test every escape, block and capture.",["mateIn2","mateIn3"],[18,24,25,31],"guardian"],
  check:["Find forcing checks","List your checks and find the strongest reply to each.",[],[18,29,15],"guardian"],
  capture:["Compare captures","Before taking a piece, find your opponent’s strongest recapture.",[],[6,28,30,32],"trickster"],
  fork:["Find a double attack","Look for one move that threatens two targets.",["fork"],[28],"trickster"],
  line:["Look down the line","Look for pieces lined up with the king or queen.",["pin","skewer","discoveredAttack"],[2,29,30,37],"trickster"],
  endings:["Finish the endgame","Count the moves to promotion and check which king gets there first.",["rookEndgame","pawnEndgame"],[5,12,8,13,34],"strategist"],
  opening:["Develop with a threat","Bring a piece into play with tempo. Check what it attacks and defends.",["discoveredAttack","fork"],[1,10,9],"strategist"]
};
const partners={raider:"The Raider",trickster:"The Trickster",guardian:"The Guardian",strategist:"The Strategist"};
const goals=["safety","fork","defense","endings","opening"];
const recentTheme={matein1:"mate",matein2:"attack",matein3:"attack",pin:"line",skewer:"line",fork:"fork",
  pawnendgame:"endings",rookendgame:"endings",discoveredattack:"line",defensivemove:"defense"};
const list=x=>Array.isArray(x)?x:[];
const count=(n,s)=>n+" "+s+(n===1?"":"s");
const dayMs=86400000;

export function focus124({now,reviews,played,archive,check,goal,history}){
  const day=Math.floor(now/dayMs);
  const recent=row=>row?.day<=day&&row.day>day-7;
  const games=personalGames117(reviews,day).filter(recent).slice(0,10);
  const {weak}=summarize(games);
  if(weak){
    const noun={mate:"mate in one",capture:"capture",check:"check",blunder:"blunder"}[weak.skill];
    const n=weak.missed;
    const signal=weak.skill==="blunder"?count(n,noun):n+" missed "+(n===1?noun:weak.skill==="mate"?"mates in one":noun+"s");
    return {key:weak.skill==="blunder"?"safety":weak.skill,why:"Last seven days · "+count(games.length,"game review")+" · "+signal+"."};
  }
  const matches=list(played).filter(recent);
  const last=list(history).find(g=>isMatch(g)&&typeof g.white==="boolean");
  const stamp=Date.parse(last?.stamp);
  const mated=stamp<=now&&stamp>now-7*dayMs&&last.reason==="Checkmate"&&
    typeof last.white==="boolean"&&["1-0","0-1"].includes(last.result)&&last.white!==(last.result==="1-0");
  if(mated||matches.some(g=>g.mated===true))
    return {key:"defense",why:"You were checkmated in a recent game."};
  if(matches.some(g=>g.loose>0))
    return {key:"safety",why:"A piece you moved was taken without an immediate recapture."};
  const misses=new Map();
  for(const row of list(archive?.entries).slice(0,50)){
    if(!row||row.solved||!(row.mistakes>0&&row.time<=now&&row.time>now-7*dayMs))continue;
    const motif=String(row.title).replace(/\s/g,"").toLowerCase();
    if(Object.hasOwn(recentTheme,motif))misses.set(motif,(misses.get(motif)||0)+1);
  }
  if(misses.size){
    const [motif,n]=[...misses].sort((a,b)=>b[1]-a[1])[0];
    const label={matein1:"mate in one",matein2:"mate in two",matein3:"mate in three",pawnendgame:"pawn endgame",
      rookendgame:"rook endgame",discoveredattack:"discovered attack",defensivemove:"defensive move"}[motif]||motif;
    return {key:recentTheme[motif],why:"You have "+count(n,label+" puzzle")+" to revisit from the last seven days."};
  }
  if(check?.score<3&&[1,2,4].includes(check.goal))
    return {key:goals[check.goal],why:"This builds on the first position you missed in your skill check."};
  return {key:goals[goal]||"safety",why:goal?"This matches your training goal.":"Start here, then review a game to personalize tomorrow’s plan."};
}

export function activity124(history,sprint,pacificDay){
  const facts=[];
  if(sprint?.day===pacificDay&&Number.isInteger(sprint.missed)&&Number.isInteger(sprint.solved)&&
    sprint.missed>=0&&sprint.solved>=0&&sprint.missed+sprint.solved<=3){
    if(sprint.missed)facts.push(sprint.missed+" missed in Daily Sprint");
    else if(sprint.solved)facts.push(sprint.solved+" solved in Daily Sprint");
  }
  const game=list(history).find(row=>isMatch(row)&&typeof row.white==="boolean");
  if(game){
    const result=game.result==="1/2-1/2"?"Draw":(game.result==="1-0")===game.white?"Win":"Loss";
    facts.push(game.opponent?result+" vs "+game.opponent:"Last match · "+result);
  }
  return facts.join(" · ");
}

export function pick124(bank,key,level,wins,day,safetyIds){
  if(key==="check"||key==="capture")return workoutRows(bank,key,level,wins,day,3);
  const motifs=themes[key][2];
  const candidates=bank.filter(r=>key==="safety"?safetyIds.includes(r[0]):motifs.includes(r[4]));
  return workoutRows(candidates,"blunder",level,wins,day,3);
}

const pacific=new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Los_Angeles",year:"numeric",month:"2-digit",day:"2-digit"});
function date(){
  const d=new Date();
  return Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/dayMs;
}
function loadWins(){
  try{return JSON.parse(localStorage.getItem("gm-study"))?.wins||{};}catch{return {};}
}
function lessonFor(key,rating){
  const wins=loadWins(),level=el("layout84").value;
  const tier=level==="auto"?(rating<800?"Beginner":rating<1600?"Intermediate":"Advanced"):level;
  const ids=themes[key][3],preferred=ids.filter(i=>courses[i][0]===tier);
  return preferred.find(i=>!wins["unit"+i])??ids.find(i=>!wins["unit"+i])??preferred[0]??ids[0];
}
function valid(plan){
  return plan?.day===date()&&Object.hasOwn(themes,plan.key)&&themes[plan.key][3].includes(plan.lesson)&&
    Array.isArray(plan.ids)&&[0,3].includes(plan.ids.length)&&new Set(plan.ids).size===plan.ids.length&&
    Array.isArray(plan.done)&&plan.done.every(id=>plan.ids.includes(id))&&new Set(plan.done).size===plan.done.length;
}

export function mountCoach124(active,startPlan84,safetyIds){
  const root=document.createElement("article");
  root.id="coach124";root.className="block78";root.hidden=true;
  root.setAttribute("aria-label","Your coaching plan");
  (globalThis.academyViews ?? document).querySelector("#dashboard62 .deck78").before(root);
  const toggle=add(root,"button","");toggle.type="button";toggle.id="coachToggle124";
  toggle.setAttribute("aria-controls","coachSteps124");toggle.setAttribute("aria-expanded","false");
  const title=add(toggle,"span",""),label=add(title,"small",""),heading=add(title,"strong","");
  const facts=add(toggle,"span","");facts.className="facts124";
  const expand=add(toggle,"span","View plan");expand.className="expand124";
  const body=add(root,"div","");body.id="coachSteps124";body.hidden=true;
  const reason=add(body,"p","");
  const steps=add(body,"div","");steps.className="coachTasks124";
  const status=add(body,"small","");status.setAttribute("role","status");
  const controls=[workout,lesson,match].map((action,i)=>{
    const button=add(steps,"button","");button.type="button";
    const number=add(button,"span",""),copy=add(button,"span",""),name=add(copy,"b",""),info=add(copy,"small","");
    button.onclick=()=>{if(visible()&&!body.hidden&&!root.hidden&&valid(plan))action();else refresh();};
    return {button,number,name,info,i};
  });
  const back=document.createElement("button");
  back.type="button";back.id="coachBack124";back.textContent="Return to plan";
  back.onclick=resume;
  let plan,home,summary,request=0,loading=false,lessonOpen=false;
  const visible=()=>active()&&!window.inMatch&&!document.hidden&&!el("home").classList.contains("hidden");
  const current=()=>active()&&valid(plan);
  function remember(){if(current())save("plan124",plan);}
  function refresh(){
    if(!visible())return;
    root.hidden=!el("welcome84").hidden;
    if(root.hidden)return;
    const data=home||window.academyHome84;
    const results=activity124(data?.history,summary||window.sprint124Summary,pacific.format(Date.now()));
    const saved=get("plan124");
    if(!loading||!valid(plan)){
      if(valid(saved))plan=saved;
      else{
        const {key,why}=focus124({now:Date.now(),reviews:get("memory85"),played:get("played"),
          history:data?.history,archive:get("puzzles99"),check:get("journey123"),goal:Number(el("goal84").value)});
        plan={day:date(),key,why,lesson:lessonFor(key,data?.rating||get("rating",800)),ids:[],done:[]};
      }
    }
    const [title,cue,,,boss]=themes[plan.key];
    const n=plan.done.length,done=[n===3,!!plan.studied,!!plan.played],score=done.filter(Boolean).length;
    label.textContent=score===3?"Coach · Plan complete":"Coach · "+(score?score+"/3 complete":"~8 min");
    heading.textContent=title;
    facts.textContent=results||cue;
    reason.textContent=plan.why+(results?" "+cue:"");
    const items=[["Three puzzles",n+"/3 clean · ~3 min"],["Lesson",courses[plan.lesson][1]+" · ~2 min"],["Practice match",partners[boss]+" · ~3 min"]];
    for(const {button,number,name,info,i} of controls){
      button.classList.toggle("done124",done[i]);
      button.classList.toggle("next124",i===done.indexOf(false));
      button.disabled=loading;
      number.textContent=done[i]?"✓":String(i+1);
      name.textContent=items[i][0];
      info.textContent=done[i]?"Complete · Play again":items[i][1];
    }
    status.textContent=loading?"Preparing your puzzles…":score===3?"Well played. Your next plan arrives tomorrow.":
      "Solve without hints or mistakes. Play the bot at your own pace.";
  }
  toggle.onclick=()=>{
    body.hidden=!body.hidden;
    toggle.setAttribute("aria-expanded",String(!body.hidden));
    expand.textContent=body.hidden?"View plan":"Close";
    if(!body.hidden)refresh();
  };
  function resume(){
    if(!active()||window.inMatch)return;
    window.page("home");
    requestAnimationFrame(()=>{
      if(!visible()||!root.getClientRects().length)return;
      const next=root.querySelector(".next124")||toggle;
      next.focus({preventScroll:true});
      next.scrollIntoView({block:"nearest"});
    });
  }
  async function workout(){
    const ticket=++request;
    loading=true;refresh();
    try{
      const bank=await puzzles();
      if(ticket!==request||!visible()||!current())return;
      const wins=loadWins();
      let rows=plan.ids.map(id=>bank.find(r=>r[0]===id));
      if(!rows.length||rows.some(r=>!r)){
        const rating=window.academyPuzzle97?.()?.rating||1000;
        rows=pick124(bank,plan.key,rating,wins,plan.day,safetyIds);
        if(rows.length!==3)throw Error("Practice set unavailable");
        plan.ids=rows.map(r=>r[0]);plan.done=[];
      }
      const pending=rows.filter(r=>!plan.done.includes(r[0]));
      remember();
      const bound=plan;
      startPlan84(pending.length?pending:rows,id=>{
        if(!active()||!valid(bound)||bound.done.includes(id))return;
        bound.done.push(id);
        save("plan124",bound);
      },resume,"Coach · "+themes[plan.key][0]);
    }catch{
      if(ticket===request&&visible())status.textContent="Couldn’t open your puzzles. Check your connection and try again.";
    }finally{
      if(ticket===request){
        loading=false;
        for(const {button} of controls)button.disabled=false;
      }
    }
  }
  function lesson(){
    const prior=get("bookmark"),id=plan.lesson;
    if(prior?.ply>0&&prior.id!==id&&!confirm("Replace your saved lesson position with this lesson?"))return;
    remember();
    window.resumeLesson85(prior?.id===id?prior:{id,ply:0,assisted:false});
    lessonOpen=true;
  }
  function match(){
    if(el("amode").disabled){
      status.textContent="Finish your Comeback Challenge before starting another game.";
      return;
    }
    const mode="boss-"+themes[plan.key][4];
    const underway=el("ahistory").textContent.trim()&&!el("startSim").disabled;
    if(underway&&el("amode").value===mode&&el("apos").value==="start"){
      remember();window.page("arena");return;
    }
    if(underway&&!confirm("Replace the current practice position with a new game?"))return;
    remember();
    window.page("arena");
    el("amode").value=mode;
    el("aside").value="w";el("apos").value="start";
    el("areset").click();
  }
  window.addEventListener("mastery84",()=>{
    if(current()&&!el("lab").classList.contains("hidden")&&el("topic").textContent===courses[plan.lesson][1]&&!el("tip").hidden){
      plan.studied=true;remember();
      if(lessonOpen)el("continue").before(back);
    }
  });
  window.addEventListener("practiceFinished",({detail})=>{
    if(current()&&detail?.name?.startsWith("vs ")&&el("amode").value==="boss-"+themes[plan.key][4]){
      plan.played=true;remember();
    }
  });
  window.addEventListener("home84",({detail})=>{home=detail;refresh();});
  window.addEventListener("sprint124Updated",({detail})=>{summary=detail;refresh();});
  window.addEventListener("lessonStep85",()=>back.remove());
  window.addEventListener("visit",()=>{request++;loading=lessonOpen=false;back.remove();});
  window.addEventListener("identityChanged",()=>{
    request++;loading=lessonOpen=false;back.remove();home=summary=plan=null;
    root.hidden=true;body.hidden=true;heading.textContent=facts.textContent=reason.textContent="";
  });
  return refresh;
}
