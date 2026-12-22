import { Chess } from "./assets/chess.mjs";
import { isMatch } from "./match-history97.js?v=97";
import { puzzles } from "./library-data.js?v=76";
import { add, el, get, save } from "./state84.js?v=84";

// These goals shape training only. They never change an online rating.
const tracks = [
  {goal:1000, count:2, badge:"Copper knight", mark:"♞", themes:["mateIn1","fork","pawnEndgame"]},
  {goal:1500, count:3, badge:"Silver rook", mark:"♜", themes:["pin","skewer","rookEndgame"]},
  {goal:2000, count:4, badge:"Gold queen", mark:"♛", themes:["discoveredAttack","sacrifice","mateIn3"]}
];
const names = {mateIn1:"Mate in one", fork:"Forks", pawnEndgame:"Pawn endings",
  pin:"Pins", skewer:"Skewers", rookEndgame:"Rook endings", discoveredAttack:"Discovered attacks",
  sacrifice:"Sacrifices", mateIn2:"Mate in two", mateIn3:"Mate in three"};
const list = x => Array.isArray(x) ? x : [];
const valid = n => tracks.some(t=>t.goal===n);
const sum = (rows,key) => rows.reduce((s,r)=>s+r[key],0);
const ratio = (n,total) => total ? Math.round(100*n/total) : null;
const reviewId = id => typeof id==="string" && /^[a-z0-9.]{1,60}$/i.test(id);
const goodCount = n => Number.isSafeInteger(n) && n>=0;
export function normalizeDNA(raw) {
  const passed = [...new Set(list(raw?.passed).filter(valid))];
  return {goal:valid(raw?.goal)?raw.goal:null, passed,
    equipped:passed.includes(raw?.equipped)?raw.equipped:null,
    defense:list(raw?.defense).filter(d=>reviewId(d?.source)&&["w","b"].includes(d.side)
      && goodCount(d.n)&&goodCount(d.good)&&d.n>=d.good).slice(0,20)};
}
const read = () => normalizeDNA(get("dna97"));
function store(state) {
  save("dna97",normalizeDNA(state));
  window.dispatchEvent(new Event("save85"));
}
function study() {
  try {return JSON.parse(localStorage.getItem("gm-study"))||{};} catch {return {};}
}
// Only the selected side in a finished review, only real choices in check.
// Re-reviewing the same game replaces its entry, even after a color change.
export function noteDefense(state,{source,rows}) {
  if(!reviewId(source))return false;
  const side = rows?.[0]?.side;
  const keep = state.defense.filter(d=>d.source!==source);
  let n=0,good=0;
  for(const row of list(rows)) {
    if(!["w","b"].includes(side)||row?.side!==side||!Number.isFinite(row.loss))continue;
    try {
      const g=new Chess(row.fen);
      if(g.turn()!==side || !g.isCheck() || g.moves().length<2)continue;
      n++;
      if(row.loss<0.65)good++;
    } catch { /* Ignore incomplete cached positions. */ }
  }
  if(!n && keep.length===state.defense.length)return false;
  if(n)keep.unshift({source,side,n,good});
  state.defense=keep.slice(0,20);
  return true;
}

export function measure({attempts,reviews,history,state}) {
  const records=Object.values(attempts||{}).filter(r=>goodCount(r?.total)&&goodCount(r.clean)&&r.clean<=r.total);
  const stages=list(reviews).slice(0,20);
  function phase(name) {
    const values=stages.map(r=>r?.[name]).filter(v=>goodCount(v?.n)&&Number.isFinite(v.score)&&v.score>=0&&v.score<=100);
    const n=sum(values,"n");
    return {n,percent:n?Math.round(values.reduce((s,r)=>s+r.score*r.n,0)/n):null};
  }
  function practice(themes) {
    const matches=records.filter(r=>themes.includes(r.theme)),n=sum(matches,"total");
    return {n,percent:ratio(sum(matches,"clean"),n)};
  }
  const defense=state.defense.filter(d=>stages.some(r=>r?.source===d.source&&r.side===d.side));
  const n=sum(defense,"n");
  const games=list(history).filter(g=>isMatch(g)&&typeof g.white==="boolean"&&g.seconds>0&&g.seconds<86400&&g.reason).slice(0,20);
  const losses=games.filter(g=>g.result===(g.white?"0-1":"1-0")&&/time|flag|clock/i.test(g.reason)).length;
  return {opening:phase("opening"),endgame:phase("endgame"),
    tactics:practice(["fork","skewer","pin","discoveredAttack","sacrifice","mateIn1"]),
    calculation:practice(["mateIn2","mateIn3"]),
    defense:{n,percent:ratio(sum(defense,"good"),n)},
    clock:{n:games.length,losses,percent:ratio(games.length-losses,games.length)}};
}
function current() {
  return measure({attempts:study().tries,reviews:get("memory85"),history:window.academyHome84?.history,state:read()});
}
// Use existing daily-plan topic names so the coach can prioritize measured
// needs when there isn't already a more specific review or recall to address.
export function focus(stats) {
  const {defense,opening,endgame,tactics,calculation}=stats;
  if(defense.n>=3&&defense.percent<70)return ["King safety","Practice how to respond to checks. Compare captures, blocks and king moves."];
  if(endgame.n>=10&&endgame.percent<75&&(!opening.n||endgame.percent<opening.percent))
    return ["Endgames","Your reviewed endgames need work. Check the pawn race before trading pieces."];
  if(calculation.n>=3&&calculation.percent<75&&(!tactics.n||calculation.percent<=tactics.percent))
    return ["Find a forcing check","Calculate your opponent’s strongest reply before choosing a second move."];
  if(tactics.n>=3&&tactics.percent<75)return ["Tactics","Practice forcing moves. Before each move, name both pieces you’ll attack."];
  return null;
}
export function buildTrack(goal,bank,wins={},attempts={}) {
  const config=tracks.find(t=>t.goal===goal)||tracks[0];
  const topics=config.themes.map(theme=>{
    const used=new Set();
    const pool=bank.filter(r=>r[4]===theme && Math.abs(r[3]-config.goal)<=300)
      .sort((a,b)=>Number(!!wins[b[0]])-Number(!!wins[a[0]]) ||
        Number(!!attempts[a[0]])-Number(!!attempts[b[0]]) || Math.abs(a[3]-config.goal)-Math.abs(b[3]-config.goal))
      .filter(r=>{
        const key=r[1].split(" ").slice(0,4).join(" ");
        if(used.has(key))return false;
        used.add(key);return true;
      });
    const mastered=pool.filter(r=>wins[r[0]]),fresh=pool.filter(r=>!wins[r[0]]);
    const done=Math.min(mastered.length,config.count);
    return {theme,done,practice:fresh.slice(0,config.count-done),exam:fresh[0]||mastered.at(-1)};
  });
  return {...config,topics,ready:topics.every(t=>t.done===config.count && t.exam)};
}
export function grant(state,track,solved) {
  if(!track.ready || !track.topics.every(t=>solved.has(t.exam[0])) || state.passed.includes(track.goal))return false;
  state.passed.push(track.goal);
  state.equipped??=track.goal;
  return true;
}
function rating() {
  const value=window.academyHome84?.rating ?? get("rating");
  return Number.isFinite(value)&&value>0?value:null;
}
function goalFor(state) {
  return state.goal ?? tracks.find(t=>t.goal>(rating()??0))?.goal ?? 2000;
}
function block(root,cls) {
  const node=add(root,"div","");node.className=cls;return node;
}
function action(root,label,fn,strong=false) {
  const b=add(root,"button",label);b.type="button";b.onclick=()=>{if(!window.inMatch)fn(b);};
  if(strong)b.className="primary";return b;
}
function emblem(root,goal) {
  const t=tracks.find(x=>x.goal===goal);
  if(!t)return;
  const icon=add(root,"span",t.mark);
  icon.className="crest97";icon.dataset.elo=t.goal;
  icon.setAttribute("role","img");icon.setAttribute("aria-label",t.badge);
}
function coach() {
  const root=el("dna97");if(!root)return;
  const state=read(),stats=current(),lab=window.academyPuzzle97?.();
  const open=root.querySelector("details")?.open??false;
  root.replaceChildren();
  const panel=add(root,"details","");panel.className="panel fold78";panel.open=open;
  const head=add(panel,"summary","Chess DNA");
  emblem(head,state.equipped);
  add(head,"small","Road to "+goalFor(state));
  const data=block(panel,"skills97");
  const metrics=[
    ["Tactics",stats.tactics,"clean solves","Try a fork, pin or short mate."],
    ["Calculation",stats.calculation,"clean solves","Try mate in two or three."],
    ["Defense",stats.defense,"sound replies","Review a check with multiple replies."],
    ["Openings",stats.opening,"accuracy","Review an opening."],
    ["Endgames",stats.endgame,"accuracy","Review a late game."],
    ["Clock",stats.clock,"avoided time loss","Finish a timed online game."]
  ];
  for(const [title,value,measure,missing] of metrics) {
    const row=block(data,"signal97");
    add(row,"strong",title);
    add(row,"b",value.n?value.percent+"%":"—");
    if(value.n){
      const meter=add(row,"progress","");meter.max=100;meter.value=value.percent;
      meter.setAttribute("aria-label",title+" · "+measure);
    }
    const desc=value===stats.clock?value.losses+" lost on time in "+value.n+" games":
      measure+" · "+value.n+" "+(value===stats.tactics||value===stats.calculation?"puzzle":"move")+(value.n===1?"":"s");
    add(row,"small",value.n?desc:missing);
  }
  const note=focus(stats);
  if(note)add(panel,"p",note[1]);
  else if(stats.clock.losses)add(panel,"p","Try a slower clock or a time control with an increment.");
  else if(!stats.opening.n&&!stats.endgame.n)add(panel,"p","Review your own game to see which skills to practice.");
  if(lab?.total)add(panel,"small","Puzzle rating "+lab.rating+" · "+lab.mastered+" mastered · "+lab.recovery+" to revisit");
  const links=block(panel,"actions97");
  action(links,"My training path",()=>page("progress"),true);
  action(links,"Review a game",()=>page("journal84"));
  action(links,"Train tactics",()=>window.openPuzzleLab97?.());
  const detail=add(panel,"details","");add(detail,"summary","What counts?");
  add(detail,"small","Tactics covers forks, pins, skewers, discoveries, sacrifices and mate in one. Calculation counts mates in two and three. Both use clean completions out of all completed attempts.");
  add(detail,"small","Accuracy uses your selected side in up to 20 recent reviews. Defense measures replies to checks that lose less than 0.65 pawns in the analysis, excluding forced moves. Reopen older reviews to add this measure.");
  add(detail,"small","Clock shows how often you avoided losing on time in up to 20 recent online games from Home. Correspondence and practice games are excluded.");
}
let serial=0;
async function progress() {
  const root=el("path97");if(!root)return;
  const ticket=++serial,state=read(),goal=goalFor(state),elo=rating();
  root.replaceChildren();
  const panel=add(root,"article","");panel.className="panel";
  const head=block(panel,"head97");emblem(head,state.equipped);
  add(head,"h3","Road to "+goal);
  const picker=add(head,"select","");picker.setAttribute("aria-label","Training goal in Elo");
  for(const track of tracks)picker.add(new Option(track.goal+" Elo",track.goal));
  picker.value=String(goal);
  picker.onchange=()=>{store({...read(),goal:Number(picker.value)});progress();el("path97").querySelector("select")?.focus({preventScroll:true});};
  add(panel,"small",elo===null?"Choose a goal. Online matches track your Academy rating.":
    (window.academyHome84?.rating?"Academy rating ":"Last known rating ")+elo+" · "+(elo>=goal?"Rating goal reached":goal-elo+" points to go"));
  const status=add(panel,"p","Loading exercises…");status.setAttribute("role","status");
  try {
    const bank=await puzzles();
    if(ticket!==serial)return;
    const activity=study(),track=buildTrack(goal,bank,activity.wins,activity.tries);
    const passed=state.passed.includes(goal);
    status.textContent=passed?"Exam passed. You earned the "+track.badge+" emblem.":
      track.ready?"Exam unlocked. Solve one position in each skill without help to earn the "+track.badge+".":
      "Master "+track.count+" positions per skill to unlock the three-position exam.";
    const list=block(panel,"topics97");
    async function run(rows,exam,button) {
      button.disabled=true;
      try {
        const {startPlan84}=await import("./academy.js?v=122");
        if(ticket!==serial||window.inMatch||!rows.length)return;
        const solved=new Set();
        startPlan84(rows,id=>{
          solved.add(id);
          const latest=read();
          if(exam&&grant(latest,track,solved))store(latest);
        },()=>page("progress"),"Road to "+goal+(exam?" · Mastery exam":" · Training"));
      } catch {status.textContent="Couldn’t start training. Please reconnect and try again.";}
      finally {button.disabled=false;}
    }
    for(const topic of track.topics) {
      const row=block(list,"step97");
      const title=names[topic.theme];add(row,"strong",title);
      add(row,"span",topic.done+" / "+track.count);
      if(topic.done===track.count)add(row,"small","Mastered");
      else if(topic.practice.length){
        const b=action(row,"Train",button=>run(topic.practice,false,button));
        b.setAttribute("aria-label","Train "+title.toLowerCase());
      }else add(row,"small","Unavailable");
    }
    const links=block(panel,"actions97");
    if(track.ready)action(links,passed?"Retake exam":"Start exam",button=>run(track.topics.map(t=>t.exam),true,button),!passed);
    if(passed){
      const equipped=state.equipped===goal;
      action(links,(equipped?"Remove ":"Equip ")+track.badge,()=>{
        store({...read(),equipped:equipped?null:goal});progress();
      },!equipped);
    }
    action(links,"Chess DNA",()=>{page("coach");const d=el("dna97")?.querySelector("details");if(d){d.open=true;d.scrollIntoView({block:"start"});}});
    add(panel,"small","This path uses core puzzles within 300 points of your goal. Emblems appear in My coach and Training record. Only rated matches change Elo.");
  } catch {
    if(ticket!==serial)return;
    status.textContent="Exercises unavailable. Reconnect to load your path.";
    action(panel,"Try again",progress);
  }
}
if(typeof document!=="undefined") {
  window.dnaFocus97=()=>focus(current());
  window.addEventListener("reviewCardsChanged",({detail})=>{
    if(window.inMatch||!detail)return;
    const state=read();
    if(noteDefense(state,detail))store(state);
  });
  window.addEventListener("visit",({detail})=>{
    serial++;
    if(detail==="coach")coach();
    if(detail==="progress")progress();
  });
}
