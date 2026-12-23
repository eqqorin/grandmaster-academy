import {guestDaily,loadPractice,savePractice} from "./guest90.js?v=93";
import "../previous97.js?v=125";
import {analyzePuzzle97} from "../puzzle-analysis97.js?v=97";
import {Chess} from "../assets/chess.mjs";
import {usage125} from "../signals125.js?v=125";
import {project,publishable} from "../config.js?v=warm1";

const el=id=>document.getElementById(id);
const names={k:"king",q:"queen",b:"bishop",n:"knight",r:"rook",p:"pawn"};
const query=new URLSearchParams(location.search), playtest=query.get("playtest")==="1";
let requested=playtest?null:query.get("id");
const url=new URL("./",location.href);
const game=new Chess();
let side,color,from="",last=null,done=false,busy=false;
let current,practice,assignment;
const local=window.academyLocalProfile==="guest";
// member.js verifies membership before this separate page loads. Keep analytics
// independent of challenge scoring, rewards and paid test eligibility.
const track=usage125(async (op,payload)=>{
  const session=JSON.parse(sessionStorage.getItem("gm-auth-tab-v1")||"null");
  if(!session?.access_token || session.user?.id!==window.academyLocalProfile) return;
  const result=await fetch(project+"/rest/v1/rpc/academy_retention125",{
    method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000),
    headers:{apikey:publishable,Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},
    body:JSON.stringify({op,payload})
  });
  if(!result.ok)throw Error("Usage unavailable");
  return result.json();
},()=>!local);
document.body.dataset.coords=window.academyBoardTheme.read().coords==="off"?"off":"on";
if(playtest){
  el("rating82").insertAdjacentHTML("beforebegin",`
    <strong id="playtestProgress" role="status" aria-atomic="true">Checking playtest progress…</strong>
    <small id="playtestHelp">Try a legal move on five different puzzles. Wrong moves count. Repeating a puzzle adds nothing. If stuck, reveal the solution after trying.</small>`);
  el("finish").insertAdjacentHTML("beforebegin",`
    <button id="playtestReveal" type="button" hidden>Reveal solution</button>`);
  el("finish").insertAdjacentHTML("afterend",`
    <a id="playtestBack" class="button" href="../?account=1">Back to My account</a>`);
  el("playtestReveal").onclick=()=>action("reveal");
  el("retry").hidden=true;
  el("streak").parentElement.hidden=true;
  document.querySelector('a[href="../?go=rush"]').hidden=true;
}
function playtestError(message,retry=true){
  el("playtestProgress").textContent="Playtest progress unavailable";
  el("playtestHelp").hidden=true;
  for(const id of ["board","side","rating82","finish","playtestReveal"])el(id).hidden=true;
  el("reconnect82").hidden=!retry;
  feedback(message,"miss");
}
function playtestStatus(s){
  const complete=s.playtestCount===5;
  el("playtestProgress").textContent="Playtest · "+s.playtestCount+" of 5 puzzles attempted";
  if(complete){
    el("playtestHelp").textContent="Puzzle task complete. Return to My account to continue your playtest.";
    el("playtestBack").classList.add("gold");
    el("finish").hidden=true;
  }
  el("playtestReveal").hidden=s.done||!(s.attempts>0||s.path.length||s.verdict==="miss"||s.verdict==="continue");
  // A revealed line can be analyzed without adding a solve to puzzle history.
  if(s.done&&s.verdict!=="solved"){
    const slot=document.querySelector('[data-previous97="daily"]');
    const puzzle={fen:s.fen,moves:s.path,title:document.querySelector("h1").textContent};
    const button=document.createElement("button");
    button.type="button";
    button.textContent="Analyze";
    button.setAttribute("aria-haspopup","dialog");
    button.onclick=()=>{if(!analyzePuzzle97(puzzle))feedback("Analysis unavailable.");};
    slot.replaceChildren("Previous puzzle",button);
    slot.hidden=false;
  }
}
let pool;
async function guestPuzzle(next){
  pool??=await (await fetch("../assets/problems.json")).json();
  const daily=guestDaily(next);
  const row=pool.find(r=>r[0]===daily.id);
  practice=row[2];
  render(loadPractice(row,daily.ordinal));
  el("message").textContent="";
}
const notation=()=>game.history().join("  ");
function feedback(text,state=""){
  el("feedback").textContent=text;
  el("feedback").dataset.state=state;
}
function draw() {
  const board = el("board");
  board.replaceChildren();
  window.academyDrag?.(board,game,()=>from,()=>!busy&&!done);
  for (let i = 0; i < 64; i++) {
    const j = side === "w" ? i : 63 - i,
      s = "abcdefgh"[j % 8] + (8 - (j >> 3)),
      p = game.get(s);
    const tile = document.createElement("button");
    tile.dataset.square = s;
    tile.classList.toggle("dark", !!(((j % 8) + (j >> 3)) % 2));
    tile.classList.toggle("last", last?.from === s || last?.to === s);
    tile.setAttribute(
      "aria-label",
      s +
        (p
          ? " " + (p.color === "w" ? "white" : "black") + " " + names[p.type]
          : ""),
    );
    if (p)
      tile.append(
        window.academyPiece(
          "kqrbnp".indexOf(p.type) + (p.color === "b" ? 6 : 0),
        ),
      );
    for (const [cls, text] of [
      ["rank", i % 8 === 0 ? s[1] : ""],
      ["file", i >= 56 ? s[0] : ""],
    ]) {
      if (text) {
        const label = document.createElement("span");
        label.className = cls;
        label.textContent = text;
        tile.append(label);
      }
    }
    tile.onclick = () => select(s);
    board.append(tile);
  }
  el("finish").hidden = !done;
}
function select(s) {
  if (busy || done) return;
  el("promotion").hidden = true;
  if (game.get(s)?.color === side) {
    from = s === from ? "" : s;
    const targets = new Set(from ? game.moves({square: from, verbose: true}).map(m => m.to) : []);
    for (const tile of el("board").children) {
      tile.classList.toggle("chosen", tile.dataset.square === from);
      tile.classList.toggle("target", targets.has(tile.dataset.square));
    }
    return;
  }
  if (!from) {
    feedback("Select a " + color.toLowerCase() + " piece first.");
    return;
  }
  const choices = game
    .moves({ square: from, verbose: true })
    .filter((m) => m.to === s);
  if (!choices.length) {
    feedback("Choose a marked square.");
    return;
  }
  if (choices.length === 1) return play(choices[0]);
  const row = el("promotion").querySelector(".row");
  row.replaceChildren();
  for (const m of choices) {
    const b = document.createElement("button");
    b.setAttribute("aria-label",names[m.promotion]);
    b.append(window.academyPiece("kqrbnp".indexOf(m.promotion)+(side==="b"?6:0)), names[m.promotion]);
    b.onclick = () => play(m);
    row.append(b);
  }
  el("promotion").hidden = false;
}
function render(s){
  current=s;
  side=s.fen.split(" ")[1];
  color=side==="w"?"White":"Black";
  from="";
  last=null;
  done=s.done;
  game.load(s.fen);
  for(const move of s.path)last=game.move(move);
  el("promotion").hidden=true;
  el("share").hidden=playtest;
  if(!playtest){
    let preview=el("preview200");
    if(!preview){
      preview=document.createElement("button");
      preview.id="preview200";
      preview.textContent="Save puzzle preview";
      el("share").after(preview);
    }
    preview.onclick=()=>savePreview(s.fen,s.id);
  }
  url.searchParams.set("id",s.id);
  el("today").hidden=!requested||done;
  el("next").textContent=requested?"Daily puzzle":"Next puzzle";
  el("edition").textContent="Puzzle rating "+s.difficulty;
  document.querySelector("h1").textContent=local&&!requested&&s.ordinal===1?"Daily puzzle":practice?"Practice":s.ordinal===1?"Daily puzzle":"Challenge "+s.ordinal;
  el("side").hidden=false;
  el("side").textContent=done?"Complete":color+" to move";
  el("side").classList.toggle("black",side==="b");
  el("rating82").hidden=!!practice;
  const gain=s.earned?"  (+"+s.earned+")":"";
  el("rating82").textContent="Challenge Elo  "+s.rating+gain;
  el("streak").textContent=practice?"Practice only":s.streak?s.streak+"-day streak · "+s.solved+" solved":"Solve to start a streak";
  el("reset").textContent=practice||s.assisted?"No rating or streak credit in practice.":
    "Your challenge rating starts at your chess Elo. New daily at 00:00 UTC.";
  if(local){
    const result=savePractice(s);
    if(result){
      el("streak").textContent="Guest practice · "+result.total+" solved";
      el("reset").textContent=result.temporary?"Storage unavailable. Progress lasts for this visit.":"Saved in this browser only. Guest solves stay off the leaderboard.";
    }
  }
  if(s.verdict==="solution"||done&&s.assisted&&!practice&&s.verdict!=="solved")feedback("Solution · "+notation(),"win");
  else if(done)feedback((game.isCheckmate()?"Checkmate!":"Solved!")+" · "+notation()+
    (practice||s.assisted?" · Practice":s.attempts?" · "+(s.attempts+1)+" attempts":" · First try"),"win");
  else if(s.verdict==="miss")feedback("Try another move. The position is unchanged.","miss");
  else if(s.path.length)feedback("Opponent played "+last.san+". Find the follow-up.");
  else feedback("Find the best move for "+color+".");
  if(s.verdict==="refresh")el("message").textContent="Position updated from your account.";
  draw();
  if(playtest)playtestStatus(s);
}
function practiceAction(action,move){
  const s={...current,verdict:"",assisted:true};
  const ply=s.path.length;
  if(action==="move"){
    if(move===practice[ply] || (ply===practice.length-1 && game.moves({verbose:true}).some(m=>m.lan===move&&m.san.endsWith("#")))){
      s.path=[...s.path,move,...practice.slice(ply+1,ply+2)];
      s.done=s.path.length===practice.length;
    }else s.verdict="miss";
  }
  return s;
}
async function action(kind,uci){
  if(busy)return;
  busy=true;
  el("promotion").hidden=el("manual").hidden=el("reconnect82").hidden=true;
  el("message").textContent="";
  try{
    if(practice && kind!=="next"){
      const result=practiceAction(kind,uci);
      render(result);
      return result.done && kind==="move";
    }
    if(local){
      return await guestPuzzle(kind==="next");
    }
    const token=JSON.parse(sessionStorage.getItem("gm-auth-tab-v1")||"null")?.access_token;
    if(playtest&&!token)return playtestError("Sign in with your approved playtest account to continue.",false);
    const payload={action:kind,run_id:assignment?.ticket,revision:assignment?.seq,move_uci:uci};
    const res=await fetch(project+"/rest/v1/rpc/"+(playtest?"academy_beta100":"academy_challenge"),{
      method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(12000),
      headers:{apikey:publishable,Authorization:"Bearer "+token,"Content-Type":"application/json"},
      body:JSON.stringify(playtest?{op:"challenge",payload}:payload)
    });
    if(playtest&&[401,403].includes(res.status))return playtestError("Sign in with your approved playtest account to continue.",false);
    if(res.status===401){location.reload();return;}
    if(!res.ok)throw Error();
    const s=await res.json();
    if(playtest){
      if(s.error==="limit")return playtestError("Please wait a minute before reloading the challenge.");
      if(s.error||!Number.isInteger(s.playtestCount)||s.playtestCount<0||s.playtestCount>5)throw Error();
    }
    if(s.error==="limit"){if(current)render(current);feedback("Please wait a minute before retrying.");el("reconnect82").hidden=false;return;}
    if(!s.ticket)throw Error();
    assignment=s;
    practice=null;
    render(s);
    return kind==="move" && s.done && s.verdict==="solved";
  }catch{
    if(playtest)return playtestError("Couldn't confirm progress. Reload the challenge or check your playtest status in My account.");
    if(current)render(current);
    feedback("Couldn’t sync. Reload to resume the last saved move.","miss");
    el("reconnect82").hidden=false;
  }finally{busy=false;}
}
function play(m){
  if(done||busy)return;
  track("puzzles");
  window.academySound?.move(m);
  const before=current.path.length, started=performance.now();
  // Show the player's legal move while the server checks it. Only its response scores.
  if(!practice){
    from="";
    last=game.move(m.lan);
    draw();
    game.undo();
    feedback("Checking…");
  }
  action("move",m.lan).then(solved=>{
    const delay=Math.max(0,155-(performance.now()-started));
    if(current.path.length===before+2)window.academySound?.move(last,delay);
    if(current.verdict==="miss")setTimeout(()=>window.academySound?.play("incorrect"),delay);
    if(!solved || !done || busy || window.inMatch)return;
    setTimeout(()=>window.academySound?.play("win"),delay);
    track("completed");
    window.previousPuzzle97?.({fen:current.fen,moves:current.path,title:document.querySelector("h1").textContent},"daily");
    // A challenge link identifies one specific position. Keep its result visible.
    if(!requested&&(!playtest||current.playtestCount<5))return action("next");
  });
}
el("reconnect82").onclick=()=>location.reload();
el("next").onclick=()=>{
  if(requested)location.assign("./");
  else action("next");
};
el("retry").onclick=()=>{
  if(busy||!done)return;
  practice=current.path;
  render({...current,path:[],done:false,assisted:true,verdict:""});
};
// Always use the starting position. Never export a player's solution or identity.
function savePreview(fen,id){
  const board=new Chess(fen),black=board.turn()==="b";
  const canvas=document.createElement("canvas");
  canvas.width=960;canvas.height=1120;
  const ctx=canvas.getContext("2d");
  ctx.fillStyle="#111c2a";ctx.fillRect(0,0,960,1120);
  ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#f6dfaa";
  ctx.font="bold 44px sans-serif";
  ctx.fillText((black?"Black":"White")+" to move",480,72);
  for(let i=0;i<64;i++){
    const r=i>>3,c=i%8,x=60+c*105,y=142+r*105;
    const p=board.get("abcdefgh"[black?7-c:c]+(black?1+r:8-r));
    ctx.fillStyle=(r+c)%2?"#628098":"#f8efd9";
    ctx.fillRect(x,y,105,105);
    if(!p)continue;
    const glyph="♚♛♜♝♞♟"["kqrbnp".indexOf(p.type)];
    ctx.font='82px "Segoe UI Symbol","Apple Symbols",serif';
    ctx.lineWidth=3;ctx.strokeStyle="#162137";
    ctx.strokeText(glyph,x+52,y+55);
    ctx.fillStyle=p.color==="w"?"#fff":"#162137";
    ctx.fillText(glyph,x+52,y+55);
  }
  ctx.fillStyle="#fff";ctx.font="32px sans-serif";
  ctx.fillText("gmacademy.app/puzzle/?id="+id,480,1049,865);
  const a=document.createElement("a");
  a.href=canvas.toDataURL("image/png");a.download="Academy-"+id+".png";a.click();
}
el("share").onclick = async () => {
  const text="Can you solve this chess position?";
  if (navigator.share) {
    try {
      await navigator.share({
        title: "Grandmaster Academy",
        text,
        url: url.href,
      });
      return;
    } catch (e) {
      if (e.name === "AbortError") return;
    }
  }
  try {
    await navigator.clipboard.writeText(url.href);
    el("message").textContent = "Puzzle link copied.";
  } catch {
    el("manual").hidden = false;
    el("link").value = url.href;
    el("link").select();
  }
};
async function start(){
  if(playtest&&local)return playtestError("Sign in with your approved playtest account to continue.",false);
  if(requested){
    try{
      const rows=await (await fetch("../assets/problems.json")).json();
      const row=rows.find(r=>r[0]===requested);
      if(row){
        const [id,fen,line,difficulty]=row;
        practice=line;
        render(local?loadPractice(row,0):{id,fen,difficulty,path:[],done:false,assisted:true});
        return;
      }
      el("invalid").hidden=false;
      history.replaceState(null,"","./");
      requested=null;
    }catch{
      feedback("Couldn’t load this board. Reconnect and retry.");
      el("reconnect82").hidden=false;
      return;
    }
  }
  await action("open");
}
start();
track("puzzlelist");
