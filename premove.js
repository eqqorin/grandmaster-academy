// A premove is an intention for exactly the next ply. Only legal chess.js
// moves from the confirmed position may be returned for execution.
export function premoves(board, {signal} = {}) {
  const bar = document.createElement("div"),
    cancel = document.createElement("button"),
    note = document.createElement("span"),
    promotion = document.createElement("select");
  bar.className = "premoveBar";
  note.setAttribute("role", "status");
  cancel.type = "button";
  cancel.textContent = "Cancel";
  promotion.setAttribute("aria-label", "Premove promotion");
  for (const [code, name] of Object.entries({
    q: "Queen",
    r: "Rook",
    b: "Bishop",
    n: "Knight",
  }))
    promotion.add(new Option(name, code));
  const guard=document.createElement("select");
  guard.setAttribute("aria-label","Play only after");
  bar.append(note, promotion, guard, cancel);
  board.after(bar);
  let from = "",
    to = "",
    targetPly = -1,
    enabled = false;
  function paint() {
    for (const tile of board.querySelectorAll(".preSquare"))
      tile.classList.remove("preSquare");
    for (const square of [from, to])
      if (square) board.querySelector('[data-square="'+square+'"],[data-at="'+square+'"]')?.classList.add("preSquare");
    // Avoid WebKit's synchronous layout on hidden changes during a move.
    // display:none also removes the inactive controls from keyboard navigation.
    bar.style.display = !enabled && !from ? "none" : "";
    cancel.hidden = !from;
    note.textContent = to
      ? "Premove · " + from + " → " + to
      : from
        ? "Choose a destination"
        : "Premove · Drag or tap two squares";
  }
  function clear() {
    from = to = "";
    targetPly = -1;
    guard.hidden=true;
    guard.replaceChildren();
    promotion.hidden = true;
    promotion.value = "q";
    paint();
  }
  function waiting(value) {
    enabled = value;
    if (!value) clear();
    else paint();
  }
  function tap(g, side, s, ply, drag = false) {
    if (!enabled) return;
    if (s === from || s === to) return clear();
    if (g.get(s)?.color === side && !(drag && from)) {
      clear();
      from = s;
      targetPly = ply;
      paint();
      return;
    }
    if (!from) return;
    if (to) return clear();
    const piece = g.get(from);
    if (piece?.color !== side) return clear();
    const type = piece.type;
    const dx = Math.abs(s.charCodeAt(0) - from.charCodeAt(0)),
      dy = Math.abs(s[1] - from[1]);
    const advance = (s[1] - from[1]) * (side === "w" ? 1 : -1);
    const possible = {
      p:
        (advance === 1 && dx <= 1) ||
        (advance === 2 && !dx && from[1] === (side === "w" ? "2" : "7")),
      n: dx * dy === 2,
      b: dx === dy,
      r: !dx || !dy,
      q: !dx || !dy || dx === dy,
      k:
        Math.max(dx, dy) === 1 ||
        (from === (side === "w" ? "e1" : "e8") && !dy && dx === 2),
    };
    if (!possible[type]) return clear();
    to = s;
    if(window.academyConditions){
      guard.hidden=false;
      guard.add(new Option("Choose reply to arm…",""));
      guard.add(new Option("Any legal reply","*"));
      for(const m of g.moves({verbose:true}))guard.add(new Option("Only after "+m.san,m.lan));
    }
    promotion.hidden = !(type === "p" && /[18]$/.test(s));
    paint();
  }
  function take(g, side, ply, confirmed) {
    const uci = from + to + (promotion.hidden ? "" : promotion.value);
    const ready =
      to && targetPly === ply && g.turn() === side && !g.isGameOver() &&
      (guard.hidden || guard.value==="*" || (!!guard.value && guard.value===confirmed?.lan));
    const square = from;
    waiting(false);
    return ready
      ? g.moves({ square, verbose: true }).find((m) => m.lan === uci)
      : null;
  }
  cancel.onclick = clear;
  board.addEventListener("cancelPremove", clear, {signal});
  board.addEventListener("contextmenu", (e) => {
    if (from) {
      e.preventDefault();
      clear();
    }
  },{signal});
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && from) clear();
  },{signal});
  for (const event of ["offline", "identityChanged", "visit"])
    window.addEventListener(event, clear, {signal});
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clear();
  },{signal});
  clear();
  // An unfinished two-click selection may span the opponent's move.
  const source = () => to ? "" : from;
  return { waiting, tap, take, clear, source, ready: () => !!to };
}
