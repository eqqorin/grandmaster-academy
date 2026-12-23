import { Chess } from "./assets/chess.mjs";
import { puzzles } from "./library-data.js?v=76";
import { analyzePuzzle97 } from "./puzzle-analysis97.js?v=97";

const names = { k:"king", q:"queen", r:"rook", b:"bishop", n:"knight", p:"pawn" };
const side = color => color === "w" ? "White" : "Black";

// Keep the exercise short enough for matchmaking. No promotion picker
// or extra dialog should be needed to finish a line.
export function queueDeck99(rows) {
  return rows.filter(([, , moves, rating]) => rating <= 1250 &&
    (moves.length === 1 || moves.length === 3) && moves.every(m => m.length === 4));
}

function element(parent, type, id, text) {
  const node = document.createElement(type);
  if (type === "button") node.type = "button";
  if (id) node.id = id;
  if (text) node.textContent = text;
  parent.append(node);
  return node;
}

// Mount beside the live controls, which the online client rebuilds on polls.
// Only this instance owns the practice position, selected squares and timers.
export function mountQueue99(actions, current, search) {
  const root = document.createElement("section");
  root.id = "queue99";
  root.setAttribute("aria-label","Queue practice");
  const toggle = element(root,"button","queueStart99","Practice while waiting");
  toggle.setAttribute("aria-controls","queuePanel99");
  toggle.setAttribute("aria-expanded","false");
  element(root,"small",null,"No rating changes. Your match starts automatically.");
  let ticker;
  let auto;
  if(search){
    const clock=element(root,"small","elapsed197");
    const started=performance.now();
    const update=()=>{
      if(!current()||window.inMatch)return;
      const wait=window.wait197?.(search);
      const elapsed=Math.floor((performance.now()-started)/1000);
      clock.textContent="Waiting here "+Math.floor(elapsed/60)+":"+String(elapsed%60).padStart(2,"0")+
        (wait?" · Typical total "+(wait.median<1?"<1":Math.round(wait.median))+"s · "+wait.samples+" matches":" · Too few recent matches to estimate");
    };
    update();
    ticker=setInterval(update,1000);
    const label=element(root,"label","auto197");
    auto=element(label,"input");
    auto.type="checkbox";
    label.append(" Open puzzles automatically while searching");
    const key="gm84:"+window.academyLocalProfile+":queuePractice";
    try{auto.checked=localStorage.getItem(key)==="1"}catch{}
    auto.onchange=()=>{
      try{localStorage.setItem(key,auto.checked?"1":"0")}catch{}
      if(auto.checked&&panel.hidden)toggle.click();
    };
  }
  const panel = element(root,"div","queuePanel99");
  panel.hidden = true;
  const status = element(panel,"p","queueStatus99");
  status.setAttribute("role","status");
  const board = element(panel,"div","queueBoard99");
  board.setAttribute("role","group");
  board.setAttribute("aria-label","Practice board. Use arrow keys to navigate and Enter to select.");
  const tools = element(panel,"div","queueTools99");
  const skip = element(tools,"button","queueSkip99","Skip puzzle");
  const analyze = element(tools,"button","queueAnalyze99","Analyze previous");
  board.hidden = tools.hidden = analyze.hidden = true;
  actions.after(root);

  let disposed = false, timer, loading, pool, game, puzzle, previous, selected, targets, last, dialog;
  let deck = [], played = [];
  const active = () => !disposed && current() && !window.inMatch;
  const tiles = Array.from({length:64},(_, i) => {
    const tile = element(board,"button");
    tile.tabIndex = i === 0 ? 0 : -1;
    tile.onclick = () => { if (active() && !panel.hidden && !timer) select(tile.dataset.square); };
    tile.onfocus = () => {
      for (const other of tiles) other.tabIndex = other === tile ? 0 : -1;
    };
    tile.onkeydown = event => {
      const step = {ArrowUp:-8,ArrowDown:8,ArrowLeft:-1,ArrowRight:1}[event.key];
      if (!step || event.altKey || event.metaKey || event.ctrlKey) return;
      event.preventDefault();
      event.stopPropagation();
      if (Math.abs(step) === 8 || (i >> 3) === ((i + step) >> 3)) tiles[i + step]?.focus();
    };
    return tile;
  });

  function render(message) {
    status.textContent = message;
    window.academyDrag?.(board,game,()=>selected,()=>active()&&!panel.hidden&&!timer);
    const black = puzzle[1].split(" ")[1] === "b";
    tiles.forEach((tile,i) => {
      const index = black ? 63 - i : i;
      const sq = "abcdefgh"[index % 8] + (8 - (index >> 3));
      const piece = game.get(sq);
      tile.dataset.square = sq;
      if (i % 8 === 0) tile.dataset.rank = sq[1];
      if (i >= 56) tile.dataset.file = sq[0];
      tile.className = (i % 8 + (i >> 3)) % 2 ? "q-dark" : "q-light";
      if (last && (sq === last.from || sq === last.to)) tile.classList.add("q-last");
      if (targets?.some(m => m.to === sq)) tile.classList.add("q-target");
      tile.setAttribute("aria-pressed",String(sq === selected));
      tile.setAttribute("aria-label",sq + (piece ? " "+side(piece.color)+" "+names[piece.type] : " empty"));
      const signature = piece ? piece.color + piece.type : "";
      if (tile.dataset.piece !== signature) {
        tile.dataset.piece = signature;
        tile.replaceChildren();
        if (piece) tile.append(window.academyPiece("kqrbnp".indexOf(piece.type)+(piece.color === "b" ? 6 : 0)));
      }
    });
  }
  function next() {
    if (!active() || !pool?.length) return;
    clearTimeout(timer);
    timer = selected = targets = last = null;
    if (!deck.length) deck = pool.slice();
    const choices = puzzle ? deck : deck.filter(row => row[2].length === 1);
    puzzle = choices[Math.floor(Math.random() * choices.length)] || deck[0];
    deck.splice(deck.indexOf(puzzle),1);
    game = new Chess(puzzle[1]);
    played = [];
    board.dataset.puzzle = puzzle[0];
    board.hidden = tools.hidden = false;
    render(side(game.turn()) + " to move · " + (puzzle[2].length === 1 ? "Mate in one" : "Find the best move"));
  }
  function select(sq) {
    const move = targets?.find(m => m.to === sq);
    if (!move) {
      selected = selected !== sq && game.get(sq)?.color === game.turn() ? sq : null;
      targets = selected ? game.moves({square:selected,verbose:true}) : [];
      render(side(game.turn()) + " to move" + (selected ? " · "+selected+" selected" : ""));
      return;
    }
    selected = targets = null;
    if (move.lan !== puzzle[2][played.length] && !move.san.endsWith("#")) {
      render(move.san+" · Try another move.");
      return;
    }
    last = game.move(move.lan);
    played.push(last.lan);
    if (game.isCheckmate() || played.length === puzzle[2].length) {
      window.dispatchEvent(new Event("puzzleSolved125"));
      previous = {fen:puzzle[1], moves:played.slice(), title:"Queue practice"};
      analyze.hidden = false;
      render("Solved · "+last.san);
      timer = setTimeout(next,950);
    } else {
      render("Correct · "+last.san);
      timer = setTimeout(() => {
        timer = null;
        if (!active()) return;
        last = game.move(puzzle[2][played.length]);
        played.push(last.lan);
        render(last.san+" · "+side(game.turn())+" to move");
      },350);
    }
  }

  toggle.onclick = async () => {
    if (!active()) return;
    panel.hidden = !panel.hidden;
    toggle.setAttribute("aria-expanded",String(!panel.hidden));
    toggle.textContent = panel.hidden ? "Practice while waiting" : "Hide practice";
    if (panel.hidden || loading || game) return;
    loading = true;
    status.textContent = "Loading puzzles…";
    try {
      const rows = await puzzles();
      if (!active()) return;
      pool = queueDeck99(rows);
      if (!pool.length) throw Error();
      next();
    } catch {
      if (active()) status.textContent = "Puzzles unavailable. Your search is still active.";
    } finally { loading = false; }
  };
  if(auto?.checked)toggle.click();
  skip.onclick = next;
  analyze.onclick = () => {
    if (!active() || !previous || !analyzePuzzle97(previous)) return;
    dialog = document.getElementById("pa97");
    const bar = element(dialog,"div","queueReview99");
    element(bar,"span",null,"Still searching for a match");
    element(bar,"button",null,"Cancel search").onclick = () => {
      if (active()) actions.querySelector("[data-cancel99]")?.click();
    };
    dialog.prepend(bar);
  };
  return () => {
    if(ticker)clearInterval(ticker);
    disposed = true;
    clearTimeout(timer);
    if (dialog?.open) dialog.querySelector("#pa97close")?.click();
    root.remove();
  };
}
