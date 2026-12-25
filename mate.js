// Live recognition uses only moves already played. Never search the active
// position for continuations or call an engine on the opponent's turn.
window.academyBrilliance = (moves, i = moves.length - 1) => {
  const m=moves[i], start=moves[i-2], reply=moves[i-1];
  if (!m) return "";
  if (m.piece==="n" && m.captured==="q" && start?.piece==="n" &&
      start.to===m.from && start.san.endsWith("+") && reply.piece==="k" &&
      !reply.captured) return "Knight fork wins the queen";
  if (!m.san.endsWith("#")) return "";
  if (m.promotion && m.promotion!=="q") return "Checkmate by underpromotion";
  const value={p:1,n:3,b:3,r:5,q:9};
  for(const depth of [2,4]){
    const offer=moves[i-depth], taken=moves[i-depth+1];
    if(!offer || !(value[taken.captured]>(value[offer.captured]||0)))continue;
    const forcing=depth===2||start.san.endsWith("+");
    if(!forcing || !["n","b","r","q"].includes(taken.captured))continue;
    if(taken.to===offer.to && offer.san.endsWith("+") ||
       taken.captured==="q" && offer.captured && depth===4){
      return ({q:"Queen",r:"Rook",n:"Knight",b:"Bishop"})[taken.captured]+" sacrifice leads to mate";
    }
  }
  if(m.piece==="n"){
    // A smothered king is enclosed entirely by pieces of its own color.
    const squares=m.after.split(" ")[0].replaceAll("/","").replace(/[1-8]/g,n=>".".repeat(+n));
    const king=squares.indexOf(m.color==="w"?"k":"K");
    const adjacent=[...squares].filter((_,j)=>j!==king&&Math.abs(j%8-king%8)<=1&&Math.abs((j>>3)-(king>>3))<=1);
    if(adjacent.every(p=>m.color==="w"?/[a-z]/.test(p):/[A-Z]/.test(p)))return "Smothered mate";
  }
  return "";
};
window.academyMark = (board, move, reason) => {
  const old=board.querySelector(".spark83");
  if(old && reason && old.parentElement.dataset.square===move.to && old.title===reason)return;
  old?.remove();
  if(!move || !reason)return;
  const tile=board.querySelector('[data-square="'+move.to+'"]');
  if(!tile)return;
  const mark=document.createElement("span");
  mark.className="spark83";
  mark.title=reason;
  mark.setAttribute("role","img");
  mark.setAttribute("aria-label","Brilliant move. "+reason);
  mark.textContent="!!";
  tile.append(mark);
};

// Only local practice derives a result here. Match outcomes come from the server.
window.academyOutcome = (position) => {
  if (position.isCheckmate()) {
    return {
      result: position.turn() === "w" ? "0-1" : "1-0",
      reason: "Checkmate",
    };
  }
  if (!position.isDraw()) return null;
  const reason = position.isStalemate() ? "Stalemate"
    : position.isInsufficientMaterial() ? "Insufficient material"
    : position.isThreefoldRepetition() ? "Threefold repetition"
    : "Fifty moves";
  return { result: "1/2-1/2", reason };
};

window.academyResult = ({
  position, board, side, result, reason, announce, replay, review,
  alternate, opponent, players, delta, extra = "", rematch = false, reviewNotice = "No moves to review.",
}) => {
  const winner = result === "1-0" ? "w" : result === "0-1" ? "b" : null;
  if (!winner && result !== "1/2-1/2") return;
  // Repaint the crown on board flips without reopening the dialog.
  if (winner && reason === "Checkmate") {
    const square = position.findPiece({ type: "k", color: winner })[0];
    const tile = board.querySelector('[data-square="' + square + '"]');
    if (tile && !tile.querySelector(".mateCrown")) {
      const crown = document.createElement("span");
      crown.className = "mateCrown";
      crown.textContent = "👑";
      crown.setAttribute("aria-hidden", "true");
      tile.append(crown);
    }
  }
  if (!announce || board.closest(".hidden, [hidden]") ||
      (globalThis.academyViews ?? document).getElementById("mateResult")) return;
  const dialog = document.createElement("dialog");
  dialog.id = "mateResult";
  dialog.setAttribute("aria-labelledby", "mateHeading");
  dialog.setAttribute("aria-describedby", "mateReason");
  function add(tag, text) {
    const elem = document.createElement(tag);
    elem.textContent = text;
    dialog.append(elem);
    return elem;
  }
  const winningSide = winner === "w" ? "White wins" : "Black wins";
  const title = !winner ? "Draw" : !side ? winningSide
    : side === winner ? "You won!" : "You lost";
  const score = winner ? (winner === "w" ? "1–0" : "0–1") : "½–½";
  const cause = reason === "Time" ? "Time expired" :
    reason === "Fifty moves" ? "Fifty-move rule" :
    reason === "Agreement" ? "Draw by agreement" : reason;
  dialog.dataset.outcome=!winner?"draw":side&&winner!==side?"loss":"win";
  const seal=add("div","");
  seal.className="seal83";
  seal.setAttribute("aria-hidden","true");
  if(winner)seal.append(window.academyPiece((side||winner)==="w"?0:6));
  else seal.textContent="½";
  add("strong", score + (extra ? "  ·  " + extra : "")).className = "gameScore";
  add("h2", title).id = "mateHeading";
  add("p", cause + (winner && side ? " · " + winningSide : "")).id = "mateReason";
  const count=position.history().length;
  if(count)dialog.querySelector("#mateReason").append(" · "+Math.ceil(count/2)+(count<=2?" move":" moves"));
  const panel=add("div","");
  panel.className="finishPlayers";
  const accuracy={};
  for(const color of ["w","b"]){
    const row=document.createElement("div");
    panel.append(row);
    const label=color==="w"?"White":"Black";
    row.classList.toggle("won",winner===color);
    const name=document.createElement("strong");
    name.textContent=(players?.[color]||(side===color?"You":label));
    const sub=document.createElement("small");
    sub.textContent=[name.textContent===label?"":label,players&&side===color?"You":"",winner===color?"Winner":""].filter(Boolean).join(" · ");
    row.append(name,sub);
    if(Number.isFinite(delta)){
      const change=document.createElement("b");
      const n=color==="w"?delta:-delta;
      change.textContent=(n>0?"+":"")+n+" Elo";
      change.className=n>0?"gain":"";
      row.append(change);
    }
    if(review&&count){
      accuracy[color]=document.createElement("span");
      accuracy[color].textContent="Accuracy —";
      row.append(accuracy[color]);
    }
  }
  if(opponent){
    const stats=add("button",opponent+" · View stats");
    stats.type="button";stats.className="resultLink";stats.dataset.opponent88=opponent;
  }
  const tip = {
    Checkmate: "The king is in check and has no legal escape.",
    Stalemate: "The player to move has no legal move, but their king is safe.",
    "Insufficient material": "Neither side has enough pieces to deliver checkmate.",
    "Threefold repetition": "The same position occurred three times with the same player to move.",
    "Fifty moves": "Each side played 50 moves without a pawn move or capture.",
  }[reason];
  const special=board.querySelector(".spark83");
  if(special && reason==="Checkmate"){
    const highlight=add("p","");
    highlight.className="finish83";
    const symbol=document.createElement("b");
    symbol.textContent="!!";
    highlight.append(symbol,special.title);
  }else if (tip) add("p", tip).className = "resultTip";
  if (!review && reviewNotice) add("p", reviewNotice).className = "resultTip";
  const controller=new AbortController();
  const close=()=>{controller.abort();dialog.close();dialog.remove()};
  for(const event of ["liveStart","identityChanged","visit","pagehide"])
    window.addEventListener(event,close,{signal:controller.signal});
  function action(label, run, style) {
    const b = add("button", label);
    b.type = "button";
    b.className = style;
    b.onclick = () => {
      close();
      run?.();
    };
    return b;
  }
  const exit=action("×",null,"finishClose");
  exit.setAttribute("aria-label","Close");
  const again = action(rematch?"Rematch":"Play again", replay, "primary");
  if (rematch) {
    again.setAttribute("aria-describedby", "rematchNote");
    add("small", "Sends your opponent a rematch request").id = "rematchNote";
  }
  if (review) action("View analysis", review, "reviewAction").autofocus = true;
  if(rematch)dialog.append(dialog.querySelector("#rematchNote"));
  if (review && side && winner && winner!==side && !extra?.includes("Comeback Challenge")){
    action("Find comeback",()=>{window.findComeback85=true;review();},"resultLink");
  }
  if (alternate) action(rematch?"Play again":alternate[0],alternate[1], "resultLink");
  action("View board", null, "resultLink");
  dialog.onclose = close;
  const progress=review&&count?add("small","Preparing analysis…"):null;
  if(progress)progress.setAttribute("role","status");
  document.body.append(dialog);
  window.dispatchEvent(new CustomEvent("result84", {
    detail:{dialog,board,position,side,result,reason}
  }));
  dialog.showModal();
  dialog.scrollTop=0;
  if(side===winner&&winner&&window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches){
    for(let i=0;i<14;i++){
      const fleck=add("i","");
      fleck.className="finishGold";
      fleck.style.left=(4+i*7)+"%";
      fleck.style.animationDelay=(i%5)*85+"ms";
      fleck.onanimationend=()=>fleck.remove();
    }
  }
  // Let existing public victory cards attach before offering private-safe artwork.
  Promise.resolve().then(async()=>{
    if(!dialog.open||!dialog.isConnected)return;
    const actions=add("div","");
    actions.className="finishLinks";
    for(const link of dialog.querySelectorAll(":scope > .resultLink:not([data-opponent88])"))actions.append(link);
    if(progress)dialog.append(progress);
    if(!dialog.querySelector("[data-win123]")&&
       ![...dialog.querySelectorAll("button")].some(b=>b.textContent==="Share result")){
      const share=add("button","Share result");
      actions.append(share);
      share.type="button";
      share.className="resultLink";
      share.onclick=async()=>{
        try{
          const {showResult117}=await import("./result117.js?v=123");
          if(dialog.open)await showResult117(title,cause+" · "+score,"https://gmacademy.app/");
        }catch{share.textContent="Retry sharing"}
      };
    }
    if(!progress)return;
    try{
      const report=await window.academyFinishReview(position,controller.signal,
        message=>{progress.textContent=message});
      if(!dialog.open||!report)return;
      for(const player of report.players)accuracy[player.side].textContent="Accuracy "+player.accuracy;
      const priority=["Checkmate","Brilliant","Blunder","Miss","Great move","Mistake","Inaccuracy","Best move","Excellent"];
      const ranked=report.line.map((r,i)=>({r,i,label:r.san.endsWith("#")?"Checkmate":r.label}))
        .filter(x=>priority.includes(x.label))
        .sort((a,b)=>priority.indexOf(a.label)-priority.indexOf(b.label)||b.r.loss-a.r.loss);
      const picks=ranked.filter((x,i)=>ranked.findIndex(y=>y.label===x.label)===i).slice(0,3);
      progress.textContent=picks.length?"Key moments":"Analysis complete";
      const group=add("div","");
      group.className="finishMoments";
      for(const {r,i,label} of picks.sort((a,b)=>a.i-b.i)){
        const link=action(r.number+" "+r.san+" · "+label,()=>review(i),"reviewAction");
        group.append(link);
      }
      const missed=ranked.find(x=>x.r.side===side&&x.r.needsReview);
      if(missed)add("p","My Coach · Revisit "+missed.r.number+" "+missed.r.san+". Compare it with "+missed.r.best+" and look for your opponent’s strongest reply.").className="resultTip";
    }catch{
      if(dialog.open)progress.textContent="Accuracy unavailable. Open analysis to retry.";
    }
  });
};
