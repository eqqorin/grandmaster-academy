import { Chess } from "./assets/chess.mjs";
import { puzzles } from "./library-data.js?v=76";
import { analyzePuzzle97 } from "./puzzle-analysis97.js?v=97";

// A friendly comparison, never a ranked score. Only a public puzzle ID,
// elapsed milliseconds and mistake counts travel in the link.
const validScore = n => Number.isSafeInteger(n) && n > 0 && n <= 86400000;
export function parseRace99(value) {
  if (typeof value!=="string" || value.length>64 ||
      !/^[A-Za-z0-9]{5}(?:\.[1-9]\d{0,7}\.(?:0|[1-9]\d{0,3})){1,2}$/.test(value)) return null;
  const [id,a,b,c,d]=value.split(".");
  if(!validScore(+a) || (c && !validScore(+c)))return null;
  return {id,first:{ms:+a,misses:+b},second:c?{ms:+c,misses:+d}:null};
}
export function raceURL99(href,id,first,second) {
  const token=[id,first.ms,first.misses,...(second?[second.ms,second.misses]:[])].join(".");
  if(!parseRace99(token))throw Error("Invalid result");
  const url=new URL("./",href);
  url.searchParams.set("go","lab");
  url.searchParams.set("race",token);
  return url.href;
}
const secs = ms => (ms/1000).toFixed(3)+" s";
const names={k:"king",q:"queen",r:"rook",b:"bishop",n:"knight",p:"pawn"};
function make(parent,tag,text="",id="") {
  const el=document.createElement(tag);
  if(id)el.id=id;
  if(text)el.textContent=text;
  parent.append(el);
  return el;
}
function button(parent,text,fn,id) {
  const el=make(parent,"button",text,id);
  el.type="button";
  el.onclick=fn;
  return el;
}

let active;
export function raceGhost124(rpc){
  race(null,()=>rpc("academy_ghost124",{}));
}
function race(invite,archive=null) {
  if(window.inMatch || active)return;
  const dialog=make(document.body,"dialog","","race99");
  dialog.setAttribute("aria-labelledby","raceTitle99");
  const head=make(dialog,"header");
  const title=make(head,"div");
  make(title,"small","Puzzle Lab");
  make(title,"h2",archive?"Ghost race":"Challenge a friend","raceTitle99");
  button(head,"Close",close);
  const body=make(dialog,"div","","raceBody99");
  let interval,stage=0;
  function close() {
    if(active!==close)return;
    active=null;
    clearInterval(interval);
    if(dialog.open)dialog.close();
    dialog.remove();
  }
  function reset(){
    ++stage;
    clearInterval(interval);
    body.replaceChildren();
  }
  active=close;
  dialog.onclose=close;
  dialog.oncancel=close;
  dialog.showModal();
  function begin(row,first) {
    if(active!==close || window.inMatch)return;
    reset();
    const [id,fen,line]=row;
    const game=new Chess(fen), side=game.turn(), black=side==="b";
    let from="",ply=0,misses=0,finished=false;
    const bar=make(body,"div","","raceBar99");
    make(bar,"b",(black?"Black":"White")+" to move");
    const time=make(bar,"time","0.0 s");
    let pace;
    if(first){
      const strip=make(body,"div","","racePace124");
      const label=make(strip,"span",(archive?"Ghost":"Friend")+" · "+secs(first.ms));
      pace=make(strip,"progress");
      pace.max=first.ms;pace.value=0;
      pace.setAttribute("aria-label",label.textContent);
    }
    const board=make(body,"div","","raceBoard99");
    board.dataset.puzzle=id;
    board.setAttribute("role","group");
    board.setAttribute("aria-label","Timed puzzle");
    const promotion=make(body,"div","","racePromote99");
    const note=make(body,"div","Find the best continuation.","raceNote99");
    note.setAttribute("role","status");
    function draw() {
      board.replaceChildren();
      const choices=from?game.moves({square:from,verbose:true}):[];
      for(let i=0;i<64;i++){
        const pos=black?63-i:i;
        const square="abcdefgh"[pos%8]+(8-(pos>>3));
        const piece=game.get(square);
        const tile=button(board,"",()=>{
          if(finished||window.inMatch)return;
          promotion.replaceChildren();
          if(piece?.color===side){from=from===square?"":square;draw();return;}
          const moves=choices.filter(m=>m.to===square);
          if(moves.length===1)submit(moves[0]);
          else if(moves.length>1)for(const m of moves)button(promotion,names[m.promotion],()=>submit(m));
          else note.textContent=from?"Choose a marked square.":"Choose a piece first.";
        });
        tile.dataset.square=square;
        tile.className=((i%8+(i>>3))%2?"rDark":"rLight")+(from===square?" rFrom":"")+
          (choices.some(m=>m.to===square)?" rTarget":"");
        tile.setAttribute("aria-label",square+(piece?" "+(piece.color==="w"?"white ":"black ")+names[piece.type]:""));
        if(piece)tile.append(window.academyPiece("kqrbnp".indexOf(piece.type)+(piece.color==="b"?6:0)));
        if(i%8===0)tile.dataset.rank=square[1];
        if(i>=56)tile.dataset.file=square[0];
      }
    }
    function submit(move) {
      if(finished||window.inMatch||active!==close)return;
      const elapsed=Math.max(1,Math.round(performance.now()-start));
      promotion.replaceChildren();
      from="";
      if(move.lan!==line[ply]&&!move.san.endsWith("#")){
        ++misses;
        window.academySound?.play("incorrect");
        note.textContent="Try another move. Mistakes · "+misses;
        draw();
        return;
      }
      game.move(move.lan);ply++;
      if(ply===line.length || game.isCheckmate()){
        finished=true;
        window.dispatchEvent(new Event("puzzleSolved125"));
        window.academySound?.play("win");
        const result={ms:elapsed,misses};
        const moves=game.history({verbose:true}).map(m=>m.lan);
        recap(row,first||result,first?result:null,moves);
        return;
      }
      const reply=game.move(line[ply++]);
      note.textContent="Opponent played "+reply.san+". Find the next move.";
      window.academySound?.play("move");
      draw();
    }
    draw();
    const start=performance.now();
    interval=setInterval(()=>{
      const ms=performance.now()-start;
      time.textContent=(ms/1000).toFixed(1)+" s";
      if(pace){
        pace.value=Math.min(ms,first.ms);
        if(ms>=first.ms&&!pace.dataset.done){
          pace.dataset.done="1";
          pace.previousSibling.textContent=(archive?"Ghost":"Friend")+" finished · "+secs(first.ms);
        }
      }
    },100);
  }
  function recap(row,first,second,solution) {
    reset();
    const [id,fen,line]=row;
    const readOnly=!solution;
    const gap=second?Math.abs(first.ms-second.ms):0;
    make(body,"h3",!second?"Your time is set":!gap?"A tie":
      (readOnly?(first.ms<second.ms?"Challenger":"Friend"):first.ms<second.ms?(archive?"Ghost":"Your friend"):"You")+
      " won by "+secs(gap));
    const results=make(body,"div","","raceScores99");
    const show=(label,score)=>{
      const box=make(results,"div");
      make(box,"small",label);
      make(box,"strong",secs(score.ms));
      make(box,"span",score.misses+" mistake"+(score.misses===1?"":"s"));
    };
    show(archive?"Ghost":readOnly?"Challenger":second?"Friend":"You",first);
    if(second)show(readOnly?"Friend":"You",second);
    if(!archive && !readOnly && validScore(first.ms) && first.misses<10000 && (!second||validScore(second.ms)&&second.misses<10000)){
      make(body,"p",second?"Send both times back to your friend.":"Share this puzzle. Your friend starts with a hidden board and races your time.");
      const link=make(body,"input","","raceLink99");
      link.type="text";link.readOnly=true;
      link.value=raceURL99(location.href,id,first,second);
      link.setAttribute("aria-label",second?"Result link":"Challenge link");
      link.onfocus=()=>link.select();
      const copy=button(body,second?"Copy results":"Copy challenge link",async()=>{
        try {await navigator.clipboard.writeText(link.value);copy.textContent="Link copied";}
        catch {link.focus();link.select();copy.textContent="Select and copy the link";}
      },"raceCopy99");
      copy.className="rPrimary";
    }
    if(archive){
      make(body,"small","Practice only. Sprint scores and ratings stay unchanged.");
      const actions=make(body,"div","","raceActions99");
      button(actions,"Race again",()=>begin(row,first));
      button(actions,"Another ghost",()=>setup(null));
      button(actions,"Analyze",()=>analyzePuzzle97({fen,moves:solution,title:"Ghost race"}));
      if(second.ms<first.ms)window.buzz85?.();
      return;
    }
    make(body,"small","Friendly times only. No rating or XP. Links contain the puzzle ID, times and mistake counts.");
    const actions=make(body,"div","","raceActions99");
    button(actions,"Analyze",()=>analyzePuzzle97({fen,moves:solution||line,title:"Friend challenge"}));
    button(actions,"New challenge",()=>setup(null));
  }
  async function setup(token) {
    reset();
    const generation=stage;
    const message=make(body,"p","Preparing a puzzle…");
    if(archive){
      try{
        const g=await archive();
        if(active!==close||generation!==stage||window.inMatch)return;
        if(!g||g.error)throw Error();
        if(!g.ms){
          message.textContent="No eligible ghosts yet. Finish today’s Daily Sprint to race a recorded time, or try a friend’s challenge.";
          button(body,"Daily Sprint",()=>{close();document.querySelector("[data-youtube106]")?.click()});
          button(body,"Challenge a friend",()=>{close();race(null)});
          return;
        }
        const proof=new Chess(g.fen);
        if(!validScore(g.ms)||!g.line?.length||g.line.length%2!==1)throw Error();
        for(const move of g.line)if(proof.move(move)?.lan!==move)throw Error();
        message.textContent=(g.personal?"Your recorded time":"Another player’s time")+" · "+g.day+" · Puzzle "+g.slot;
        make(body,"h3","Beat "+secs(g.ms));
        make(body,"p","Race the recorded Daily Sprint time on the same position. Your clock starts when the board opens and runs through mistakes.");
        make(body,"small","Unranked practice · No changes to your first attempt");
        button(body,"Race ghost",()=>begin(["ghost",g.fen,g.line],{ms:g.ms,misses:0}),"raceBegin99").className="rPrimary";
      }catch{
        if(active!==close||generation!==stage)return;
        message.textContent="Can’t load the recorded time. Check your connection.";
        button(body,"Try again",()=>setup(null));
      }
      return;
    }
    let rows;
    try {rows=await puzzles()} catch {
      if(active!==close || generation!==stage)return;
      message.textContent="Puzzles unavailable. Check your connection.";
      button(body,"Try again",()=>setup(token));
      return;
    }
    if(active!==close || window.inMatch || generation!==stage)return;
    const data=parseRace99(token);
    const row=data&&rows.find(r=>r[0]===data.id);
    if(token!==null&&!row){
      message.textContent="This challenge link is incomplete or unavailable.";
      button(body,"Start a new challenge",()=>setup(null));
      return;
    }
    if(data?.second)return recap(row,data.first,data.second,null);
    const intro=make(body,"h3");
    const options=make(body,"div","","raceOptions99");
    if(row){
      message.textContent="Your friend solved this puzzle in";
      intro.textContent=secs(data.first.ms);
      make(options,"p","Same starting position. Your time starts when you reveal the board.");
    }else{
      message.remove();
      intro.textContent="Who can solve it faster?";
      make(options,"p","Solve a fresh puzzle, then share your time. Your friend plays the same position.");
      const skill=make(options,"select","","raceLevel99");
      skill.setAttribute("aria-label","Puzzle difficulty");
      for(const [text,value] of [["Starter · up to 1000","0"],["Club · 1001–1600","1"],["Advanced · over 1600","2"]])
        skill.add(new Option(text,value));
    }
    make(body,"small","The clock runs until you solve it, including retries. No account required.");
    button(body,"Start timer",()=>{
      if(row)return begin(row,data.first);
      const level=Number(options.querySelector("select").value);
      const pool=rows.filter(r=>(r[3]<=1000?0:r[3]<=1600?1:2)===level);
      begin(pool[Math.floor(Math.random()*pool.length)],null);
    },"raceBegin99").className="rPrimary";
  }
  setup(invite);
}
if(typeof document!=="undefined"){
  const params=new URLSearchParams(location.search);
  const invited=!location.hash&&params.get("go")==="lab"&&params.size===2&&params.has("race");
  document.getElementById("raceLaunch99").onclick=()=>race(null);
  if(invited)window.addEventListener("academyReady",()=>{
    if(!document.getElementById("lab").classList.contains("hidden")&&!window.inMatch)race(params.get("race"));
  },{once:true});
  for(const key of ["pagehide","liveStart","visit","identityChanged"])window.addEventListener(key,()=>active?.());
}
