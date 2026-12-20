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
  alternate, extra = "", rematch = false, reviewNotice = "No moves to review.",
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
      document.getElementById("mateResult")) return;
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
  add("strong", score + (extra ? "  ·  " + extra : "")).className = "gameScore";
  add("h2", title).id = "mateHeading";
  add("p", cause + (winner && side ? " · " + winningSide : "")).id = "mateReason";
  const tip = {
    Checkmate: "The king is in check and has no legal escape.",
    Stalemate: "The player to move has no legal move, but their king is safe.",
    "Insufficient material": "Neither side has enough pieces to deliver checkmate.",
    "Threefold repetition": "The same position occurred three times with the same player to move.",
    "Fifty moves": "Each side played 50 moves without a pawn move or capture.",
  }[reason];
  if (tip) add("p", tip).className = "resultTip";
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
  if (alternate) action(...alternate, "resultLink");
  action("View board", null, "resultLink");
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
};
