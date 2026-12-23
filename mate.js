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
  alternate, opponent, extra = "", rematch = false, reviewNotice = "No moves to review.",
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
  function action(label, run, style) {
    const b = add("button", label);
    b.type = "button";
    b.className = style;
    b.onclick = () => {
      dialog.close();
      dialog.remove();
      run?.();
    };
    return b;
  }
  const again = action("Play again", replay, "primary");
  if (rematch) {
    again.setAttribute("aria-describedby", "rematchNote");
    add("small", "Sends your opponent a rematch request").id = "rematchNote";
  }
  if (review) action("Review game", review, "reviewAction").autofocus = true;
  if (review && side && winner && winner!==side && !extra?.includes("Comeback Challenge")){
    action("Find comeback",()=>{window.findComeback85=true;review();},"resultLink");
  }
  if (alternate) action(...alternate, "resultLink");
  action("View board", null, "resultLink");
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  window.dispatchEvent(new CustomEvent("result84", {
    detail:{dialog,board,position,side,result,reason}
  }));
  dialog.showModal();
};
