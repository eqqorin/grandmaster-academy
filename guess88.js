import {Chess} from "./assets/chess.mjs";
import {renderBoard,rpc} from "./gallery.js?v=87";

const el=id=>document.getElementById(id+"88");
const page=document.getElementById("guessElo");
const node=(tag,text,cls="")=>{
  const n=document.createElement(tag);
  n.className=cls;n.textContent=text;
  return n;
};
const colors=["White","Black"];
let current, positions=[],ply=0,flipped=false,playing,reset,expires=0,version=0;
function pause(){
  clearTimeout(playing);
  playing=0;
  el("play").textContent=ply===positions.length-1?"Replay":"Play";
}
function draw(index){
  ply=Math.max(0,Math.min(index,positions.length-1));
  const {fen,move}=positions[ply];
  const end=ply===positions.length-1;
  const outcome={"1-0":"White won","0-1":"Black won","1/2-1/2":"Draw"}[current.result];
  const label=ply?Math.ceil(ply/2)+(ply%2?". ":"… ")+move.san:"Starting position";
  el("move").textContent=label+(end?" · "+outcome:"");
  el("seek").value=ply;
  el("seek").setAttribute("aria-valuetext",el("move").textContent);
  el("first").disabled=el("prev").disabled=!ply;
  el("end").disabled=el("next").disabled=end;
  renderBoard(el("board"),new Chess(fen),move,flipped,label);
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
  el("play").textContent=playing?"Pause":"Replay";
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
const fields=colors.map(color=>{
  const label=node("label","","estimate88");
  const name=node("b",color);
  name.prepend(node("i","",color.toLowerCase()+"Disc88"));
  const number=document.createElement("input"),range=document.createElement("input");
  number.type="number";number.placeholder="Rating";number.inputMode="numeric";
  number.id="estimate"+color;number.required=true;label.htmlFor=number.id;
  range.type="range";range.step=1;
  range.setAttribute("aria-label",color+" rating slider");
  number.setAttribute("aria-label",color+" rating");
  for(const field of [range,number]){field.min=400;field.max=3000;}
  range.oninput=()=>{number.value=range.value;};
  number.oninput=()=>{if(number.validity.valid)range.value=number.value;};
  // Allow selecting the original thumb position without having to move it.
  range.onclick=()=>{number.value=range.value;};
  label.append(name,number);
  el("fields").append(label,range);
  return {number,range};
});
function results(data){
  const {stats,answer}=data;
  el("estimates").hidden=!!answer;
  el("reveal").hidden=!answer;
  el("record").replaceChildren();
  for(const [label,value] of [["Played",stats.played],["Best score",stats.best??"—"],["Day streak",stats.streak]]){
    const item=node("div","");
    item.append(node("strong",value),node("small",label));
    el("record").append(item);
  }
  if(!answer)return;
  el("score").replaceChildren(node("strong",answer.points),node("small"," / 1,000 points"));
  el("differences").replaceChildren();
  for(const side of colors){
    const actual=answer[side.toLowerCase()],guess=answer["your"+side],difference=guess-actual;
    const line=node("div","","actual88");
    line.append(node("i","",side.toLowerCase()+"Disc88"),node("b",side),node("strong",actual),
      node("small","You guessed "+guess+" · "+(difference?Math.abs(difference)+(difference>0?" high":" low"):"Exact match")));
    el("differences").append(line);
  }
  el("shared").textContent="Come back tomorrow for a new game.";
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
  for(const {number,range} of fields)number.disabled=range.disabled=true;
  try{
    const data=await rpc("academy_guess_elo",guess||{});
    if(ticket!==version)return;
    if(data.error==="expired")return request();
    if(data.error==="limit")throw Error("limit");
    if(!data.line||!data.stats)throw Error();
    const changed=current?.day!==data.day;
    if(changed){
      loadReplay(data.line);
      flipped=false;
      for(const {number,range} of fields){number.value="";range.value=1500;}
      el("copy").hidden=true;el("copy").value="";
    }
    current=data;
    const [seconds,bonus]=data.clock.split("+");
    el("clock").textContent=data.kind+" · "+Number(seconds)/60+"+"+bonus;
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
  const text="I scored "+current.answer.points+"/1,000 on Guess the Elo · "+current.day+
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
