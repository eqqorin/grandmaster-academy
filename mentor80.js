import {Chess} from "./assets/chess.mjs";
import {homePuzzle,nextLesson} from "./academy.js?v=170";
import {puzzles} from "./library-data.js?v=76";
import {renderBoard} from "./gallery.js?v=123";
import {drills,openDrill,recallQueue,recallStatus} from "./training.js?v=123";

const el=id=>(globalThis.academyViews ?? document).getElementById(id);
const key="gm-coach80:"+(window.academyLocalProfile||"guest");
const advice=new Map([
  ["Prevent checkmate",["Keep your king safe","Imagine your move on the board. What checks would your opponent have? Leave your king a way out or close the line first.","mateIn1"]],
  ["Missed checkmate",["Finish the attack","Count the king’s escape squares. Look for a check that covers the last one, then test every capture and block.","mateIn1"]],
  ["Knight fork",["Spot the double attack","Trace the squares your knight can reach. Look for one that hits the king and another valuable piece at the same time.","fork"]],
  ["Promotion",["Win the pawn race","Count moves to the last rank. Check whether a rook or knight promotion avoids a draw or wins with check.","pawnEndgame"]],
  ["Find the capture",["Calculate the trade","List every capture, then play out the strongest recapture in your head. Which piece will be left undefended?","pin"]],
  ["Find a forcing check",["Make the reply count","Look for checks first. Calculate the safest reply your opponent has before deciding what the check wins.","mateIn2"]],
  ["Endgame technique",["Activate your king","Find your most dangerous passed pawn. Compare a pawn push with moving your king closer to the action.","pawnEndgame"]],
  ["Improve the position",["Improve your quiet moves","Name the opponent’s threat, then find your least active piece. Can you improve it without leaving anything loose?","discoveredAttack"]]
]);
const phases=["Opening","Middlegame","Endgame"];
function phase(fen) {
  const fields=fen.split(" ");
  if(fields[0].replace(/[\d/]/g,"").length<=10)return 2;
  return Number(fields[5])<=10?0:1;
}
const count=(n,label)=>n+" "+label+(n===1?"":"s");
let games=[],saved=true;
try {
  const list=JSON.parse(localStorage.getItem(key));
  if(Array.isArray(list))games=list.filter(g=>g?.moves>0&&Array.isArray(g.topics)&&g.topics.every(t=>advice.has(t))).slice(0,20);
} catch {saved=false;}
// One sample per main line. Only the color selected on the completed review counts.
// No names, PGNs, clocks or opponent identifiers are needed for these summaries.
window.addEventListener("reviewCardsChanged",({detail})=>{
  if(!detail)return;
  const {source,rows,cards}=detail;
  games=games.filter(g=>g.id!==source);
  if(rows.length)games.unshift({
    id:source,moves:rows.length,blunders:rows.filter(r=>r.label==="Blunder").length,
    topics:[...new Set(cards.map(c=>c.theme))],
  });
  games=games.slice(0,20);
  try {localStorage.setItem(key,JSON.stringify(games));saved=true;}catch {saved=false;}
});
function trend() {
  if(games.length<6)return "";
  const rate=group=>Math.round(100*group.reduce((a,g)=>a+g.blunders,0)/group.reduce((a,g)=>a+g.moves,0));
  return "Blunders per 100 moves · "+rate(games.slice(0,3))+" in your latest three reviews, "+rate(games.slice(3,6))+" in the previous three.";
}
// Hints use legal continuations and attacks in this exact position.
// Withhold the engine move so the retry is still a real decision.
function hint(card) {
  const played=new Chess(card.fen), best=new Chess(card.fen);
  try {
    const actual=played.move(card.san), choice=best.move(card.bestU);
    const mate=played.moves().find(m=>m.endsWith("#"));
    if(mate)return "After "+actual.san+", your opponent can play "+mate+" immediately. Which line to your king needs protection?";
    if(best.isCheckmate())return "You have mate in one. Check every escape square before you move.";
    if(played.isAttacked(actual.to,played.turn())&&!played.isAttacked(actual.to,actual.color))
      return "After "+actual.san+", your opponent attacks "+actual.to+" and you have no direct defender there. Check the cost of that capture.";
    const piece={p:"pawn",n:"knight",b:"bishop",r:"rook",q:"queen",k:"king"};
    if(card.theme==="Knight fork") {
      const targets=best.board().flat().filter(p=>p&&p.color!==choice.color&&["q","r","k"].includes(p.type)&&best.attackers(p.square,choice.color).includes(choice.to));
      if(targets.length>=2)return "Can one knight attack "+targets.map(p=>p.square).join(" and ")+" at once?";
    }
    return "Look at the "+piece[choice.piece]+" on "+choice.from+". Compare its options with "+actual.san+" and calculate your opponent’s strongest reply.";
  } catch {return "";}
}
function plan(chosen) {
  const all=drills(100).filter(c=>advice.has(c.theme));
  const todo=recallQueue().filter(c=>advice.has(c.theme));
  const topics=[...new Set(all.map(c=>c.theme))].map(topic=>{
    const positions=all.filter(c=>c.theme===topic);
    const frequency=games.filter(g=>g.topics.includes(topic)).length;
    const ready=todo.filter(c=>c.theme===topic);
    return {topic,positions,frequency,ready};
  }).sort((a,b)=>b.frequency-a.frequency||b.ready.length-a.ready.length||b.positions.length-a.positions.length);
  // Scheduled retrieval first, then the most frequent pattern with work remaining.
  const focus=topics.find(t=>t.topic===chosen) ||
    (todo[0]?.solved && topics.find(t=>t.topic===todo[0].theme)) ||
    topics.find(t=>t.ready.length) || topics[0];
  const card=focus?.ready[0] || focus?.positions[0];
  const level=Number(el("range79").value)||undefined;
  const exercise=homePuzzle(level,card?advice.get(card.theme)[2]:"") || homePuzzle(level);
  const next=nextLesson();
  const position=card||exercise||next;
  const chess=new Chess(position.fen);
  const black=chess.turn()==="b";
  const board=el("mentorBoard80");
  renderBoard(board,chess,null,black,"Practice position");
  const move=position.fen.split(" ")[5];
  el("turn80").textContent=(black?"Black":"White")+" to move"+(card?" · Move "+move:"");
  const start=el("start80");
  const clue=el("clue80");
  clue.open=false;
  const text=card?hint(card):"";
  clue.hidden=!text;
  clue.querySelector("p").textContent=text;
  if(card) {
    const [title,tip]=advice.get(card.theme);
    const reps=focus.frequency;
    const due=focus.ready[0]?.solved;
    el("source80").textContent=(due?"Due for recall":"Your game")+" · "+phases[phase(card.fen)];
    el("focus80").textContent=title;
    el("evidence80").textContent=(reps>1?"This pattern appeared in "+reps+" of your last "+games.length+" reviews. ":"")+
      "You played "+card.san+" as "+(black?"Black":"White")+". What would you play now?";
    el("tip80").textContent=tip;
    start.textContent=due?"Test your recall":"Retry this position";
    start.onclick=()=>openDrill(card);
  } else {
    el("source80").textContent=exercise?"Warm-up · Puzzle "+exercise.rating:"Next lesson";
    el("focus80").textContent=exercise?.topic||next.name;
    el("evidence80").textContent=games.length?"No saved turning points. Keep reviewing games to find patterns.":"Start with this position, then review one of your games. I’ll use the moves from your side to pick what to practice next.";
    el("tip80").textContent="Before moving, look for checks, captures and threats for both sides.";
    start.textContent=exercise?"Solve this puzzle":"Start lesson";
    start.onclick=position.open;
  }
  board.setAttribute("aria-label",start.textContent+". "+board.getAttribute("aria-label"));
  board.onclick=()=>start.click();
  board.onkeydown=event=>{
    if(event.key==="Enter"||event.key===" "){event.preventDefault();start.click();}
  };
  const extra=el("extra80");
  const follow=card&&exercise?exercise:next;
  extra.textContent=follow===next?"Lesson · "+next.name:"Puzzle · "+exercise.topic;
  extra.onclick=follow.open;
  el("patterns80").hidden=!topics.length&&!games.length;
  const moves=games.reduce((n,g)=>n+g.moves,0);
  const summary=games.length?[count(games.length,"game"),count(moves,"move")]:[];
  summary.push(count(all.length,"saved position"));
  el("record80").textContent=summary.join(" · ");
  const root=el("topics80");
  root.replaceChildren();
  for(const {topic,frequency,positions,ready} of topics) {
    const button=document.createElement("button");
    button.textContent=topic;
    button.setAttribute("aria-pressed",String(focus.topic===topic));
    const small=document.createElement("small");
    small.textContent=[frequency?count(frequency,"game"):"",ready.length?ready.length+" to practice":count(positions.length,"practiced position")].filter(Boolean).join(" · ");
    button.append(small);
    button.onclick=()=>{plan(topic);start.focus({preventScroll:true});el("mentor80").scrollIntoView({block:"start"});};
    root.append(button);
  }
  const recall=recallStatus().split(" · ")[0];
  el("trend80").textContent=[recall,trend()].filter(Boolean).join(". ");
  el("trend80").hidden=!el("trend80").textContent;
  el("privacy80").textContent=saved?
    "Patterns use up to 20 recent reviews. Your coaching history is part of account sync. Choose your side in Game review. Review the same moves again to replace that entry.":
    "Storage unavailable. Your new coaching notes will last only for this visit.";
}
window.addEventListener("visit",({detail})=>{if(detail==="coach")plan();});
puzzles().then(()=>{if(!el("coach").classList.contains("hidden"))plan();}).catch(()=>{});
