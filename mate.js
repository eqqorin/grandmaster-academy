// The board owns the crown. Keep it visible after the result is dismissed.
window.academyMate = (
  position,
  board,
  side,
  rematch,
  newGame,
  review,
  announce,
) => {
  const winner = position.turn() === "w" ? "b" : "w";
  const square = position.findPiece({ type: "k", color: winner })[0];
  const tile = board.querySelector('[data-square="' + square + '"]');
  if (tile && !tile.querySelector(".mateCrown")) {
    const crown = document.createElement("span");
    crown.className = "mateCrown";
    crown.textContent = "👑";
    crown.setAttribute("aria-hidden", "true");
    tile.append(crown);
  }
  if (
    !announce ||
    board.closest(".hidden") ||
    document.getElementById("mateResult")
  )
    return;
  const dialog = document.createElement("dialog");
  dialog.id = "mateResult";
  dialog.setAttribute("aria-labelledby", "mateHeading");
  const heading = document.createElement("h2");
  heading.id = "mateHeading";
  heading.textContent = "Checkmate";
  const outcome = document.createElement("p");
  outcome.textContent =
    (side ? (side === winner ? "You won! · " : "You lost · ") : "") +
    (winner === "w" ? "White" : "Black") +
    " wins";
  dialog.append(heading, outcome);
  for (const [label, action] of [
    ["Rematch", rematch],
    ["New game", newGame],
    ["Game review", review],
    ["View board", null],
  ]) {
    const button = document.createElement("button");
    button.textContent = label;
    if (action === rematch) button.className = "primary";
    button.onclick = () => {
      dialog.close();
      dialog.remove();
      action?.();
    };
    dialog.append(button);
  }
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
};
