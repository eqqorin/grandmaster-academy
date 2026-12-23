import {Chess} from "./assets/chess.mjs";
import {renderBoard,rpc} from "./gallery.js?v=123";

const el=id=>(globalThis.academyViews ?? document).getElementById(id+"88");
const page=(globalThis.academyViews ?? document).getElementById("guessElo");
const node=(tag,text,cls="")=>{
  const n=document.createElement(tag);
  n.className=cls;n.textContent=text;
  return n;
};
const colors=["White","Black"];
let current, positions=[],ply=0,flipped=false,playing,reset,expires=0,version=0;
const format=n=>n.toLocaleString("en-US");
function playback(action){
  const button=el("play");
  button.dataset.action=action;
  button.title=action;
  button.setAttribute("aria-label",action);
}
function updateFill(input){
  const percent=100*(input.valueAsNumber-Number(input.min))/(input.max-input.min);
  input.style.setProperty("--fill",percent+"%");
}
function pause(){
  clearTimeout(playing);
  playing=0;
  playback(ply===positions.length-1?"Replay":"Play");
}
function draw(index){
  ply=Math.max(0,Math.min(index,positions.length-1));
  const {fen,move}=positions[ply];
  const end=ply===positions.length-1;
  const outcome={"1-0":"White won","0-1":"Black won","1/2-1/2":"Draw"}[current.result];
  const label=ply?Math.ceil(ply/2)+(ply%2?". ":"… ")+move.san:"Starting position";
  const total=Math.ceil((positions.length-1)/2);
  el("move").textContent=end?outcome:ply?"Move "+Math.ceil(ply/2)+" of "+total:"Starting position";
  el("seek").value=ply;
  el("seek").setAttribute("aria-valuetext",label+(end?" · "+outcome:""));
  updateFill(el("seek"));
  el("first").disabled=el("prev").disabled=!ply;
  el("end").disabled=el("next").disabled=end;
  renderBoard(el("board"),new Chess(fen),move,flipped,label);
  // Retain full square names while showing only ranks and files at the edges.
  const squares=el("board").children;
  for(let i=0;i<8;i++){
    const rank=squares[8*i].querySelector(".coord"),file=squares[56+i].querySelector(".coord");
    rank.dataset.rank=rank.textContent[1];
    file.dataset.file=file.textContent[0];
  }
  const track=el("moves");
  track.querySelector("[aria-current]")?.removeAttribute("aria-current");
  const selected=track.children[ply-1];
  if(selected){
    selected.setAttribute("aria-current","step");
    track.scrollLeft=selected.offsetLeft-(track.clientWidth-selected.clientWidth)/2;
  }else track.scrollLeft=0;
  if(end||!playing)pause();
}
function seek(n){pause();draw(n);}
function advance(){
  draw(ply+1);
  if(ply<positions.length-1)playing=setTimeout(advance,Number(el("speed").value));
  playback(playing?"Pause":"Replay");
}
el("play").onclick=()=>{
  if(playing)return pause();
  if(ply===positions.length-1)seek(0);
  advance();
};
el("first").onclick=()=>seek(0);
el("prev").onclick=()=>seek(ply-1);
el("next").onclick=()=>seek(ply+1);
el("end").onclick=()=>seek(positions.length-1);
el("flip").onclick=()=>{flipped=!flipped;draw(ply);};
el("seek").oninput=e=>seek(+e.target.value);
page.addEventListener("keydown",e=>{
  if(e.target.matches("input,textarea,select")||!["ArrowLeft","ArrowRight"].includes(e.key)||!positions.length)return;
  e.preventDefault();seek(ply+(e.key==="ArrowLeft"?-1:1));
});
function loadReplay(line){
  const chess=new Chess(),list=document.createDocumentFragment();
  positions=[{fen:chess.fen()}];
  for(const san of line.split(" ")){
    const move=chess.move(san,{strict:true});
    const step=positions.length;
    positions.push({move,fen:chess.fen()});
    const btn=node("button",(step%2?Math.ceil(step/2)+". ":"")+move.san);
    btn.setAttribute("aria-label",Math.ceil(step/2)+(step%2?". ":"… ")+move.san);
    btn.onclick=()=>seek(step);
    list.append(btn);
  }
  el("moves").replaceChildren(list);
  el("seek").max=positions.length-1;
}
function king(color){
  const token=node("span","","token89");
  token.append(window.academyPiece(color==="White"?0:6));
  return token;
}
const fields=colors.map(color=>{
  const card=node("div","","prediction89");
  const label=node("label","","line88");
  const name=node("b",color);
  name.prepend(king(color));
  const number=document.createElement("input"),range=document.createElement("input");
  number.type="number";number.placeholder="Rating";number.inputMode="numeric";
  number.id="estimate"+color;number.required=true;label.htmlFor=number.id;
  range.type="range";range.step=1;
  range.setAttribute("aria-label",color+" rating slider");
  number.setAttribute("aria-label",color+" rating");
  for(const field of [range,number]){field.min=400;field.max=3000;}
  // Keep a real numeric field for mobile keyboards and native range validation.
  const box=node("span","","number89"),pretty=node("span","");
  pretty.setAttribute("aria-hidden","true");
  box.append(number,pretty);
  function sync(){
    // Disabled fields skip required validation while a new game is loading.
    const valid=Number.isFinite(number.valueAsNumber)&&number.validity.valid;
    pretty.textContent=valid?format(number.valueAsNumber):"";
    if(valid)range.value=number.value;
    updateFill(range);
  }
  range.oninput=range.onclick=()=>{number.value=range.value;sync();};
  number.oninput=sync;
  label.append(name,box);
  const ends=node("div","","line88 bounds89");
  ends.setAttribute("aria-hidden","true");
  ends.append(node("span",range.min),node("span",format(+range.max)));
  card.append(label,range,ends);
  el("fields").append(card);
  return {number,range,sync};
});
function toggleRules(open){
  el("help").setAttribute("aria-expanded",String(open));
  el("rules").hidden=!open;
}
el("help").onclick=()=>toggleRules(el("rules").hidden);
function results(data){
  const {stats,answer}=data;
  el("estimates").hidden=!!answer;
  el("reveal").hidden=!answer;
  el("info").hidden=!!answer;
  el("record").hidden=!answer&&!stats.played;
  el("played").textContent=format(stats.played);
  el("best").textContent=stats.best==null?"—":format(stats.best);
  el("streak").textContent=format(stats.streak);
  if(!answer)return;
  el("score").replaceChildren(node("strong",format(answer.points)),node("small"," / 1,000 points"));
  el("differences").replaceChildren();
  for(const side of colors){
    const actual=answer[side.toLowerCase()],guess=answer["your"+side],difference=guess-actual;
    const line=node("div","","actual88");
    line.append(king(side),node("b",side),node("strong",format(actual)),
      node("small","You guessed "+guess+" · "+(difference?Math.abs(difference)+(difference>0?" high":" low"):"Exact match")));
    el("differences").append(line);
  }
  el("shared").textContent="Come back tomorrow for a new game.";
}
// Separate CC0 practice bank. Scores stay local and never enter ranked records.
let offlineBank;
async function guestRound(guess){
  const now=Date.now(),day=new Date(now).toISOString().slice(0,10),n=Math.floor(now/86400000);
  if(guess&&guess.challenge_day!==day)return {error:"expired"};
  offlineBank??=await (await fetch("./assets/practice90.json")).json();
  const {w,b,kind,clock,result,line}=offlineBank[n%offlineBank.length];
  let stats={played:0,best:null,streak:0};
  const key="gm-profile-v81:guest:guess90";
  try{stats=JSON.parse(localStorage.getItem(key))||stats;}catch{}
  if(guess&&stats.day!==n){
    const yourWhite=guess.white_guess,yourBlack=guess.black_guess;
    if([yourWhite,yourBlack].some(x=>!Number.isInteger(x)||x<400||x>3000))throw Error();
    const points=Math.max(0,1000-Math.round((Math.abs(yourWhite-w)+Math.abs(yourBlack-b))/2));
    stats={day:n,played:stats.played+1,best:Math.max(stats.best||0,points),
      streak:stats.day===n-1?stats.streak+1:1,answer:{white:w,black:b,yourWhite,yourBlack,points}};
    try{localStorage.setItem(key,JSON.stringify(stats));}
    catch{page.querySelector(".guestNote90").textContent="Storage unavailable. Your guest score lasts for this visit.";}
  }
  if(stats.day<n-1)stats.streak=0;
  return {day,kind:kind+" · Practice",clock,result,line,stats,secondsLeft:(n+1)*86400-Date.now()/1000,
    answer:stats.day===n?stats.answer:null};
}
async function request(guess){
  const ticket=++version,started=Date.now();
  pause();
  el("guessRetry").hidden=true;
  el("problem").textContent="";
  if(!guess){
    el("guessStage").hidden=true;
    el("guessStatus").textContent="Loading today’s game…";
  }
  el("lock").disabled=true;
  el("estimates").setAttribute("aria-busy","true");
  for(const {number,range} of fields)number.disabled=range.disabled=true;
  try{
    const data=window.academyLocalProfile==="guest"?await guestRound(guess):await rpc("academy_guess_elo",guess||{});
    if(ticket!==version)return;
    if(data.error==="expired")return request();
    if(data.error==="limit")throw Error("limit");
    if(!data.line||!data.stats)throw Error();
    const changed=current?.day!==data.day;
    if(changed){
      loadReplay(data.line);
      flipped=false;
      for(const {number,range,sync} of fields){number.value="";range.value=1500;sync();}
      toggleRules(false);
      el("copy").hidden=true;el("copy").value="";
    }
    current=data;
    const [seconds,bonus]=data.clock.split("+");
    el("kind").textContent=data.kind;
    const base=seconds%60===0?seconds/60:Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
    el("clock").textContent=base+" + "+bonus;
    el("day").textContent=new Date(data.day+"T00:00:00Z").toLocaleDateString(undefined,
      {month:"long",day:"numeric",year:"numeric",timeZone:"UTC"});
    el("guessStage").hidden=false;el("guessStatus").textContent="";
    results(data);
    seek(changed?0:ply);
    if(guess&&data.answer)el("score").focus();
    clearTimeout(reset);
    expires=started+data.secondsLeft*1000;
    reset=setTimeout(checkDate,Math.max(1500,expires-Date.now()+1000));
  }catch(error){
    if(ticket!==version)return;
    const msg=error.message==="limit"?"Too many requests. Try again in a minute.":guess?
      "Couldn’t confirm your result. Reconnect and submit again. Your first score is safe.":
      "Today’s game couldn’t load. Check your connection and try again.";
    el(guess?"problem":"guessStatus").textContent=msg;
    el("guessRetry").hidden=!!guess;
  }finally{
    if(ticket===version){
      el("lock").disabled=false;
      el("estimates").removeAttribute("aria-busy");
      for(const {number,range} of fields)number.disabled=range.disabled=false;
    }
  }
}
function checkDate(){
  if(!document.hidden&&!page.classList.contains("hidden")&&expires&&Date.now()>=expires)request();
}
el("guessRetry").onclick=()=>request();
el("estimates").onsubmit=e=>{
  e.preventDefault();
  if(!current||current.answer||el("lock").disabled)return;
  request({challenge_day:current.day,white_guess:+fields[0].number.value,black_guess:+fields[1].number.value});
};
el("share").onclick=async()=>{
  if(!current?.answer)return;
  const label=window.academyLocalProfile==="guest"?"Guest practice · ":"";
  const text=label+"I scored "+current.answer.points+"/1,000 on Academy Rating Reveal · "+current.day+
    " at Grandmaster Academy. Can you beat my score?";
  const url=new URL("?go=guessElo",location.href).href;
  try{
    if(navigator.share)await navigator.share({text,url});
    else{await navigator.clipboard.writeText(text+" "+url);el("shared").textContent="Score and challenge link copied.";}
  }catch(e){
    if(e.name==="AbortError")return;
    el("copy").hidden=false;el("copy").value=text+" "+url;el("copy").select();
    el("shared").textContent="Copy this text to share your score.";
  }
};
window.addEventListener("visit",({detail})=>{
  if(detail!=="guessElo"){version++;clearTimeout(reset);pause();}
});
window.addEventListener("pagehide",pause);
document.addEventListener("visibilitychange",()=>document.hidden?pause():checkDate());
export function openGuess(){return request();}
