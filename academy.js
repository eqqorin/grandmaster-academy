import { puzzles } from "./library-data.js?v=76";
import { mountPuzzles99, recordPuzzle99 } from "./puzzle-log99.js?v=170";
import { PuzzleFlow } from "./puzzle-flow97.js?v=156";
import { catalog97, loadExtra97 } from "./extra97.js?v=97";
import { campaignClock } from "./campaign-clock.js";
import { Chess } from "./assets/chess.mjs";
import { finals264, finalKey264, openFinal264, markFinal264, drillCues264 } from "./skills264.mjs";
import { courses, sections, examPositions } from "./courses.js?v=83";
import "./repertoire.js";
const el = (id) => (globalThis.academyViews ?? document).getElementById(id);
const node = (tag, text, click) => {
  let n = document.createElement(tag);
  n.textContent = text;
  if (click) n.onclick = click;
  return n;
};
const day = (offset = 0) => {
  let d = new Date();
  d.setDate(d.getDate() - offset);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join("-");
};
const state = { wins: {}, tries: {}, days: {}, rating: 1000 };
let flow, reviewing = false, loadingPack, waitingTurn, labTurn = 0, puzzleLoadFailed=false;
const queueKey = "gm84:" + window.academyLocalProfile + ":lab97";
const saveQueue = () => {
  try { localStorage.setItem(queueKey, JSON.stringify(flow.snapshot)); }
  catch { el("mastery97").textContent = "Skipped positions will be remembered for this visit only."; }
};
try {
  Object.assign(state, JSON.parse(localStorage.getItem("gm-study")));
} catch {}
const persist = () => {
  try {
    localStorage.setItem("gm-study", JSON.stringify(state));
    window.dispatchEvent(new Event("score124"));
  } catch {
    el("outcome").textContent =
      "Browser storage full or disabled. Export your data.";
  }
};
// Freeze prior earned credit once, without treating migration as training today.
if (!state.migrated) {
  try {
    const read = (k) =>
      Object.entries(JSON.parse(localStorage.getItem(k) || "{}"));

    for (const [id, r] of read("gm-academy-v1"))
      if (r.level > 0) {
        state.wins["opening-" + id] = "legacy";

      }
    for (const [id, r] of read("gm-tactics-v3"))
      if (r.clean) {
        state.wins["basic-" + id] = "legacy";

      }
    for (const [id, r] of read("gm-catalog-progress"))
      if (r.level > 0) {
        state.wins["line-" + id.split("|").at(-1)] = "legacy";

      }
    if (
      JSON.parse(localStorage.getItem("gm-coach-v1") || "{}").assessment?.length
    ) {
      state.wins.assessment = "legacy";

    }

    state.migrated = true;
    persist();
  } catch {}
}

function unlock() {
  for (const [id, value, label, threshold] of [
    ["themeChoice", "aurora", "Aurora", 30],
    ["pieceChoice", "etched", "Gilded relief", 80],
    ["themeChoice","obsidian","Obsidian palace",250],
    ["themeChoice","imperial","Imperial gold",500],
  ]) {
    const menu = el(id);
    if (!menu.querySelector('[value="' + value + '"]')) {
      menu.add(new Option(label, value));
      try {
        if (
          Object.values(
            JSON.parse(localStorage.getItem("gm-appearance") || "{}"),
          ).includes(value)
        )
          menu.value = value;
      } catch {}
    }
  }
}
window.reward = (id) => {
  if (!state.wins[id] && !flow?.won(id)) {
    state.wins[id] = day();
    state.days[day()] = (state.days[day()] || 0) + 1;
    persist();
    unlock();
  }
};
unlock();
const tips = {
  fork: "One piece attacks two targets. Look for checks that also hit valuable material.",
  pin: "Line up a defender with a more valuable target behind it. Can the defender legally move?",
  skewer:
    "Force the front target away with a threat, exposing the piece behind it.",
  discoveredAttack:
    "Move a blocker with tempo to open a line for a second attacker.",
  sacrifice: "Calculate the forcing continuation before offering material.",
  rookEndgame:
    "Compare active rook checks with pushing the passer. Watch for a cut-off king.",
  pawnEndgame:
    "Count pawn races and king moves. A spare pawn tempo can change the opposition.",
  mateIn1: "Cover the escape squares and give check.",
  mateIn2: "Force a reply and mate on your next turn.",
  mateIn3: "Calculate three checks or threats and the two best replies.",
};
const extraTips = {
  hangingPiece: "Check every attack and defense before capturing a loose piece.",
  deflection: "Find a move that forces a defender away from its job.",
  attraction: "Draw a target onto a square where the next move gains time.",
  clearance: "Free a square or line for a better placed piece.",
  interference: "Block the line between a defender and its target.",
  quietMove: "Consider a threat that wins without an immediate check or capture.",
  defensiveMove: "Identify the threat, then compare ways to stop it.",
  endgame: "Compare king activity, pawn races and forcing moves.",
  tactics: "Check both sides for checks, captures and threats.",
};
const title = (t) =>
  t.replace(/([A-Z0-9])/g, " $1").replace(/^./, (s) => s.toUpperCase());
for (const k in tips) el("motif").add(new Option(title(k), k));
let exam = [],
  pool = [],
  item,
  game,
  step,
  selected,
  assisted,
  flipped,
  finished,
  chapter = -1;
const key = () => item[0];
const speed = campaignClock(el("campaignClock"), state);
let timedEvent = null, inLab = false;
document.addEventListener("visibilitychange", () => speed.visibility(inLab && !document.hidden));
const attempts = () => Object.entries(state.tries);
function stats() {
  const data = Object.create(null);
  for (const [, r] of attempts()) {
    const s = (data[r.theme] ??= { miss: 0, total: 0, passed: 0 });
    s.miss += r.errors;
    s.total += r.total;
    s.passed += r.clean;
  }
  return Object.entries(data).sort((a, b) => b[1].miss - a[1].miss);
}
function fold(parent,label,open=false) {
  const group = node("details","");
  group.className = "fold78";
  group.append(node("summary",label));
  group.open = open;
  parent.append(group);
  return group;
}

export function dailyQuests123(){
  const today=day(), wins=state.days[today]||0;
  const lessons=courses.filter((_,i)=>state.wins["unit"+i]===today).length;
  const trio=dailyTrial();
  const pending=trio.filter(row=>!state.questClaims?.[today+":daily:"+row[0]]);
  function mission(id,label,count,target,start){

    const unavailable=id==="trio"&&trio.length!==3
      ? puzzleLoadFailed||flow?"Puzzles unavailable. Reconnect and reload.":"Loading puzzles…"
      : "";
    return {id,label,count:Math.min(count,target),target,day:today,unavailable,start:()=>{
      if(day()===today&&!window.inMatch)start();
    }};
  }
  const practice=()=>window.openPuzzleLab97();
  return [
    mission("practice","Master new exercises",wins,3,practice),
    mission("course","Complete a new course exercise",lessons,1,()=>nextLesson().open()),
    mission("challenge","Master five new exercises",wins,5,practice),
    mission("trio","Daily trio",trio.length-pending.length,3,()=>{
      if(trio.length!==3)return;
      const rows=pending.length?pending:trio;
      battle={title:"Daily trio",daily:true,date:today,rows};
      exam=rows.slice();chapter=-1;item=exam[0];restart();page("lab");
    })
  ];
}
function progress() {
  let streak = 0;
  const start = state.days[day()] ? 0 : 1;
  while (state.days[day(start + streak)]) streak++;
  const box = el("metrics");
  const expanded = new Set([...box.querySelectorAll("details[open]")].map(b=>b.firstChild.textContent));
  box.replaceChildren();
  const strengths = node("article", "");
  strengths.className = "panel";
  strengths.append(node("h3","Skills by topic"),node("p","Complete five exercises in a topic to see your clean solve rate."));
  const evidence = stats();
  for (const [label, themes] of [
    ["Tactical awareness",["fork","pin","skewer","discoveredAttack"]],
    ["Calculation",["mateIn2","mateIn3","sacrifice"]],
    ["Checkmating",["mateIn1","mateIn2","mateIn3"]],
    ["Endgame technique",["pawnEndgame","rookEndgame"]]
  ]) {
    const records = evidence.filter(([theme]) => themes.includes(theme));
    const total = records.reduce((n,[,v])=>n+v.total,0);
    const clean = records.reduce((n,[,v])=>n+v.passed,0);
    strengths.append(node("h3",label));
    if (total < 5) { strengths.append(node("p","Unassessed · " + total + " / 5 completed exercises")); continue; }
    const score = Math.max(0,Math.min(100,Math.round(100*clean/total)));
    const bar = node("progress","");
    bar.max=100; bar.value=score; bar.style.width="100%";
    bar.setAttribute("aria-label",label+" clean solve percentage");
    strengths.append(bar,node("p",score+"% clean solves · "+total+" completed exercises"));
  }
  const assessed=evidence.filter(([theme,v])=>tips[theme]&&v.total>=5).sort((a,b)=>a[1].passed/a[1].total-b[1].passed/b[1].total);
  if(assessed.length){const [weak]=assessed[0], [strong]=assessed.at(-1);strengths.append(node("h3","Recommended practice"),node("p","Priority: "+title(weak)+". "+tips[weak]),node("p","Strongest measured motif: "+title(strong)),node("button","Train your weakest skill",()=>{el("motif").value=weak;next();page("lab");}));}
  else strengths.append(node("p","Complete at least five exercises in one motif to unlock a personalized recommendation."));
  box.append(strengths);
  const resurrection = node("article","");
  resurrection.className = "panel";
  const unresolved = flow?.report().recovery || 0;
  resurrection.append(node("h3","Unfinished puzzles"),node("p",unresolved+" unresolved training puzzles. Turn previous errors into clean solves."));
  const retry = node("button","Challenge your mistakes",()=>{next(true);page("lab");});
  retry.className="primary";
  retry.disabled=unresolved===0;
  resurrection.append(retry);
  box.append(resurrection);
  const mastery = node("article","");
  mastery.className="panel";
  mastery.append(node("h3","Mastery Tree"),node("p","Master course exercises to unlock your next milestone."));
  for (const tier of ["Beginner","Intermediate","Advanced"]) {
    const ids=trackOrder.filter(i=>courses[i][0]===tier);
    const done=ids.filter(i=>state.wins["unit"+i]).length;
    const meter=node("progress","");
    meter.max=Math.max(1,ids.length); meter.value=done; meter.style.width="100%";
    meter.setAttribute("aria-label",tier+" course mastery");
    mastery.append(node("h3",tier+" · "+done+" / "+ids.length),meter);
    const pending=ids.find(i=>!state.wins["unit"+i]);
    if(pending!==undefined) mastery.append(node("button","Continue "+tier,()=>unit(pending)));
  }
  box.append(mastery);
  const bosses=node("article","");
  bosses.className="panel";
  bosses.append(node("h3","Boss Trials"),node("p","Defeat themed tactical challenges with three clean solves. These are puzzle trials, not full opponent games."));
  for(const [name,theme,target] of [["The Forkmaster","fork",900],["The Iron Rook","rookEndgame",1300],["The Shadow King","mateIn2",1700],["The Immortal","mateIn3",2100]]) {
    const trial=pool.filter(r=>r[4]===theme).sort((a,b)=>Math.abs(a[3]-target)-Math.abs(b[3]-target)).slice(0,3);
    const remaining=trial.filter(r=>!state.wins[r[0]]);
    const button=node("button",name+" · "+(trial.length-remaining.length)+" / "+trial.length,()=>{
      exam=(remaining.length?remaining:trial).slice(); chapter=-1; item=exam[0]; restart(); page("lab");
    });
    button.disabled=trial.length!==3;
    bosses.append(button);
  }
  box.append(bosses);

  const cleanCount=Object.keys(state.wins).length + attempts().reduce((n,[id,r])=>
    n+(id.startsWith("extra97-") && Number.isInteger(r.mastered) ? r.mastered : 0),0);
  const courseCount=courses.filter((_,i)=>state.wins["unit"+i]).length;
  box.replaceChildren(node("h3",cleanCount+" mastered exercises · "+courseCount+" lessons"),
    node("p",streak+" day streak · "+Object.keys(state.days).length+(Object.keys(state.days).length===1?" training day":" training days")),
    node("button","Academy Climb",()=>page("paths")));
  for(const [label,cards] of [
    ["Practice and mistakes",[resurrection,mastery,bosses]],
    ["Training strengths",[strengths]],

  ]) fold(box,label,expanded.has(label)).append(...cards);
  const log = fold(box,"Training history",expanded.has("Training history"));
  log.append(
    node("button", "Choose appearance", () => page("settings")),
    node("h3", "Training history · new clean solves"),
  );
  for (let i = 0; i < 7; i++)
    log.append(node("p", day(i) + "  ·  " + (state.days[day(i)] || 0)));
  for (const [k, s] of stats())
    log.append(
      node(
        "p",
        title(k) +
          " · " +
          s.passed +
          " clean / " +
          s.total +
          " completed · " +
          s.miss +
          " wrong moves",
      ),
    );
}
function plan() {
  const weak = stats().filter(([t,s]) => tips[t] && s.miss > s.passed);
  const target = weak[0]?.[0] || Object.keys(tips)[new Date().getDate() % Object.keys(tips).length];
  const i = nextCourse();
  const misses = flow?.report().recovery || 0;
  const root = el("focusPlan");
  root.replaceChildren(
    node("h3", "Your personalized practice"),
    node("p", weak.length ? "Priority: " + title(target) + " — based on your recorded mistakes." : "Today's focus: " + title(target)),
    node("p", tips[target]),
    node("button", "Train " + title(target), () => {
      el("motif").value = target;
      next();
      page("lab");
    })
  );
  if (misses) root.append(node("button", "Recover mistakes · " + misses, () => { next(true); page("lab"); }));
  if (i >= 0) root.append(node("button", "Continue lesson · " + courses[i][1], () => unit(i)));
  else root.append(node("button", "Review practical exams", () => page("paths")));
}
function dailyTrial(){
 const seed=day().split("-").reduce((v,n)=>v*100+Number(n),0);
 return pool.length<3?[]:Array.from({length:3},(_,i)=>pool[(seed*19+i*131)%pool.length]);
}
let battle=null;
const trackOrder=sections.flatMap(({groups})=>groups.flatMap(([,ids])=>ids));
const mastered=id=>!!state.wins["unit"+id];
const nextCourse=()=>trackOrder.find(id=>!mastered(id))??-1;
let currentTier=null;

// Preserve earned study credit when the final assessment bank changes.
const basics204=[["Your first move","White moves first. Letters along the bottom and numbers up the side name each square. Tap the pawn on e2, then e4. A pawn can move two squares on its first move if both are clear.",null,"e4"],["Capture diagonally","Pawns move straight forward but capture one square diagonally. Take the black pawn on d5 with your pawn on e4.","7k/8/8/3p4/4P3/8/8/K7 w - - 0 1","exd5"],["The rook","A rook slides straight along a row or column. It cannot jump. Move the rook from a2 up to a7 to capture the pawn.","7k/p7/8/8/8/8/R7/6K1 w - - 0 1","Rxa7"],["The bishop","A bishop travels diagonally and stays on its starting color. Trace the diagonal from c1 to the pawn on g5. Capture it.","7k/8/8/6p1/8/8/8/2B3K1 w - - 0 1","Bxg5"],["The knight","Knights jump over other pieces. Move two squares forward and one sideways. Bring the knight from g1 to f3.",null,"Nf3"],["The queen","The queen combines a rook’s straight lines with a bishop’s diagonals. Move the queen from d1 to h5 and capture the pawn.","6k1/8/8/7p/8/8/8/3Q2K1 w - - 0 1","Qxh5"],["Keep your king safe","The king moves one square in any direction, never into attack. The black rook attacks the e-file. Step from e1 to d1 to escape check.","4r2k/8/8/8/8/8/8/4K2R w - - 0 1","Kd1"],["Castle to safety","When the king and rook have never moved, the path is clear and the king starts, crosses and lands on safe squares, you can castle. Move the king from e1 to g1. The rook follows.","4k3/8/8/8/8/8/8/4K2R w K - 0 1","O-O"],["Your first checkmate","Checkmate wins the game. The king is attacked and there is no legal escape. Move the queen from g6 to g7. Your king on f6 protects her.","7k/8/5KQ1/8/8/8/8/8 w - - 0 1","Qg7#"]];
const stages204=[["100–299","Meet the pieces","Learn to move, capture, castle and give checkmate.","Play without a clock. Before every move, point out both kings and say which piece your opponent just attacked.",["a0","a1","a2","a3","a4","a5","a6","a7","a8"]],["300–499","Finish your first game","Open the center, get out of check and learn promotion.","Play three slow games. Check whether every piece you move is safe on its new square.",[0,6,5,7,18]],["500–699","Protect your king","Develop your knights and bishops. Stop early mates and convert a material lead.","Play 15+10. Review the first free piece you gave away and find a safer move.",[1,2,3,19,14]],["700–899","Win loose pieces","Scan for checks, captures and threats. Look for forks and skewers before you trade.","Review one missed tactic from each of five games and replay it the following day.",[28,29,9,4]],["900–1099","Calculate pawn races","Count moves to promotion and compare king routes before trading down.","Play a pawn ending from each side. Predict the result before your first move.",[12,11,8,13]],["1100–1299","Build mating nets","Remove escape squares and combine heavy pieces with knights.","Before sacrificing, write down the strongest defense. Compare it with game review.",[20,21,15,22]],["1300–1499","Create a second threat","Use decoys and deflections to overload a defender. Find counterplay when under pressure.","Annotate three critical positions without an engine, then check the missed replies.",[10,25,26,30]],["1500–1699","Defend difficult endings","Learn the Philidor defense and decide when to break a blockade or race a passer.","Practice a rook ending against a partner from both sides, then explain the defensive setup.",[16,17,35,36]],["1700–1899","Calculate forcing lines","Compare sacrifices with quiet alternatives. Verify the final position of each line.","Calculate three candidate moves on paper. Check the first move where your line and the engine diverged.",[27,31,32,37]],["1900–2099","Master precision","Coordinate bishop and knight. Learn when to allow a promotion and how to preserve a tempo.","Start from each final position with the board flipped and explain why the defense fails.",[23,24,33,34]],["2100–2299","Find the quiet resource","Improve your worst piece and restrict the opponent before committing to a forcing line.","Analyze a slow game without assistance. Record a positional plan, a tactical refutation and a better alternative.",[38,39]],["2300–2400","Prove the line","Five original mate-in-three studies. Your first attempt is recorded separately from practice replays.","Play a serious classical game, annotate it independently and compare with a stronger player or engine. Repeat with your weakest phase.",["x0","x1","x2","x3","x4"]]];
function lesson204(id){
  if(typeof id==="number")return courses[id].slice(1);
  const index=Number(id.slice(1));
  if(id[0]==="a")return basics204[index];
  const [,fen,line,explanation]=finals264[index];
  return ["Calculation test "+(index+1),"Force mate in three moves. Calculate the strongest defense before you start.",fen,line,{explanation}];
}
const key204=id=>typeof id==="number"?"unit"+id:id[0]==="x"?finalKey264(Number(id.slice(1))):"climb204-"+id;
function row204(id,range){
  const [name,idea,fen,line,notes]=lesson204(id);
  const g=new Chess(fen||undefined);
  return [key204(id),g.fen(),line.split(" ").map(m=>g.move(m).lan),range,name,idea,notes?.explanation,notes?.coaching];
}
function climb204(){
 const root=el("climb204");
 const passed=id=>!!state.wins[key204(id)]||!!state.wins["climb204-"+id];
 const pending=stages204.findIndex(stage=>!stage[4].every(passed));
 root.replaceChildren(node("small","LEARN CHESS   /   100–2400"),node("h2","Academy Climb"),
  node("p","New to chess? Start with the first move. The numbers guide your study and do not change your Elo. Complete each board without mistakes to mark it mastered."));
 const start=(i,ids)=>{
   if(window.inMatch||!ids.length)return;
   const [range,name]=stages204[i];
   const rows=ids.map(id=>row204(id,range));
   battle={climb:true,title:name,rows,onDone:()=>page("paths")};
   chapter=-1;exam=rows.slice();item=exam[0];restart();page("lab");
 };
 if(pending>=0){
   const ids=stages204[pending][4].filter(id=>!passed(id));
   const go=node("button",(pending===0&&ids.length===9?"Start":"Continue")+" · "+lesson204(ids[0])[0],()=>start(pending,ids));
   go.className="primary";root.append(go);
 }else root.append(node("strong","All boards mastered. Review an online game to choose your next focus."));
 for(const [i,[range,name,idea,practice,ids]] of stages204.entries()){
   const box=document.createElement("details"),count=ids.filter(passed).length;
   box.open=i===pending;
   const head=node("summary","");
   head.append(node("small",range),node("strong",name),node("span",count===ids.length?"✓ Done":count+" / "+ids.length));
   box.append(head,node("p",idea));
   const list=node("div","");
   for(const id of ids){
     const key=key204(id),attempt=state.tries[key],isFinal=String(id).startsWith("x");
     const label=!isFinal?"":attempt?.firstLook==="solved"?" · First try correct":
       attempt?" · Practice replay":state.wins["climb204-"+id]?" · Prior credit":"";
     list.append(node("button",(passed(id)?"✓ ":"")+lesson204(id)[0]+label,()=>start(i,[id])));
   }
   box.append(list,node("h3","Try it in a game"),node("p",practice),node("button","Practice arena",()=>page("arena")));
   root.append(box);
 }
}

function syllabus(){
  const b=el("syllabus");
  const overview=node("article","");
  overview.className="panel";
  const total=trackOrder.filter(mastered).length;
  const meter=node("progress","");
  meter.max=courses.length;
  meter.value=total;
  meter.setAttribute("aria-label","Course completion");
  const eyebrow=node("small","Learning path");
  eyebrow.className="over88";
  overview.append(eyebrow,node("h2","Lessons"),node("p",total+" of "+courses.length+" lessons mastered"),meter);
  const levels=node("div","");
  levels.className="levels83";
  levels.role="group";
  levels.setAttribute("aria-label","Lesson difficulty");
  const area=node("div","");
  area.className="topics83";
  const intro=node("p","");
  intro.className="levelNote83";
  b.replaceChildren(overview,levels,intro,area);
  const next=nextCourse();
  currentTier??=courses[next]?.[0]||"Beginner";
  function show(section){
    const {tier,blurb,groups}=section;
    currentTier=tier;
    const ids=groups.flatMap(([,rows])=>rows);
    const pending=ids.find(i=>!mastered(i));
    for(const tab of levels.children)tab.setAttribute("aria-pressed",String(tab.dataset.tier===tier));
    overview.querySelector("button")?.remove();
    if(pending!==undefined){
      const resume=node("button","",()=>unit(pending));
      resume.append(node("small",total?"Continue learning":"Start learning"),node("strong",courses[pending][1]));
      overview.append(resume);
    }
    intro.textContent=blurb;
    area.replaceChildren();
    for(const [name,rows] of groups){
      const count=rows.filter(mastered).length;
      const part=fold(area,name,rows.includes(pending));
      part.setAttribute("name","lesson-topic");
      const summary=part.querySelector("summary");
      part.ontoggle=()=>{
        if(part.open && part.isConnected && summary.getBoundingClientRect().top<0)
          summary.scrollIntoView({block:"center"});
      };
      const order=node("i",String(groups.findIndex(g=>g[0]===name)+1).padStart(2,"0"));
      order.setAttribute("aria-hidden","true");
      summary.prepend(order);
      part.classList.toggle("done88",count===rows.length);
      summary.append(node("small",count+" / "+rows.length));
      const list=node("div","");
      list.className="library";
      for(const id of rows){
        const [,title,,fen,line,meta]=courses[id];
        const steps=(line.split(" ").length+1)/2;
        const button=node("button","",()=>unit(id));
        button.className="lesson";
        button.dataset.unit=id;
        const side=fen?.split(" ")[1]==="b"?"Black":"White";
        const done=mastered(id);
        button.dataset.status=done?"done":id===pending?"next":"ready";
        const emblem=node("i",done?"✓":id===pending?"":String(ids.indexOf(id)+1));
        emblem.setAttribute("aria-hidden","true");
        const metaLine=steps+(steps===1?" move":" moves")+(meta?.rating?" · "+meta.rating:"");
        button.append(emblem,node("b",title),node("span",side+" to move · "+metaLine));
        if(done||id===pending)button.append(node("small",done?"Mastered":"Up next"));
        list.append(button);
      }
      part.append(list);
    }
    const exams=examPositions(pool,tier);
    if(!exams.length)return;
    const remaining=exams.filter(r=>!state.wins[r[0]]);
    const start=node("button",tier+" exam · "+(exams.length-remaining.length)+" / "+exams.length,()=>{
      exam=remaining.length?remaining:exams;
      chapter=-1;
      item=exam[0];
      restart();
      page("lab");
    });
    start.className="exam83";
    start.disabled=pending!==undefined;
    area.append(start);
    const note=pending!==undefined?"Master the lessons in this level to unlock its exam.":
      remaining.length?"Solve without hints or mistakes.":"✓ Level complete · Replay the exam anytime.";
    area.append(node("small",note));
  }
  for(const section of sections){
    const ids=section.groups.flatMap(([,rows])=>rows);
    const tab=node("button",section.tier,()=>show(section));
    const icon=window.academyPiece(({Beginner:5,Intermediate:4,Advanced:1})[section.tier]);
    tab.prepend(icon);
    tab.append(node("small",ids.filter(mastered).length+" / "+ids.length));
    tab.dataset.tier=section.tier;
    levels.append(tab);
  }
  show(sections.find(row=>row.tier===currentTier));
}
function bookmark85(clear=false){
  if(chapter<0 || !window.academyLocalProfile)return;
  const storage="gm84:"+window.academyLocalProfile+":bookmark";
  window.dispatchEvent(new Event("lessonStep85"));
  try{
    if(clear)localStorage.setItem(storage,JSON.stringify({id:-1,ply:0,assisted:false}));
    else localStorage.setItem(storage,JSON.stringify({id:chapter,ply:step,assisted:!!assisted}));
  }catch{}
}
window.resumeLesson85=(bookmark)=>{
  if(window.inMatch||!courses[bookmark?.id])return;
  unit(bookmark.id);
  if(bookmark.ply<0 || bookmark.ply>=item[2].length || bookmark.ply%2!==0)return;
  for(const m of item[2].slice(0,bookmark.ply))game.move(m);
  step=bookmark.ply;
  assisted=bookmark.assisted;
  if(assisted)speed.invalidate();
  if(step)el("outcome").textContent="Resumed · "+((chapter>=0 && !exam.length || battle?.climb) && item[7]?.[step/2-1] || "Find the continuation.");
  bookmark85();draw();
};
function unit(i) {
  if(window.inMatch)return;
  currentTier=courses[i][0];
  const [tier, name, idea, fen, line] = courses[i],
    g = new Chess(fen || undefined);
  exam = [];
  chapter = i;
  item = [
    "unit" + i,
    g.fen(),
    line.split(" ").map((s) => g.move(s).lan),
    tier,
    name,
    idea,
    courses[i][5]?.explanation,
    courses[i][5]?.coaching,
  ];
  restart();
  page("lab");
}
function labMode() {
  return !!item && chapter < 0 && !exam.length && !battle && !timedEvent;
}
mountPuzzles99(() => labMode() && !finished ? item[1] : "");
function logLab(result, wrong, moves = item[2]) {
  if (!labMode()) return;
  recordPuzzle99({fen:item[1],moves,title:title(item[4]),rating:item[3],
    mode:reviewing ? "Recovery" : "Puzzle Lab"},result,wrong);
}
function scheduleNext() {
  const turn = labTurn;
  // Finish the current move handler, then replace the board before the next
  // paint. A navigation, restart or manually requested puzzle wins any race.
  queueMicrotask(() => {
    if (turn === labTurn && inLab && labMode() && !window.inMatch && finished) next(reviewing);
  });
}
function labStats() {
  const visible = labMode();
  el("flow97").hidden = !visible;
  el("puzzleModes97").hidden = !visible;
  if (!visible || !flow) return;
  const report = flow.report();
  const theme = finished ? item[4] : reviewing ? "" : el("motif").value;
  const group = report.motifs.find(m => m.theme === theme);
  const stats = group || report;
  el("rating97").textContent = "Puzzle rating · " + report.rating;
  el("rating97").setAttribute("title","Personal training estimate based on first attempts and puzzle difficulty; not competitive Elo.");
  el("mastery97").textContent = (group ? title(theme) : "All themes") + " · " +
    stats.mastered.toLocaleString() + " / " + stats.total.toLocaleString() + " mastered";
  el("recovery97").hidden = reviewing || !report.recovery;
  el("recovery97").textContent = "Review mistakes (" + report.recovery + ")";
}
window.academyPuzzle97 = () => flow?.report() || {
  rating:state.rating, mastered:0, total:0, recovery:0, motifs:[]
};
// The home preview and coaching reports share totals with Puzzle Lab.
// Fetch only the manifest on these routes. Position packs stay on demand.
const catalogViews=new Set(["home","lab","progress","coach","paths"]);
const needsCatalog=()=>catalogViews.has(window.academyViews?.current ?? "home");
let catalogReady;
function catalog() {
  if (!catalogReady) catalogReady = catalog97().then(({sets}) => {
    flow.catalog = sets;
    if (!sets.length) catalogReady = null;
    for (const [theme, tip] of Object.entries(extraTips)) {
      if (!tips[theme] && sets.some(s => s.motifs[theme])) {
        tips[theme] = tip;
        el("motif").add(new Option(title(theme), theme));
      }
    }
    labStats();
  }).catch(() => { catalogReady = null; });
  return catalogReady;
}
// Load one relevant pack at a time. Never put expansion rows into the fixed
// course/exam pool or block gameplay on an optional network request.
async function loadPack(options) {
  await catalog();
  if (loadingPack) {
    await loadingPack;
    if (flow.choose(options)) return;
  }
  const set = flow.pack(options);
  if (!set) return;
  loadingPack = loadExtra97(set.name).then(rows => {
    if (rows?.length === set.count) flow.add(rows, set.name);
  }).catch(() => {}).finally(() => { loadingPack = null; });
  await loadingPack;
}
async function next(review = false) {
  if (!flow || window.inMatch) return;
  const turn = ++labTurn;
  const options = {review, target:Number(el("labDifficulty").value) || state.rating,
    theme:review ? "" : el("motif").value, previous:item?.[0]};
  let chosen = flow.choose(options);
  let repeated = false;
  if (!chosen) {
    waitingTurn = turn;
    el("outcome").textContent = "Checking for more positions…";
    await loadPack(options);
    if (turn !== labTurn || window.inMatch) return;
    waitingTurn = undefined;
    chosen = flow.choose(options);
    if (!chosen) {
      if (flow.pack(options)) {
        el("outcome").textContent = "Couldn’t load the next puzzle. Reconnect and try again.";
        return;
      }
      chosen = flow.choose(options, true);
      if (!chosen) {
        el("outcome").textContent = review
          ? (flow.report().recovery ? "Reconnect to review the remaining mistakes." : "No unresolved mistakes.")
          : "This theme is unavailable offline. Choose Adaptive mix or reconnect.";
        return;
      }
      flow.reset(options);
      repeated = true;
    }
  }
  exam = [];
  chapter = -1;
  reviewing = review;
  item = chosen;
  flow.mark(chosen, review);
  restart();
  saveQueue();
  if (repeated && !review) el("outcome").textContent = "All available positions seen. Starting another round.";
  if (!review && Math.abs(chosen[3] - options.target) > 180) void loadPack(options);
}
window.openPuzzleLab97 = () => {
  if (window.inMatch) return;
  if (!labMode() || reviewing || finished) {
    el("motif").value = "";
    el("labDifficulty").value = "";
    if (item) next();
  }
  page("lab");
};
function restart(challenge = null) {
  if (!item) return;
  labTurn++;
  timedEvent = challenge;
  if(!exam.length || !battle?.rows.includes(item)) battle=null;
  if (!labMode()) reviewing = false;
  const banner=el("battleBanner"); banner.hidden=!battle;
  if(battle?.climb)banner.hidden=true;else if(battle) banner.textContent=battle.title+" · "+exam.length+" remaining · Solve without hints";
  game = new Chess(item[1]);
  flipped = game.turn() === "b";
  assisted = finished = false;
  selected = "";
  step = 0;
  el("level").textContent =
    chapter >= 0
      ? item[3] + " · Lesson · " + ((item[2].length+1)/2) + (item[2].length===1?" move":" moves")
      : "Puzzle " +
        key() +
        " · Difficulty " +
        item[3];
  const guided = chapter >= 0 && !exam.length;
  el("tip").hidden = !guided;
  el("spar").hidden = !guided;
  el("topic").textContent = exam.length
    ? battle?.onPass ? "Challenge" : "Practical exam · " + exam.length + " remaining"
    : chapter >= 0
      ? item[4]
      : reviewing ? "Mistake recovery" : "Puzzle lab";
  el("idea").textContent = exam.length
    ? "Calculate the best line. Solve without hints or errors to pass."
    : guided ? item[5] || tips[item[4]] : reviewing
      ? "Solve without mistakes to clear this position." : "Find the best continuation.";
  el("outcome").textContent = "";
  el("another").hidden=chapter>=0||exam.length>0;
  el("another").textContent = reviewing ? "Back to puzzles" : "Next puzzle";
  el("lessonIndex83").hidden=chapter<0&&!exam.length;
  el("continue").textContent=chapter<0?"Continue":"Next lesson";
  el("continue").hidden = true;
  if(battle?.climb){
    el("topic").textContent=item[4];el("idea").textContent=item[5];
    el("level").textContent="Academy Climb · "+item[3];
    battle.fresh=openFinal264(state,key());
    if(battle.fresh!==null){
      el("level").textContent+=battle.fresh?" · First attempt":" · Practice replay";
      if(battle.fresh)persist();
    }
  }else if(battle?.onPass&&item[0].startsWith("d264_")&&drillCues264[item[4]]){
    el("topic").textContent=title(item[4]);
    el("idea").textContent=drillCues264[item[4]];
  }
  labStats();
  draw();
  speed.begin(timedEvent, key());
  bookmark85();
  el("again").textContent = timedEvent && el("campaignClock").dataset.done === "true" ? "Practice again" : "Retry";
  if (timedEvent) requestAnimationFrame(() => {
    if (inLab && timedEvent) el("campaignClock").scrollIntoView({block:"start"});
  });
}
function draw() {
  const board = el("studyBoard"),
    last = game.history({ verbose: true }).at(-1);
  board.replaceChildren();
  el("promote").replaceChildren();
  el("toMove").textContent = finished
    ? "Complete"
    : game.turn() === "w"
      ? "White to move"
      : "Black to move";
  el("scoreSheet").textContent = game.history().join("  ");
  for (let i = 0; i < 64; i++) {
    let j = flipped ? 63 - i : i,
      s = "abcdefgh"[j % 8] + (8 - (j >> 3)),
      p = game.get(s),
      b = node(
        "button",
        p ? glyph[p.color === "w" ? p.type.toUpperCase() : p.type] : "",
        () => tap(s),
      );
    b.dataset.square=s;
    b.className =
      "sq " +
      (((j >> 3) + (j % 8)) % 2 ? "dark" : "light") +
      (p?.color === "w" ? " white" : " black");
    if (last && [last.from, last.to].includes(s)) b.classList.add("last");
    b.setAttribute(
      "aria-label",
      s +
        (p
          ? " " +
            (p.color === "w" ? "white " : "black ") +
            {
              p: "pawn",
              r: "rook",
              k: "king",
              n: "knight",
              b: "bishop",
              q: "queen",
            }[p.type]
          : ""),
    );
    let c = node("span", s);
    c.className = "coord";
    b.append(c);
    board.append(b);
  }
  if (selected) markSelection(); // A board flip preserves the selected piece.
}
function markSelection() {
  const targets = new Set(game.moves({square: selected, verbose: true}).map(m => m.to));
  for (const tile of el("studyBoard").children) {
    tile.classList.toggle("selected", tile.dataset.square === selected);
    tile.classList.toggle("legal", targets.has(tile.dataset.square));
  }
}
function tap(s) {
  if (finished) return;
  if (game.get(s)?.color === game.turn()) {
    el("promote").replaceChildren();
    if (selected === s) return;
    selected = s;
    markSelection();
    return;
  }
  if (!selected) return;
  const moves = game
    .moves({ square: selected, verbose: true })
    .filter((m) => m.to === s);
  el("promote").replaceChildren();
  if (moves.length > 1)
    for (const m of moves)
      el("promote").append(node("button", m.san, () => submit(m)));
  else if (moves.length) submit(moves[0]);
  else el("outcome").textContent = "Illegal move. Choose a marked square.";
}
function submit(m) {
  const r = (state.tries[flow?.recordKey(key()) || key()] ??= {
    theme: chapter >= 0 || battle?.climb ? "courses" : item[4],
    total: 0,
    errors: 0,
    clean: 0,
  });
  selected = "";
  game.move(m);
  if (m.lan !== item[2][step] && !game.isCheckmate()) {
    if(battle?.climb)markFinal264(state,key(),battle.fresh,false);
    battle?.onMiss?.(key());
    logLab("miss", m.san);
    game.undo();
    window.academySound?.play("incorrect");
    if (labMode() && !reviewing) flow?.rateFirst(key(), false);
    r.errors++;
    flow?.recovery(key(), true);
    assisted = true;
    bookmark85();
    speed.invalidate();
    persist();
    el("outcome").textContent =
      "That move is legal. Try a different line.";
    labStats();
    draw();
    return;
  }
  window.academySound?.move(m);
  step++; // Record the verified line below.
  if (step < item[2].length && !game.isGameOver()) {
    let reply = game.move(item[2][step++]);
    window.academySound?.move(reply,165);
    bookmark85();
    if(!timedEvent){checkpoint286(false);persist()}
    el("outcome").textContent =
      "Opponent played " + reply.san + ". " + (chapter>=0 && !exam.length && item[7]?.[step/2-1] || "Find the continuation.");
  } else {
    finished = true;
    if(!timedEvent)checkpoint286(true);
    window.academySound?.delayed?.("win",160);
    bookmark85(true);
    // Ordinary Lab solves already emit solved123 through previousPuzzle97.
    if (!labMode()) window.dispatchEvent(new Event(chapter>=0 || exam.length ? "lessonFinished125" : "puzzleSolved125"));
    const fast = speed.finish(assisted);
    if (timedEvent) el("again").textContent = "Practice again";
    r.total++;
    if(battle?.climb)markFinal264(state,key(),battle.fresh,!assisted);
    if (labMode() && !reviewing && !assisted) flow?.rateFirst(key(), true);
    if (!assisted) {
      r.clean++;
      flow?.recovery(key(), false);
      if(battle?.daily && battle.date===day()){
        state.questClaims ||= {};
        state.questClaims[battle.date+":daily:"+item[0]]=true;
        persist();
      }
      battle?.onPass?.(key());
      window.dispatchEvent?.(new Event("mastery84"));
      if (flow?.creditExtra(key(), day())) unlock();
      else window.reward(key());
      
    }
    const line = game.history({ verbose: true }),
      last = line.at(-1);
    let fact = last.captured
      ? " The line ends by taking a " +
        { q: "queen", n: "knight", b: "bishop", p: "pawn", r: "rook" }[
          last.captured
        ] +
        " on " +
        last.to +
        "."
      : "";
    if (last.promotion) fact += " The pawn promotes on " + last.to + ".";
    if (chapter < 0 && !game.isCheckmate()) {
      const balance = line.reduce((sum, m) => {
        const v = { q: 9, r: 5, n: 3, b: 3, p: 1 };
        return (
          sum +
          (m.color === line[0].color ? 1 : -1) *
            ((v[m.captured] || 0) + (m.promotion ? v[m.promotion] - 1 : 0))
        );
      }, 0);
      if (balance > 0)
        fact +=
          " Approximate material gain over this sequence: " + balance + ".";
    }
    el("spar").hidden = false;
    if (chapter<0 && !battle?.climb) {
      el("idea").textContent = tips[item[4]] || "";
      if (!exam.length) el("topic").textContent = title(item[4]);
    }
    if(chapter>=0){
      if(item[6])el("idea").textContent=item[6];
      el("continue").textContent=followingLesson()===undefined?"Back to lessons":"Next lesson";
    }
    persist();
    el("outcome").textContent =
      (assisted
        ? chapter>=0 ? "Solved with help. Retry unaided for mastery." : "Solved on retry. "
      : fast ? "Clean solve within 30 seconds. " : "Clean solve. ") +
      (game.isCheckmate() ? "Checkmate. " : "") +
      fact;
    el("continue").hidden = false;
    if(battle?.climb){
      el("outcome").textContent=assisted?"Good recovery. Repeat this board cleanly to move on.":(item[6]||"Board mastered. "+fact);
      el("continue").textContent=assisted?"Try again":exam.length>1?"Next board":"Back to Climb";
    }
    if (labMode()) {
      logLab("solved", "", line.map(move => move.lan));
      window.previousPuzzle97?.({fen:item[1],moves:line.map(move=>move.lan),title:title(item[4])});
      labStats();
      const remaining = reviewing && flow.report().recovery;
      el("another").hidden = !remaining;
      el("continue").textContent = !reviewing ? "Next puzzle" :
        remaining ? "Next mistake" : "Back to puzzles";
      if (reviewing && !remaining) el("outcome").textContent += " Mistakes cleared.";
      else if (!reviewing || !assisted) scheduleNext();
    }
  }
  draw();
  window.motion85?.("studyBoard",game.history({verbose:true}).at(-1),flipped);
}
// Mirror only a matching exercise. Replay on a fresh board without invoking
// scoring, awarding badges, starting timers or recording duplicate attempts.
function checkpoint286(done){
  state.lab286={id:key(),fen:item[1],moves:game.history({verbose:true}).map(m=>m.lan),done,assisted:!!assisted};
}
function followLab286(cursor){
  if(!inLab||!item||timedEvent||finished||!cursor||cursor.id!==key()||cursor.fen!==item[1]||
     !Array.isArray(cursor.moves)||cursor.moves.length<=step||cursor.moves.length>item[2].length||
     typeof cursor.done!=='boolean'||typeof cursor.assisted!=='boolean')return;
  const board=new Chess(item[1]);
  for(const [i,m] of cursor.moves.entries()){
    if(typeof m!=='string'||!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m))return;
    board.move(m);
    if(m!==item[2][i]&&!(i===cursor.moves.length-1&&board.isCheckmate()))return;
  }
  if(cursor.done!==(cursor.moves.length===item[2].length||board.isGameOver())||
     !cursor.done&&cursor.moves.length%2)return;
  speed.invalidate();game=board;step=cursor.moves.length;finished=cursor.done;selected='';
  assisted=cursor.assisted;
  el('outcome').textContent=finished?'Completed on another device.':'Synced · Find the continuation.';
  if(finished){
    el('continue').hidden=false;
    el('continue').textContent=battle?.climb?(assisted?'Try again':exam.length>1?'Next board':'Back to Climb'):
      exam.length?'Continue':chapter<0?'Next puzzle':followingLesson()===undefined?'Back to lessons':'Next lesson';
  }
  draw();
}
window.addEventListener('practiceClock286',({detail:{name,value}})=>{
 if(window.inMatch||!['vision286','rush286'].includes(name)||!window.academyLocalProfile||window.academyLocalProfile==='guest')return;
 state[name]=value;
 try{localStorage.setItem("gm-study",JSON.stringify(state))}catch{}
});
window.addEventListener('reviewPosition286',({detail})=>{
 if(window.inMatch||!detail||!window.academyLocalProfile||window.academyLocalProfile==='guest')return;
 state.review286=detail;
 try{localStorage.setItem("gm-study",JSON.stringify(state))}catch{}
});
window.addEventListener('progressLive286',({detail:{changed}})=>{
 if(!changed.includes('gm-study'))return;
 const incoming=JSON.parse(localStorage.getItem('gm-study'));
 if(!incoming?.wins||!incoming.tries||!incoming.days)return;
 const prior=state.lab286;
 for(const k of Object.keys(state))delete state[k];
 Object.assign(state,incoming);
 if(inLab){
   labStats();
   if(JSON.stringify(prior)!==JSON.stringify(state.lab286))followLab286(state.lab286);
 }
 if(el('paths')?.isConnected&&!el('paths').classList.contains('hidden')){climb204();syllabus()}
 if(el('progress')?.isConnected&&!el('progress').classList.contains('hidden'))progress();
 if(el('coach')?.isConnected&&!el('coach').classList.contains('hidden'))plan();
});
function followingLesson(){
  const nextId=trackOrder[trackOrder.indexOf(chapter)+1];
  if(courses[nextId]?.[0]===courses[chapter]?.[0])return nextId;
}
el("continue").onclick = () => {
  if (exam.length) {
    if (!assisted) exam.shift();
    if (!exam.length) {
      const destination=battle?.daily?"progress":"paths";
      const finish=battle?.onDone;
      battle=null;
      if(finish)return finish();
      page(destination);
      return;
    }
    item = exam[0];
    restart(timedEvent);
    return;
  }
  if (chapter < 0) next(reviewing && flow.report().recovery > 0);
  else if (followingLesson()!==undefined) unit(followingLesson());
  else page("paths");
};
el("tip").onclick = () => {
  if (chapter >= 0 && !exam.length && game && !finished) {
    assisted = true;
    bookmark85();
    speed.invalidate();
    el("outcome").textContent =
      "Try " + new Chess(game.fen()).move(item[2][step]).san;
  }
};
el("spar").onclick = () => {
  if (item && (finished || chapter>=0 && !exam.length)) window.practiceFen(item[1]);
};
el("rotate").onclick = () => {
  if (game) {
    flipped = !flipped;
    draw();
  }
};
el("again").onclick = () => restart(timedEvent);
el("motif").onchange = el("labDifficulty").onchange = el("another").onclick = () => {
  if (labMode() && !finished) logLab("skip");
  return next();
};
el("labReset").onclick=()=>{if(confirm("Reset puzzle rating to 1000? Completed puzzles are kept.")){state.rating=1000;el("labDifficulty").value="";persist();next();}};
el("retryMiss").onclick = el("recovery97").onclick = () => next(true);
window.addEventListener("liveStart", () => { labTurn++; });
window.addEventListener("online", () => {
  if (needsCatalog() && flow && !flow.catalog.length) { catalogReady = null; void catalog(); }
});
window.addEventListener("visit", ({ detail }) => {
  inLab = detail === "lab";
  if (!inLab) labTurn++;
  if(flow && catalogViews.has(detail))void catalog();
  speed.visibility(inLab && !document.hidden);
  if (detail === "paths") {climb204();syllabus();}
  if (detail === "progress") progress();
  if (detail === "coach") plan();
  if (detail === "lab" && !item && waitingTurn !== labTurn) next();
});
if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register("./sw.js", { updateViaCache: "none" })
    .catch(() => { /* Optional cache registration does not establish offline status. */ });
puzzles()
  .then((data) => {
    pool = data;
    let snapshot;
    try { snapshot = JSON.parse(localStorage.getItem(queueKey)); } catch {}
    flow = new PuzzleFlow(pool, state, snapshot);
    window.dispatchEvent(new Event("trainingReady123"));
    if (!item && (inLab || !el("lab").classList.contains("hidden"))) next();
    if(needsCatalog())void catalog();
    if (!el("paths").classList.contains("hidden")) syllabus();
    if (!el("progress").classList.contains("hidden")) progress();
  })
  .catch(()=>{
    puzzleLoadFailed=true;
    el("outcome").textContent="Puzzle file unavailable. Courses remain accessible.";
    window.dispatchEvent(new Event("trainingUnavailable123"));
    if(!el("progress").classList.contains("hidden"))progress();
  });

// Home opens exactly the position pictured, without starting a timed event.
export function nextLesson() {
  const index = nextCourse();
  const [, name, , fen] = courses[Math.max(0, index)];
  return {name, fen: fen || new Chess().fen(), done:index < 0,
    open: () => { if (!window.inMatch) unit(Math.max(0, index)); }};
}
export function homePuzzle(level,theme="") {
  if (!flow) return null;
  const options = {target:level || state.rating, theme, previous:item?.[0]};
  const fresh = flow.choose(options);
  // A device may have exhausted its local pack but have more online. Refresh
  // the preview as soon as that pack arrives, without consuming a position.
  if (!fresh && (!flow.catalog.length || flow.pack(options))) {
    void loadPack(options).then(() => {
      if (flow.choose(options)) window.dispatchEvent(new Event("puzzleReady97"));
    });
  }
  const chosen = fresh || flow.choose(options, true);
  if (!chosen) return null;
  const stats = flow.report();
  const group = stats.motifs.find(m => m.theme === theme) || stats;
  return {fen:chosen[1], rating:chosen[3], won:group.mastered, total:group.total, topic:title(chosen[4]), open() {
    if (window.inMatch) return;
    el("motif").value = theme;
    const difficulty=el("labDifficulty");
    difficulty.querySelector("[data-dashboard]")?.remove();
    if (level) {
      const choice=new Option("Target · "+level,String(level));
      choice.dataset.dashboard="true";
      difficulty.add(choice);
    }
    difficulty.value = level ? String(level) : "";
    if (!fresh) {
      // Only next() may reset a completed cycle, after checking all packs.
      next();
      page("lab");
      return;
    }
    flow.mark(chosen);
    reviewing = false;
    exam = [];
    chapter = -1;
    item = chosen;
    restart();
    saveQueue();
    page("lab");
  }};
}

// Use the same legal move checks, one-time rewards and hint rules as the lab.
export function startPlan84(rows,onPass,onDone,title="Today’s training",onMiss){
  if(window.inMatch || !rows.length)return;
  battle={title,rows,onPass,onDone,onMiss};
  exam=rows.slice(); chapter=-1; item=exam[0]; restart(); page("lab");
}
export function guide84(tier,goal){
  const groups={
    Beginner:[[0,1,2,3,18,19,20,4],[20,21,22,23],[2,6,3,18,19],[4,5,18,19],[1,2,7],[18,19,4,20,21,22,23]],
    Intermediate:[[24,25,26,27,28,29,30],[28,29,30,26],[24,25,27],[8,10,11,12],[9,10]],
    Advanced:[[31,32,33,34,35,36,37,38,39],[32,37,38,39],[31,32,37],[13,14,16,17,33,34,35,36],[15,38,39]]
  };
  if(goal===4 && window.openingGuide84){
    return {...window.openingGuide84(tier),fen:new Chess().fen()};
  }
  const choices=groups[tier][goal]||groups[tier][0];
  const id=choices.find(i=>!mastered(i))??choices[0];
  return {name:courses[id][1],fen:courses[id][3]||new Chess().fen(),done:mastered(id),open:()=>{if(!window.inMatch)unit(id);}};
}
