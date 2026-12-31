import { Chess } from "./assets/chess.mjs";
import { openDrill } from "./training.js?v=123";

const piece={k:"king",q:"queen",r:"rook",b:"bishop",n:"knight",p:"pawn"};
const side=c=>c==="w"?"White":"Black";
const byId=id=>(globalThis.academyViews ?? document).getElementById(id);
const uci=/^[a-h][1-8][a-h][1-8][qrbn]?$/;
const moves=n=>n+(n===1?" move":" moves");

function alternative(row,board,best){
  const line=[best.san];
  if(row.line?.[0]===best.san){
    for(const move of row.line.slice(1,4)){
      if(typeof move!=="string"||move.length>12)break;
      try{line.push(board.move(move).san);}catch{break;}
    }
  }
  return line.join("  ");
}

// All feedback comes from one completed Crownforge review. Replay candidate
// moves before describing them, including rows restored from the review cache.
function lesson(row,card,at){
  const actual=new Chess(row.fen), suggested=new Chess(row.fen);
  if(actual.turn()!==row.side||!uci.test(row.played)||!uci.test(row.bestU))return;
  const played=actual.move(row.played), best=suggested.move(row.bestU);
  if(played.lan===best.lan||played.san!==card.san||best.san!==card.best||played.san.endsWith("#"))return;
  const number=row.fen.split(" ")[5]+(row.side==="w"?".":"…");
  const them=side(actual.turn());
  let reply;
  if(uci.test(row.refutation)){
    try{reply=new Chess(actual.fen()).move(row.refutation);}catch{}
  }
  const continuation=number+" "+played.san;
  let heading="Improve your position", cue="Compare the squares available to your "+piece[best.piece]+".";
  let why=best.san+" puts the "+piece[best.piece]+" on "+best.to+".";
  if(suggested.isCheckmate()){
    heading="Finish the attack";
    cue="You had mate in one. Which check covers the last escape square?";
    why=best.san+" ends the game. The king cannot move, capture the attacker or block the check.";
  }else if(card.theme==="Prevent checkmate"||reply?.san.endsWith("#")){
    const mate=reply?.san.endsWith("#")?reply.san:actual.moves().find(s=>s.endsWith("#"));
    if(mate&&!suggested.moves().some(s=>s.endsWith("#"))){
      heading="Protect your king";
      cue=them+" can play "+mate+". Find a move that prevents immediate mate.";
      why=best.san+" removes all immediate mating replies.";
    }
  }else if(best.promotion){
    heading="Choose your promotion";
    cue="Check how each promotion changes the opponent’s legal replies.";
    why=best.san+" promotes your pawn to a "+piece[best.promotion]+".";
  }else if(card.theme==="Knight fork"){
    const targets=suggested.board().flat().filter(p=>p&&p.color!==row.side&&
      "kqr".includes(p.type)&&suggested.attackers(p.square,row.side).includes(best.to));
    if(best.piece==="n"&&targets.length>=2){
      heading="Find the fork";
      cue="Look for a square where your knight attacks two valuable pieces at once.";
      why=best.san+" attacks "+targets.map(p=>"the "+piece[p.type]+" on "+p.square).join(" and ")+".";
    }
  }else if(best.captured){
    heading="Calculate the exchange";
    cue="Look for a capture and calculate the strongest recapture before moving.";
    why=best.san+" takes the "+piece[best.captured]+(best.isEnPassant()?" en passant":" on "+best.to)+".";
  }else if(suggested.isCheck()){
    heading="Use a forcing move";
    cue="Compare your checks. Which one limits the opponent’s choices?";
    why=best.san+" gives check. "+them+" must answer it immediately.";
  }else if(best.isKingsideCastle()||best.isQueensideCastle()){
    heading="Find king safety";
    cue="Consider whether you can protect your king and activate a rook in one move.";
    why=best.san+" castles and brings your rook toward the center.";
  }
  let prompt="You played "+continuation+". ";
  if(reply&&!reply.san.endsWith("#")&&!suggested.isCheckmate()&&
    (reply.captured||reply.san.endsWith("+"))){
    prompt+=them+" can answer with "+reply.san+(reply.captured?", taking your "+piece[reply.captured]:"")+". ";
  }
  return {at,card,heading,prompt:prompt+cue,why,continuation,line:alternative(row,suggested,best)};
}

export function coaching123({rows=[],all=[],cards=[],source}={},color){
  if(!["w","b"].includes(color))return [];
  const candidates=new Map(cards.filter(c=>c.source===source).map(c=>[c.fen,c]));
  const ranked=rows.filter(r=>r.side===color&&Number.isFinite(r.loss)&&r.loss>=.65&&
    candidates.get(r.fen)?.bestU===r.bestU).sort((a,b)=>b.loss-a.loss);
  const lessons=[];
  for(const row of ranked){
    const at=all.indexOf(row);
    if(at<0)continue;
    try{
      const item=lesson(row,candidates.get(row.fen),at);
      if(item)lessons.push(item);
    }catch{/* Ignore a damaged cached position, preserving the standard review. */}
    if(lessons.length===3)break;
  }
  return lessons;
}

function add(parent,tag,text,cls){
  const n=document.createElement(tag);
  if(cls)n.className=cls;
  if(text)n.textContent=text;
  if(tag==="button")n.type="button";
  parent.append(n);
  return n;
}
function coaching(detail){
  const root=byId("practice94");
  if(!root||window.inMatch||byId("trainSummary").hidden)return;
  root.querySelectorAll(".picks123,.answer123").forEach(n=>n.remove());
  const lessons=coaching123(detail,byId("trainingSide").value);
  if(!lessons.length)return;
  const retry=byId("retryReview"), cue=byId("cue94"), heading=byId("skill94");
  const picks=add(root,"div","","picks123");
  picks.setAttribute("role","group");
  picks.setAttribute("aria-label","Practice a reviewed move");
  picks.hidden=lessons.length<2;
  heading.before(picks);
  const reveal=add(root,"details","","answer123");
  retry.after(reveal);
  add(reveal,"summary","Show Crownforge’s line");
  const why=add(reveal,"p"),line=add(reveal,"strong");
  const jump=add(reveal,"button","View on board");
  function select(item){
    for(const [i,b] of [...picks.children].entries())b.setAttribute("aria-pressed",String(lessons[i]===item));
    heading.textContent=item.heading;
    cue.textContent=item.prompt;
    cue.hidden=false;
    reveal.open=false;
    why.textContent=item.why;
    line.textContent=item.line;
    jump.onclick=()=>{
      if(window.inMatch||!window.jump85)return;
      // jump85 selects the played move. Show the same best move as the line.
      window.jump85(item.at);
      const best=byId("reviewAlternative");
      best.click();
      best.focus({preventScroll:true});
    };
    retry.textContent="Retry "+item.continuation;
    retry.hidden=retry.disabled=false;
    retry.onclick=()=>openDrill(item.card);
  }
  for(const item of lessons)add(picks,"button",item.continuation).onclick=()=>select(item);
  select(lessons[0]);
}

// The finishing screen never starts an engine. Describe a real feature of
// the final position while the normal Review game action runs only on click.
export function closingTip123(board,color,reason){
  if(!["w","b"].includes(color))return "";
  if(reason==="Time")return board.turn()===color?
    "Your clock ran out. Try a game with increment so each move adds time.":
    "Your opponent ran out of time. Review the last position to see how the game might have continued.";
  if(reason==="Stalemate"&&board.isStalemate())return board.turn()===color?
    "Your king was safe, but you had no legal move. That saved half a point.":
    "Your last move left no legal reply without giving check. Leave an escape square until you can force mate.";
  if(reason!=="Checkmate"||!board.isCheckmate())return "";
  const loser=board.turn(),winner=loser==="w"?"b":"w";
  const king=board.findPiece({type:"k",color:loser})[0];
  const checkers=board.attackers(king,winner);
  const cause=checkers.map(s=>piece[board.get(s).type]+" on "+s).join(" and ");
  if(!cause)return "";
  return winner===color?
    "Your "+cause+" delivered mate. Replay the finish and find what covered the king’s escape squares.":
    "The "+cause+" trapped your king on "+king+". Review the move before mate and look for a defense.";
}

export function puzzle123({fen,plies}={}){
  if(typeof fen!=="string"||fen.length>120||!Number.isInteger(plies)||plies<1||plies>128)return;
  try{
    const game=new Chess(fen);
    if(game.isGameOver())return;
    return {title:"Puzzle solved",detail:side(game.turn())+" to move · "+moves(Math.ceil(plies/2)),
      caption:"Can you find the first move?",fen:game.fen(),color:game.turn(),url:"https://gmacademy.app/?go=lab"};
  }catch{return;}
}

// Whitelist the card fields. Never copy a player name, PGN header, session
// URL, invitation ID or a free-form server reason into the image or caption.
export function win123({fen,result,color,reason,mode}={}){
  if(typeof fen!=="string"||fen.length>120||!["online","bot"].includes(mode)||!["w","b"].includes(color)||
    result!==(color==="w"?"1-0":"0-1"))return;
  try{
    const game=new Chess(fen);
    const label=reason==="Checkmate"&&game.isCheckmate()?"Checkmate":
      reason==="Time"?"Time expired":reason==="Resignation"?"Resignation":"Final position";
    return {title:"Victory",detail:side(color)+" wins · "+label,
      caption:(mode==="bot"?"Practice game":"Online match")+"   ·   "+(color==="w"?"1–0":"0–1"),
      color,fen:game.fen(),url:"https://gmacademy.app/?go="+(mode==="bot"?"arena":"online")};
  }catch{return;}
}

// Render a single self-contained SVG of the Academy pieces. Its source is
// static local vector artwork so export never requests an image from a player.
async function pieceLayer(cells){
  const ns="http://www.w3.org/2000/svg";
  const svg=document.createElementNS(ns,"svg");
  svg.setAttribute("viewBox","0 0 800 800");
  svg.setAttribute("width","800");
  svg.setAttribute("height","800");
  for(const [i,p] of cells.entries()){
    if(!p)continue;
    const glyph=window.academyPiece("kqrbnp".indexOf(p.type)+(p.color==="b"?6:0));
    for(const [a,v] of Object.entries({x:i%8*100+5,y:(i>>3)*100+5,width:90,height:90}))glyph.setAttribute(a,v);
    svg.append(glyph);
  }
  const image=new Image();
  image.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(new XMLSerializer().serializeToString(svg));
  await image.decode();
  return image;
}
async function draw(card){
  const cells=new Chess(card.fen).board().flat();
  if(card.color==="b")cells.reverse();
  const [layer]=await Promise.all([pieceLayer(cells),
    Promise.allSettled([document.fonts?.load('700 85px "Academy Display"'),document.fonts?.load("700 42px AcademySans")])]);
  const art=document.createElement("canvas");
  art.width=1080;art.height=1350;
  const ctx=art.getContext("2d");
  const gold="#f5d092",white="#fff9eb",pale="#e2d4e6";
  const bg=ctx.createRadialGradient(545,545,30,540,610,880);
  bg.addColorStop(0,"#513367");bg.addColorStop(.68,"#24182f");bg.addColorStop(1,"#100f1b");
  ctx.fillStyle=bg;ctx.fillRect(0,0,1080,1350);
  ctx.strokeStyle="#d7af7166";ctx.lineWidth=2;
  ctx.strokeRect(30,30,1020,1290);
  function text(label,y,size,color,serif=false){
    ctx.font="700 "+size+"px "+(serif?'"Academy Display", Georgia, serif':"AcademySans, sans-serif");
    ctx.fillStyle=color;ctx.textAlign="center";ctx.fillText(label,540,y,950);
  }
  function diamond(x,y){
    ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);ctx.fillStyle=gold;
    ctx.fillRect(-8,-8,16,16);ctx.restore();
  }
  for(const x of [30,1050])for(const y of [30,1320])diamond(x,y);
  text("GRANDMASTER   ACADEMY",103,36,gold);
  text(card.title,213,105,white,true);
  text(card.detail,276,42,pale);
  ctx.save();
  ctx.translate(140,339);
  ctx.fillStyle="#100b15";ctx.shadowColor="#08050ccc";ctx.shadowBlur=45;
  ctx.fillRect(-12,-12,824,824);ctx.shadowBlur=0;
  ctx.strokeStyle=gold;ctx.strokeRect(-10,-10,820,820);
  for(let i=0;i<64;i++){
    const row=i>>3,col=i%8;
    ctx.fillStyle=(col+row)%2?"#916e88":"#f3dfbb";
    ctx.fillRect(col*100,row*100,100,100);
  }
  ctx.drawImage(layer,0,0,800,800);
  ctx.restore();
  text(card.caption,1220,42,white);
  text("gmacademy.app",1283,33,gold);
  return new Promise((resolve,reject)=>art.toBlob(blob=>blob?resolve(blob):reject(Error("PNG unavailable")),"image/png"));
}
function preview(button,card){
  button.setAttribute("aria-haspopup","dialog");
  button.onclick=async()=>{
    if(window.inMatch||!button.isConnected||button.disabled)return;
    button.disabled=true;
    const owner=window.academyLocalProfile;
    try{
      const {showResult117}=await import("./result117.js?v=123");
      if(button.isConnected&&!window.inMatch&&owner===window.academyLocalProfile){
        await showResult117(card.title,card.detail,card.url,()=>draw(card));
      }
    }catch{
      if(button.isConnected)button.textContent="Retry image preview";
    }finally{button.disabled=false;}
  };
}
function victory(dialog,card){
  if(!card||dialog.querySelector("[data-win123]"))return;
  const share=add(dialog,"button","Share result","resultLink");
  share.dataset.win123="";
  preview(share,card);
}
function result({dialog,board,position,side:color,result,reason}){
  if(window.inMatch||!dialog||!["aboard","liveBoard"].includes(board?.id)||!color)return;
  const tip=closingTip123(position,color,reason);
  if(tip&&dialog.querySelector(".reviewAction")){
    const node=dialog.querySelector(".resultTip")||add(dialog,"p","","resultTip");
    node.textContent=tip;
    if(!node.previousElementSibling?.matches("#mateReason,.resultLink"))
      dialog.querySelector(".primary")?.before(node);
  }
  // Only a standard computer game or a public online match can share a
  // diagram. Private games keep the existing text-only score artwork.
  if(board.id==="aboard"&&!position.getHeaders().FEN){
    victory(dialog,win123({fen:position.fen(),color,result,reason,mode:"bot"}));
  }else if(board.id==="liveBoard"){
    live.set(dialog,{fen:position.fen(),color,result,reason,mode:"online"});
    // completed68 fires synchronously after result84. Never let a later
    // public match qualify a private diagram left open on screen.
    queueMicrotask(()=>live.delete(dialog));
  }
}
const live=new WeakMap();
if(typeof document!=="undefined"){
  window.addEventListener("reviewCardsChanged",({detail})=>{
    // training.js finishes filling the standard controls after it dispatches.
    queueMicrotask(()=>coaching(detail));
  });
  window.addEventListener("result84",({detail})=>{if(detail)result(detail);});
  window.addEventListener("completed68",({detail:{game}})=>{
    const dialog=byId("mateResult"),snapshot=live.get(dialog);
    if(!snapshot||window.inMatch||game?.kind!=="queue"||game.waiting||
      game.side!==snapshot.color||game.result!==snapshot.result)return;
    live.delete(dialog);
    victory(dialog,win123(snapshot));
  });
  window.addEventListener("solved123",({detail})=>{
    if(window.inMatch)return;
    const card=puzzle123(detail);
    if(!card)return;
    for(const slot of (globalThis.academyViews ?? document).querySelectorAll('[data-previous97="regular"]')){
      let share=slot.nextElementSibling;
      if(!share?.matches(".puzzleCard123")){
        share=add(slot.parentElement,"button","Share puzzle card","puzzleCard123");
        slot.after(share);
      }
      preview(share,card);
    }
  });
  window.addEventListener("identityChanged",()=>{
    for(const share of (globalThis.academyViews ?? document).querySelectorAll(".puzzleCard123"))share.remove();
    byId("mateResult")?.querySelector("[data-win123]")?.remove();
    byId("practice94")?.querySelectorAll(".picks123,.answer123").forEach(n=>n.remove());
  });
}
