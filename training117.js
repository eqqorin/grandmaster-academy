import { Chess, DEFAULT_POSITION } from "./assets/chess.mjs";
import { books } from "./books.js?v=65";
import { get, save, today } from "./state84.js?v=84";
import { drills, openDrill } from "./training.js?v=123";
import { history99, summarize } from "./coach99.js?v=170";

const date=d=>new Date(d*86400000).toLocaleDateString(undefined,{month:"short",day:"numeric",timeZone:"UTC"});
const number=n=>Number(n.toFixed(1)).toString();
const side=color=>color==="w"?"White":"Black";
const count=(n,name)=>n+" "+name+(n===1?"":"s");
const monday=d=>d-((d+3)%7);
let demo;

// The fallback on Home opens a historical example from the library.
// Even after replaying a saved review, this game isn't the player's own.
export function personalGames117(records,day) {
  const games=history99(records,day);
  if (!games.length) return [];
  if (!demo) {
    const chess=new Chess();
    demo=books[0].line.split(" ").map(move=>chess.move(move).lan).join(" ");
  }
  return games.filter(g=>g.start!==DEFAULT_POSITION || g.moves!==demo);
}

// Verify the selected side and the actual game position before passing
// a card from the local/cloud training store to the normal drill board.
function matches(card,review) {
  try {
    const chess=new Chess(review.start);
    if(typeof review.moves!=="string"||review.moves.length>3600)return false;
    const moves=review.moves.split(" ");
    for (const move of moves) {
      if(chess.fen()===card.fen) {
        if(chess.turn()!==review.side||move===card.bestU)return false;
        const actual=chess.move(move);
        const best=new Chess(card.fen).move(card.bestU);
        return actual.san===card.san && !actual.san.endsWith("#") &&
          best.lan===card.bestU && best.san===card.best && best.lan!==actual.lan;
      }
      chess.move(move);
    }
  } catch {}
  return false;
}
export function dailyPick117(games,cards,day,last){
  const map=new Map(games.map(g=>[g.source,g]));
  const options=[];
  for(const card of cards){
    const review=map.get(card?.source);
    if(!review?.blunders||!Number.isFinite(card.loss)||card.loss<2.5||
        typeof card.fen!=="string"||card.fen.split(" ")[1]!==review.side)continue;
    const key=card.source+"."+card.fen.split(" ")[5]+"."+review.side;
    options.push({review,card,key});
  }
  // Fix the first pick for the day, including after a successful attempt.
  // Prefer an unseen position and rotate previously solved ones when needed.
  const sorted=options.sort((a,b)=>a.key.localeCompare(b.key));
  const start=day%Math.max(1,sorted.length);
  const rank=x=>last?.key===x.key&&last.day===day ? -1 :
    last?.key===x.key&&last.day===day-1 ? 2 : Number(!!x.card.solved);
  const rotated=sorted.slice(start).concat(sorted.slice(0,start)).sort((a,b)=>rank(a)-rank(b));
  return rotated.find(x=>matches(x.card,x.review));
}
const cues={
  mate:"Count the king’s escape squares before you choose a check.",
  capture:"Before moving, compare every capture with the strongest recapture.",
  check:"List your checks and look for the opponent’s best reply.",
  blunder:"Before committing, check whether your move allows a forcing reply."
};
const labels={mate:"Mates in one",capture:"Captures",check:"Checks",blunder:"Blunders"};
export function report117(games,day,prior=false){
  const first=monday(day)-(prior?7:0);
  function week(start){return summarize(games.filter(g=>g.day>=start&&g.day<start+7&&g.day<=day));}
  const now=week(first),previous=week(first-7);
  let strength="";
  if(now.strength){
    const {key,score,moves}=now.strength;
    strength=(key==="opening"?"Opening":"Endgame")+" accuracy reached "+number(score)+"% across "+count(moves,"move")+".";
  } else {
    const strongest=["mate","check","capture"].map(k=>now.skills[k])
      .filter(s=>s.n>=3&&s.missed/s.n<=.25)
      .sort((a,b)=>a.missed/a.n-b.missed/b.n||b.n-a.n)[0];
    if(strongest)strength=labels[strongest.skill]+" · "+strongest.missed+" missed in "+strongest.n+" opportunities.";
    else if(now.n>=10&&now.blunders===0)strength="No blunders in "+now.n+" reviewed moves.";
  }
  const focus=now.weak;
  const weakness=focus?labels[focus.skill]+" · "+(focus.skill==="blunder"?
    focus.missed+" in "+count(focus.n,"reviewed move")+".":
    "Missed "+focus.missed+" of "+focus.n+(focus.n===1?" opportunity.":" opportunities."))+" "+cues[focus.skill]:"";
  const delta=now.games>=3&&previous.games>=3 ? now.accuracy-previous.accuracy : null;
  return {first,now,previous,strength,weakness,delta};
}
function add(parent,tag,text="",cls=""){
  const n=document.createElement(tag);
  n.textContent=text;
  if(cls)n.className=cls;
  parent.append(n);
  return n;
}
function button(parent,label,handler,cls=""){
  const b=add(parent,"button",label,cls);
  b.type="button";
  b.onclick=()=>{if(!window.inMatch&&b.isConnected)handler(b);};
  return b;
}
function leave(root,fn){
  if(window.inMatch||!root.isConnected)return;
  root.closest("dialog")?.close();
  fn();
}
function miniBoard(parent,chess,launch){
  const board=button(parent,"",launch,"trainingMini117");
  board.setAttribute("aria-label","Solve the position as "+side(chess.turn()));
  const squares=chess.board().flat();
  const black=chess.turn()==="b";
  const style=document.body.dataset.pieceStyle;
  for(let i=0;i<64;i++){
    const j=black?63-i:i,piece=squares[j];
    const square=add(board,"span");
    square.setAttribute("aria-hidden","true");
    if(i%8===0)square.dataset.rank=8-(j>>3);
    if(i>=56)square.dataset.file="abcdefgh"[j%8];
    if(piece){
      const ix="kqrbnp".indexOf(piece.type)+(piece.color==="b"?6:0);
      if(window.academyPiece)square.append(window.academyPiece(ix,style==="vector2",style==="heritage"));
      else square.textContent="♔♕♖♗♘♙♚♛♜♝♞♟"[ix];
    }
  }
}
function daily(root,games,day){
  const last=get("pick117");
  const pick=dailyPick117(games,drills(100),day,last);
  const block=add(root,"section","","dailyTraining117");
  if(!pick){
    add(block,"h3","Blunder of the Day");
    add(block,"p",games.length?"No eligible blunders in your saved positions. Review another game to find a new challenge.":"Review a game with Crownforge and choose your side. A blunder from that review can become your daily puzzle.");
    button(block,"Choose a game",()=>leave(root,()=>window.page("journal84")),"gold117");
    return;
  }
  const {review,card,key}=pick;
  if(last?.key!==key||last.day!==day)save("pick117",{key,day});
  const launch=()=>leave(root,()=>openDrill(card));
  block.classList.add("withBoard117");
  miniBoard(block,new Chess(card.fen),launch);
  const copy=add(block,"div");
  add(copy,"h3","Blunder of the Day");
  add(copy,"strong",side(review.side)+" to move · Move "+card.fen.split(" ")[5]);
  add(copy,"p","Your "+date(review.day)+" review · You played "+card.san+". Find Crownforge’s top move.");
  button(copy,card.solved?"Solve again":"Solve position",launch,"gold117");
}
function weekly(root,games,day){
  const block=add(root,"section","","weeklyTraining117");
  add(block,"h3","Weekly improvement");
  const period=add(block,"div","","period117");
  const current=button(period,"This week",()=>show(day));
  const prior=button(period,"Last week",()=>show(day-7));
  const body=add(block,"div");
  body.setAttribute("aria-live","polite");
  function show(target){
    for(const b of [current,prior])b.setAttribute("aria-pressed",String((b===current)===(target===day)));
    body.replaceChildren();
    const {first,now,previous,strength,weakness,delta}=report117(games,day,target!==day);
    add(body,"small",date(first)+" – "+date(first+6)+" UTC · "+count(now.games,"review"));
    if(!now.games){
      add(body,"p","No saved reviews for this week.");
      if(target===day)button(body,"Review a game",()=>leave(root,()=>window.page("journal84")));
      return;
    }
    const grid=add(body,"div","","numbers117");
    for(const [name,value] of [["Moves",now.n],["Accuracy",number(now.accuracy)+"%"],["Blunders",now.skills.blunder.missed]]){
      const item=add(grid,"div");
      add(item,"small",name);
      add(item,"strong",value);
    }
    if(strength||weakness){
      for(const [heading,text] of [["Strength",strength],["Focus",weakness]]){
        if(!text)continue;
        const line=add(body,"p");
        add(line,"b",heading+" · ");
        line.append(text);
      }
    }else add(body,"p","A few more reviews can help identify a recurring pattern.");
    const trend=add(body,"p");
    add(trend,"b","Progress · ");
    trend.append(delta!==null ? (Math.abs(delta)<.05?"Accuracy held steady.":
      "Accuracy "+(delta>0?"rose ":"fell ")+number(Math.abs(delta))+" percentage points from "+number(previous.accuracy)+"% the week before.") :
      "Accuracy trends need three reviews in each week. The previous week has "+count(previous.games,"review")+".");
    add(body,"small","Accuracy is weighted by moves. Each game counts once, on its first review date, using the side selected in Game Review.");
  }
  show(day);
}
function mastery(root){
  const records=window.openingMastery117?.()||[];
  const n=records.filter(x=>x.earned).length;
  const block=add(root,"section","","mastery117");
  const title=add(block,"h3","Opening mastery");
  if(!records.length){
    button(block,"Browse openings",()=>leave(root,()=>window.page("library")));
    return;
  }
  add(title,"small",n+" / "+records.length+" badges");
  const meter=add(block,"progress");
  meter.setAttribute("aria-label","Opening badges earned");
  meter.max=records.length;meter.value=n;
  add(block,"p","Earn a permanent badge for each opening you recall three times in a row without a hint or mistake.");
  const filter=add(block,"input");
  filter.type="search";
  filter.placeholder="Search openings or ECO codes";
  filter.setAttribute("aria-label","Search opening badges");
  const list=add(block,"div","","lines117");
  function show(expanded=false){
    const query=filter.value.trim().toLowerCase();
    list.replaceChildren();
    const rows=records.filter(x=>(x.name+" "+x.eco).toLowerCase().includes(query))
      .sort((a,b)=>Number(b.earned)-Number(a.earned)||b.streak-a.streak);
    for(const row of rows.slice(0,expanded?rows.length:4)){
      const action=button(list,"",()=>leave(root,row.drill),"line117");
      add(action,"span",row.earned?"♛":row.eco,row.earned?"earned117":"locked117");
      const name=add(action,"span",row.name);
      add(name,"small",row.earned?row.eco+" · Mastered":row.streak+"/3 perfect recalls");
      add(action,"span","Drill →");
    }
    if(!rows.length)add(list,"p","No matching openings.");
    if(rows.length>4)button(list,expanded?"Show fewer":"Show all "+rows.length+" openings",()=>show(!expanded));
  }
  filter.oninput=()=>show();
  show();
}
export function mountTraining117(root){
  if(window.inMatch||!root.isConnected)return;
  const day=today(),games=personalGames117(get("memory85",[]),day);
  const panel=document.createElement("div");
  panel.className="training117";
  root.replaceChildren(panel);
  daily(panel,games,day);
  weekly(panel,games,day);
  mastery(panel);
}
if(typeof document!=="undefined"){
  const show=trigger=>{
    window.dispatchEvent(new CustomEvent("club117",{detail:"training"}));
    if(trigger.closest("#library")){
      const badges=document.querySelector("#club117[open] .mastery117");
      if(badges)badges.parentElement.prepend(badges);
    }
  };
  for(const [selector,label] of [
    ["#coach > .head70","Training report"],
    ["#practice94","Blunder of the Day"],
    ["#saved85","Training report"],
    ["#library > .panel","Opening badges"]
  ]){
    const anchor=document.querySelector(selector);
    if(anchor)button(anchor,label,show,"linkTraining117");
  }
}
