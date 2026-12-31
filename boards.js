import './gm-stockfish.js';
import { openings } from "./library-data.js?v=76";
import { Chess } from "./assets/chess.mjs";
import { installPgn123, parsePgn123, readPgn123, splitPgn123 } from "./pgn123.js?v=123";
import { saveImport } from "./match-history97.js?v=97";
import { request } from "./online.js?v=125";
import { nextDrills, record, complete, initTraining } from "./training.js?v=123";
const el = (id) => (globalThis.academyViews ?? document).getElementById(id);
const info = el("insight66"),
  bridge = el("bridge66"),
  work = el("workbench66");
const glyphs = "♔♕♖♗♘♙♚♛♜♝♞♟",
  types = "KQRBNPkqrbnp",
  start = new Chess().fen();
const message = (t) => (el("message66").textContent = t);
function add(root, tag, text, cb) {
  const n = document.createElement(tag);
  n.textContent = text;
  root.append(n);
  if (cb) {
    n.type = "button";
    n.onclick = cb;
  }
  return n;
}
const button = (root, text, cb) => add(root, "button", text, cb);
const square = (i) => "abcdefgh"[i % 8] + (8 - (i >> 3));
const expand = (fen) =>
  fen
    .split(" ")[0]
    .replaceAll("/", "")
    .replace(/[1-8]/g, (n) => ".".repeat(+n))
    .split("");
const pack = (a) =>
  a
    .join("")
    .match(/.{8}/g)
    .map((line) => line.replace(/\.+/g, (m) => m.length))
    .join("/");
let active = "",
  game = new Chess(),
  base = start,
  flipped = false,
  selection = "",
  revision = 0,
  engine,
  engineTimer,
  table,
  editor = expand(start),
  ink = "K",
  queue = [],
  quiz = 0,
  assisted = false, recallMessage = "",
  solved = false,
  opened = 0;
let tree = { next: [] },
  cursor = tree;
const sessions = new Map();
const snapshot = () => ({ base, flipped, game, tree, cursor });
function restore(s) {
  ({ base, flipped, game, tree, cursor } = s);
}
function init(fen = start) {
  base = fen;
  game = new Chess(base);
  flipped = game.turn() === "b";
  tree = { next: [] };
  cursor = tree;
}
function setPath(node) {
  const moves = [];
  for (let x = node; x.parent; x = x.parent) moves.unshift(x.move);
  game = new Chess(base);
  moves.forEach((m) => game.move(m));
  cursor = node;
  render();
}
function checked(fen) {
  const fields = fen.trim().split(/\s+/);
  if (
    fields.length !== 6 ||
    fields[0].split("/").length !== 8 ||
    !/^(-|K?Q?k?q?)$/.test(fields[2])
  )
    throw Error("Use a six-field FEN position.");
  const g = new Chess(fields.join(" ")),
    list = expand(fields[0]);
  for (const side of ["w", "b"]) {
    const kings = side === "w" ? "K" : "k",
      mine = list.filter(
        (m) => m !== "." && (m === m.toUpperCase()) === (side === "w"),
      );
    if (
      mine.length > 16 ||
      mine.filter((m) => m.toLowerCase() === "p").length > 8
    )
      throw Error("Too many pieces for one side.");
    if (
      side !== g.turn() &&
      g.isAttacked(square(list.indexOf(kings)), g.turn())
    )
      throw Error("The side that just moved cannot be in check.");
  }
  for (const [ch, a, b] of [
    ["K", 60, 63],
    ["Q", 60, 56],
    ["k", 4, 7],
    ["q", 4, 0],
  ])
    if (
      fields[2].includes(ch) &&
      (list[a] !== (a === 60 ? "K" : "k") || list[b] !== (a === 60 ? "R" : "r"))
    )
      throw Error("Remove castling rights for missing kings or rooks.");
  if (fields[3] !== "-") {
    const ep = fields[3],
      dir = g.turn() === "w" ? -1 : 1;
    if (
      g.get(ep) ||
      g.get(ep[0] + (+ep[1] + dir))?.type !== "p" ||
      g.get(ep[0] + (+ep[1] + dir)).color === g.turn() ||
      g.get(ep[0] + (+ep[1] - dir))
    )
      throw Error("Check the en passant square.");
  }
  return g.fen();
}
function edited() {
  return (
    pack(editor) +
    " " +
    el("color66").value +
    " " +
    ([...el("castle66").querySelectorAll("input:checked")]
      .map((n) => n.value)
      .join("") || "-") +
    " - 0 1"
  );
}
function fillEditor(fen) {
  editor = expand(fen);
  el("color66").value = fen.split(" ")[1];
  for (const n of el("castle66").querySelectorAll("input"))
    n.checked = fen.split(" ")[2].includes(n.value);
}
function setTool(tool, fen) {
  try {
    if (fen) fen = checked(fen);
    if (window.inMatch) return;
    if (fen) sessions.delete(tool);
    page(tool);
    if (fen) {
      if (tool === "editor") fillEditor(fen);
      else init(fen);
      render();
    }
    el(tool).scrollIntoView({ block: "start" });
  } catch (e) {
    message(e.message);
  }
}
function stopBoardEngine() {
  clearTimeout(engineTimer);
  engine?.terminate();
  engine = null;
}
function visit(id) {
  if(id==="scanner"||id==="chessClock")loadTool(id);
  if (["analysisBoard", "explorer", "endings"].includes(active))
    sessions.set(active, snapshot());
  active = id;
  revision++;
  stopBoardEngine();
  if (
    !["analysisBoard", "explorer", "editor", "retryGames", "endings"].includes(
      id,
    )
  )
    return;
  el(id).append(work);
  if (id === "retryGames") {
    queue = nextDrills();
    quiz = 0;
    return loadQuiz();
  }
  if (sessions.has(id)) restore(sessions.get(id));
  else init(id === "endings" ? "7k/8/5K2/8/8/8/8/R7 w - - 0 1" : start);
  render();
}
function loadQuiz() {
  assisted = false;
  recallMessage = "";
  solved = false;
  if (!queue.length) {
    work.hidden = true;
    let msg = el("emptyDrills66");
    if (!msg) {
      msg = add(el("retryGames"), "div", "");
      msg.id = "emptyDrills66";
      msg.className = "panel";
      add(
        msg,
        "p",
        "Review a completed game and choose your side. Positions where a better move was available will appear here.",
      );
      button(msg, "Review a game", () => page("gameReview")).className =
        "primary";
    }
    msg.hidden = false;
    return;
  }
  if (el("emptyDrills66")) el("emptyDrills66").hidden = true;
  init(queue[quiz].fen);
  render();
}
import {marks} from "./studio140.js?v=185";
const surface=el("board66");
const tools185=el("tools185");
let gesture, suppress=false;
function cancelGesture(){
  if(gesture?.ghost)gesture.ghost.remove();
  gesture=null;
}
surface.oncontextmenu=e=>{if(active==="analysisBoard")e.preventDefault()};
surface.addEventListener("click",e=>{
  if(suppress&&e.detail){e.preventDefault();e.stopImmediatePropagation()}
},true);
surface.onpointerdown=e=>{
  if(active!=="analysisBoard"||!e.isPrimary||![0,2].includes(e.button))return;
  suppress=false;
  const tile=e.target.closest("[data-square]");
  if(!tile)return;
  const from=tile.dataset.square;
  const drawMode=e.button===2||el("ink185").value!=="move";
  if(!drawMode&&game.get(from)?.color!==game.turn())return;
  gesture={from,tile,x:e.clientX,y:e.clientY,id:e.pointerId,drawMode,node:cursor};
  if(drawMode)e.preventDefault();
};
surface.onpointercancel=cancelGesture;
window.addEventListener("blur",cancelGesture);
surface.onpointermove=e=>{
  const g=gesture;
  if(!g||g.id!==e.pointerId)return;
  if(Math.hypot(e.clientX-g.x,e.clientY-g.y)<5&&!g.drag)return;
  if(!g.drag){
    surface.setPointerCapture(e.pointerId);
    g.drag=true;
    if(!g.drawMode){
      const size=g.tile.getBoundingClientRect().width;
      const ghost=g.ghost=document.createElement("div");
      ghost.setAttribute("aria-hidden","true");
      ghost.append(window.academyPiece(types.indexOf(expand(game.fen())[squareIndex(g.from)])));
      ghost.style.cssText='position:fixed;pointer-events:none;z-index:9999;transform:translate(-50%,-50%);width:'+size+'px;height:'+size+'px';
      ghost.firstChild.style.width="100%";
      document.body.append(ghost);
    }
  }
  if(g.ghost){g.ghost.style.left=e.clientX+"px";g.ghost.style.top=e.clientY+"px"}
};
function squareIndex(s){return (8-Number(s[1]))*8+"abcdefgh".indexOf(s[0])}
window.addEventListener("pointerup",e=>{
  const g=gesture;
  if(!g||e.pointerId!==g.id)return;
  cancelGesture();
  if(!g.drawMode&&!g.drag)return;
  suppress=true;
  const dest=document.elementFromPoint(e.clientX,e.clientY)?.closest("[data-square]");
  if(!dest||!surface.contains(dest)||cursor!==g.node||active!=="analysisBoard")return;
  const to=dest.dataset.square;
  if(g.drawMode){
    const color=e.shiftKey?"R":e.altKey?"B":e.button===2?"Y":el("ink185").value;
    const id=color+g.from+(to===g.from?"":to);
    const list=cursor.marks??=[];
    if(list.includes(id))cursor.marks=list.filter(mark=>mark!==id);
    else if(list.length<128)list.push(id);
    selection="";draw();
  }else if(g.from!==to){
    const legal=game.moves({square:g.from,verbose:true});
    if(!legal.some(m=>m.to===to))return window.academySound?.play("illegal");
    selection=g.from;tap(squareIndex(to),legal);
  }
},true);
el("clear185").onclick=()=>{delete cursor.marks;draw()};
el("ink185").onchange=()=>{selection="";draw()};

function draw() {
  const root = el("board66"),
    edit = active === "editor",
    pieces = edit ? editor : expand(game.fen());
  root.replaceChildren();
  el("promo66").replaceChildren();
  const targets = selection
    ? game.moves({ square: selection, verbose: true })
    : [];
  const last = cursor.move;
  for (let k = 0; k < 64; k++) {
    const i = flipped ? 63 - k : k,
      s = square(i),
      ch = pieces[i],
      n = types.indexOf(ch);
    const b = button(root, n >= 0 ? glyphs[n] : "", () => tap(i, targets));
    b.className =
      "sq " +
      (((i % 8) + (i >> 3)) % 2 ? "dark" : "light") +
      (n >= 0 && n < 6 ? " white" : " black");
    b.dataset.square = s;
    b.setAttribute(
      "aria-label",
      s +
        (n < 0
          ? " empty"
          : (n < 6 ? " white " : " black ") +
            ["king", "queen", "rook", "bishop", "knight", "pawn"][n % 6]),
    );
    b.classList.toggle("check233", !edit && n>=0 && n%6===0 && game.turn()===(n===0?"w":"b") && game.isCheck());
    b.classList.toggle("selected", s === selection);
    b.classList.toggle(
      "legal",
      targets.some((m) => m.to === s),
    );
    b.classList.toggle(
      "last",
      !edit && !!last && (last.startsWith(s) || last.slice(2, 4) === s),
    );
    if (k % 8 === 0 || k >= 56) add(b, "span", s).className = "coord";
  }
  tools185.hidden=active!=="analysisBoard";
  if(!tools185.hidden)marks(root,cursor,flipped);
}
function tap(i, targets) {
  if (active === "editor") {
    editor[i] = editor[i] === ink ? "." : ink;
    for (const [ch, a, b] of [
      ["K", 60, 63],
      ["Q", 60, 56],
      ["k", 4, 7],
      ["q", 4, 0],
    ])
      if (i === a || i === b)
        el("castle66").querySelector('[value="' + ch + '"]').checked = false;
    render();
    return;
  }
  if (solved && active === "retryGames") return;
  const s = square(i);
  if (game.get(s)?.color === game.turn()) {
    selection = s === selection ? "" : s;
    draw();
    return;
  }
  const choices = targets.filter((m) => m.to === s);
  if (choices.length === 1) play(choices[0]);
  else if (choices.length > 1) {
    el("promo66").replaceChildren();
    for (const m of choices) button(el("promo66"), m.san, () => play(m));
  } else message("Choose a piece and a highlighted destination.");
}
function play(m) {
  if (active === "retryGames") {
    const card = queue[quiz];
    if (
      card.bestU !== m.lan &&
      !(m.san.endsWith("#") && card.best.endsWith("#"))
    ) {
      selection = "";
      draw();
      assisted = true;
      const test=new Chess(game.fen());
      test.move(m.lan);
      const mate = test.moves().find(move=>move.endsWith("#"));
      message(m.san+(mate ? " allows "+mate+". Can you stop the mate?" : " is legal. Try the engine’s preferred move."));
      return;
    }
    solved = true;
    recallMessage=complete(card,assisted);
  }
  if (game.history().length >= 400) {
    message("Start a new analysis after 400 half-moves.");
    return;
  }
  game.move(m.lan);
  window.academySound?.move(m);
  let child = cursor.next.find((n) => n.move === m.lan);
  if (!child) {
    child = { parent: cursor, move: m.lan, san: m.san, next: [] };
    cursor.next.push(child);
  }
  cursor = child;
  render();
  if (active === "retryGames") message("Correct · " + m.san);
}
// Rebuild each branch from its source position. Never compare a reviewed
// reply against the wrong first move, or infer moves beyond the recorded line.
function compareLines(c, answer) {
  const position = new Chess(c.fen);
  const played = position.move(c.san);
  const threat = position.moves().find(move=>move.endsWith("#"));
  const actual = Array.isArray(c.playedLine) ? c.playedLine : [c.san,c.reply].filter(Boolean);
  const best = Array.isArray(c.line) && c.line.length ? c.line : (c.pv || c.best).split(" ");
  const alt = answer!==c.best;
  const better = new Chess(c.fen);
  const m = better.move(answer);
  const pieces={p:"pawn",n:"knight",b:"bishop",r:"rook",q:"queen",k:"king"};
  let insight;
  if (better.isCheckmate()) insight=answer+" ends the game. The king has no legal escape.";
  else if (threat && !better.moves().some(s=>s.endsWith("#")))
    insight=played.san+" allows "+threat+". "+answer+" prevents mate on the next move.";
  else if (m.promotion) insight=answer+" promotes the pawn to a "+pieces[m.promotion]+".";
  else if (c.theme==="Knight fork") {
    const targets=better.board().flat().filter(p=>p && p.color!==m.color &&
      ["k","q","r"].includes(p.type) && better.attackers(p.square,m.color).includes(m.to));
    insight="From "+m.to+" the knight attacks "+targets.map(p=>"the "+pieces[p.type]+" on "+p.square).join(" and ")+".";
  } else if (m.captured) insight=answer+" takes the "+pieces[m.captured]+(better.isCheck()?" with check.":".");
  else if (better.isCheck()) insight=answer+" gives check. Your opponent has to answer it before carrying out their plan.";
  else if (position.isAttacked(played.to,position.turn()) && !position.isAttacked(played.to,played.color))
    insight=played.san+" left the "+pieces[played.piece]+" on "+played.to+" attacked without a direct defender.";
  else insight="After "+answer+", compare your opponent’s options with the ones after "+played.san+".";
  add(info,"p",insight);
  const comparison=add(info,"div","");
  comparison.id="compare79";
  function inspect(fen,move,btn) {
    game=new Chess(fen);
    cursor={move:move?.lan,next:[]};
    draw();
    el("turn66").textContent=game.isCheckmate()?"Checkmate":game.isDraw()?"Draw":
      (game.turn()==="w"?"White":"Black")+" to move"+(game.inCheck()?" · Check":"");
    for(const b of comparison.querySelectorAll("button")) b.setAttribute("aria-pressed",String(b===btn));
    message(move?move.san+" · "+btn.parentElement.dataset.line:"Before move "+c.fen.split(" ")[5]);
  }
  const reset=button(comparison,"Before",()=>inspect(c.fen,null,reset));
  for (const [title,moves] of [["Your game",actual],[alt?"Your solution":"Stockfish",alt?[answer]:best]]) {
    const row=add(comparison,"div","");
    row.dataset.line=title;
    add(row,"small",title);
    const line=new Chess(c.fen);
    for (const san of moves.slice(0,6)) {
      let move;
      try {move=line.move(san);} catch {break;}
      if (!move) break;
      const fen=line.fen();
      const btn=button(row,move.san,()=>inspect(fen,move,btn));
      btn.setAttribute("aria-label",title+" · "+move.san);
      btn.setAttribute("aria-pressed",String(title!=="Your game" && line.history().length===1));
    }
  }
  add(info,"p",recallMessage).className="return79";
}
function render() {
  const rev = ++revision;
  work.hidden = false;
  stopBoardEngine();
  const edit = active === "editor",
    train = active === "retryGames",
    fen = edit ? edited() : game.fen();
  info.replaceChildren();
  bridge.replaceChildren();
  message("");
  selection = "";
  el("edit66").hidden = !edit;
  el("fenGroup66").hidden = train || active === "explorer";
  el("fen66").value = fen;
  const label = fen.split(" ")[1] === "w" ? "White" : "Black";
  el("turn66").textContent = edit
    ? "Place pieces · " + label + " to move"
    : game.isCheckmate()
      ? "Checkmate"
      : game.isStalemate()
        ? "Stalemate"
        : game.isDraw()
          ? "Draw"
          : label + " to move" + (game.isCheck() ? " · Check" : "");
  el("prev66").disabled = !cursor.parent;
  el("next66").disabled = !cursor.next.length;
  for (const id of ["prev66", "next66", "reset66"])
    el(id).hidden = edit || train;
  const line = el("moves66");
  line.replaceChildren();
  if (!edit && !train) {
    const path = [];
    for (let cur = cursor; cur.parent; cur = cur.parent) path.unshift(cur);
    for (const node of path) button(line, node.san, () => setPath(node));
    if (cursor.next.length) {
      add(line, "small", "Continue");
      for (const node of cursor.next)
        button(line, node.san, () => setPath(node)).className = "branch66";
    }
    line.scrollTop = line.scrollHeight;
  }
  draw();
  if (train) {
    const c = queue[quiz];
    add(
      info,
      "small",
      "From your games · " + (quiz + 1) + " of " + queue.length,
    );
    add(info, "h3", c.theme);
    if (solved) {
      compareLines(c, game.history()[0]);
      button(info, "Play it out against Stockfish", () => {
        if (!window.inMatch) window.practiceFen(c.fen);
      }).className="primary";
    } else {
      const prompts = {
        "Prevent checkmate":"What would your opponent play if you passed? Close the route to your king.",
        "Missed checkmate":"Look at each check. Can the king escape, block, or capture?",
        "Knight fork":"Which two targets can your knight attack at once?",
        "Promotion":"Look at every promotion, including an underpromotion.",
        "Find the capture":"List your captures. What could your opponent take back?",
        "Endgame technique":"Check the shortest path for each king. Then count pawn moves.",
        "Find a forcing check":"Look for a check that improves your next move."
      };
      add(info,"p", c.solved ? "Can you find the move again without help?" : "Return to move "+c.fen.split(" ")[5]+". What would you play now?");
      const hints=add(info,"div","");
      hints.className="controls";
      button(hints,"Hint",()=>{
        assisted=true;
        message(prompts[c.theme]||"Check for threats before improving your least active piece.");
      });
      button(hints,"Show move",()=>{
        assisted=true;
        message("Stockfish suggests "+c.best+". Play it to compare both lines.");
      });
    }
    if (queue.length > 1)
      button(
        info,
        quiz === queue.length - 1 ? "Back to first" : "Next position",
        () => {
          quiz = (quiz + 1) % queue.length;
          loadQuiz();
        },
      );
    button(info, "Analyze position", () => setTool("analysisBoard", solved?game.fen():c.fen));
    return;
  }
  if (active === "explorer") explore(rev);
  if (active === "analysisBoard") analyze(rev);
  if (active === "endings") probe(rev);
  for (const [id, title] of [
    ["analysisBoard", "Analyze"],
    ["editor", "Edit board"],
    ["endings", "Tablebase"],
  ]) {
    if(active==="explorer" && id==="analysisBoard")
      button(bridge,title,analyzeOpening350);
    else if (active !== id)
      button(bridge, title, () => setTool(id, fen)).className =
        edit && id === "analysisBoard" ? "primary" : "";
  }
  if (!edit && !game.isGameOver())
    button(bridge, "Play vs Stockfish", () => {
      if (
        !el("ahistory").textContent.trim() ||
        confirm("Replace your current practice position?")
      )
        window.practiceFen(fen);
    });
  if (active === "analysisBoard") {
    if(sessions.has("explorer"))
      button(bridge,"Back to explorer",()=>{if(!window.inMatch)page("explorer")});
    button(bridge, "New board", () => {
      init();
      render();
    });
    if (game.history().length)
      button(bridge, "Review this line", () => {
        el("reviewPGN").value = game.pgn();
        page("gameReview");
      });
  }
}
function analyze(rev) {
  const heading=add(info,"div","");
  heading.className="engineHeading123";
  add(heading,"h3","Stockfish 19 Lite");
  const label=add(heading,"label","Lines ");
  const pref=el("pv84"),lines=pref.cloneNode(true);
  lines.id="analysisLines123";
  lines.setAttribute("aria-label","Stockfish lines");
  lines.value=pref.value||"1";
  label.append(lines);
  lines.onchange=()=>{
    pref.value=lines.value;
    pref.dispatchEvent(new Event("change"));
    render();
    el("analysisLines123")?.focus({preventScroll:true});
  };
  const out=add(info,"p","");
  if(game.isGameOver()){out.textContent="Game over";return;}
  if(window.inMatch){out.textContent="Analysis pauses during live play.";return;}
  const fen=game.fen(), legal=game.moves({verbose:true});
  const count=Math.min(Number(lines.value)||1,legal.length);
  const panel=add(info,"div","");
  panel.className="engineOptions123";
  const status=add(info,"small","Depth 11 · Scores favor White when positive.");
  out.textContent="Loading Stockfish 19 Lite…";
  let w, identified=false, configured=false, searching=false;
  const candidates=[];
  function failure(timedOut=false){
    if(w && engine!==w)return;
    stopBoardEngine();
    if(rev!==revision||window.inMatch)return;
    out.textContent=timedOut?"Stockfish timed out. ":"Stockfish 19 Lite unavailable. ";
    button(out,"Retry analysis",()=>{
      if(rev===revision&&active==="analysisBoard"&&!window.inMatch)render();
    });
  }
  function show(){
    if(rev!==revision||window.inMatch)return;
    const seen=new Set();
    const fragment=document.createDocumentFragment();
    for(const line of candidates){
      if(!line||seen.has(line.moves[0]))continue;
      const move=legal.find(m=>m.lan===line.moves[0]);
      if(!move)continue;
      const position=new Chess(fen),san=[];
      for(const u of line.moves){
        try{san.push(position.move(u).san);}catch{break;}
      }
      if(!san.length)continue;
      seen.add(move.lan);
      const row=button(fragment,"",()=>{
        if(rev===revision&&active==="analysisBoard"&&!window.inMatch)play(move);
      });
      row.className="engineLine123";
      row.dataset.move=move.lan;
      row.setAttribute("aria-label","Play "+move.san+" · "+line.score+" · "+san.join(" "));
      add(row,"strong",line.score);
      row.append(" ");
      add(row,"span",san.join(" "));
    }
    if(!seen.size)return failure();
    panel.replaceChildren(fragment);
    out.hidden=true;
    status.textContent="Depth 11 · "+seen.size+(seen.size===1?" line":" lines")+
      (count<Number(lines.value)?" available":"")+
      " · Positive scores favor White. Select a line to play its first move.";
  }
  try {
    w=engine=gmStockfish.open(new URL("./assets/sf19/stockfish-19-lite-single.js",import.meta.url));
  } catch { return failure(); }
  engineTimer=setTimeout(()=>failure(true),60000);
  w.onerror=w.onmessageerror=()=>failure();
  w.onmessage=e=>{
    if(engine!==w)return;
    if(rev!==revision||window.inMatch||active!=="analysisBoard")return stopBoardEngine();
    const s=String(e.data).trim();
    if(s.startsWith("id name ")){
      if(s!=="id name Stockfish 19 Lite WASM")return failure();
      identified=true;
      return;
    }
    if(s==="uciok"){
      if(!identified||configured)return failure();
      configured=true;
      w.postMessage("setoption name Skill Level value 20");
      w.postMessage("setoption name MultiPV value "+count);
      w.postMessage("isready");
      return;
    }
    if(s==="readyok"){
      if(!configured||searching)return failure();
      searching=true;
      clearTimeout(engineTimer);
      engineTimer=setTimeout(()=>failure(true),60000);
      out.textContent="Evaluating…";
      w.postMessage("position fen "+fen);
      w.postMessage("go depth 11");
      return;
    }
    if(!searching)return;
    if(s.startsWith("bestmove ")){
      if(candidates[0]?.moves[0]!==s.split(/\s+/)[1])return failure();
      show();
      stopBoardEngine();
      return;
    }
    if(!s.startsWith("info ")||/lowerbound|upperbound/.test(s))return;
    const m=s.match(/score (cp|mate) (-?\d+).*? pv (.+)/);
    if(!m)return;
    const rank=Number(s.match(/multipv (\d+)/)?.[1]||1);
    if(rank<1||rank>count)return;
    const score=Number(m[2])*(game.turn()==="w"?1:-1);
    const display=m[1]==="mate"?(score>0?"White":"Black")+" mates in "+Math.abs(score):
      (score>0?"+":"")+(score/100).toFixed(2);
    const depth=Number(s.match(/\bdepth (\d+)/)?.[1]||0);
    const moves=m[3].trim().split(/\s+/).slice(0,6);
    if(depth===11)candidates[rank-1]={score:display,moves};
    if(rank===1){
      const first=legal.find(move=>move.lan===moves[0]);
      out.textContent="Depth "+depth+" / 11 · "+display+(first?" · "+first.san:"");
    }
  };
  try { w.postMessage("uci"); } catch { failure(); }
}
// Extend a line without sharing mutable analysis nodes between boards.
function extend350(source,moves) {
  let node=source;
  for(const m of moves){
    let child=node.next.find(n=>n.move===m.lan);
    if(!child){
      child={parent:node,move:m.lan,san:m.san,next:[]};
      node.next.push(child);
    }
    node=child;
  }
  return node;
}
function analyzeOpening350(){
  if(active!=="explorer"||window.inMatch)return;
  const line=game.history({verbose:true}),orientation=flipped;
  const existing=sessions.get("analysisBoard");
  if(existing && existing.base!==start &&
     !confirm("Replace the custom analysis position with this opening?"))return;
  page("analysisBoard");
  if(active!=="analysisBoard"||window.inMatch)return;
  if(base!==start)init();
  flipped=orientation;
  setPath(extend350(tree,line));
  el("analysisBoard").scrollIntoView({block:"start"});
}
function findOpenings350(lines,history,rev){
  const wrap=add(info,"div","");
  wrap.className="find350";
  const input=add(wrap,"input","");
  input.type="search";input.maxLength=70;
  input.placeholder="Find a continuation by name or ECO";
  input.setAttribute("aria-label","Find an opening from here");
  const hits=add(wrap,"div","");
  const canonical=s=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
  input.oninput=()=>{
    hits.replaceChildren();
    const q=canonical(input.value);
    if(!q)return;
    const found=lines.filter(row=>row.moves.length>history.length && canonical(row.eco+" "+row.name).includes(q))
      .sort((a,b)=>a.moves.length-b.moves.length);
    if(!found.length)add(hits,"small","No matching line from here. Go back a move or start over.");
    for(const row of found.slice(0,6)){
      const b=button(hits,"",()=>{
        if(rev!==revision||active!=="explorer"||window.inMatch)return;
        const copy=new Chess(game.fen());
        try{
          const next=row.moves.slice(history.length).map(san=>copy.move(san));
          setPath(extend350(cursor,next));
          el("turn66").scrollIntoView({block:"nearest"});
        }catch{message("This line couldn’t load. Try another opening.")}
      });
      add(b,"strong",row.eco+" · "+row.name);
      add(b,"small",row.moves.slice(history.length).join(" "));
    }
    if(found.length>6)add(hits,"small","Showing 6 of "+found.length+" lines. Type more to narrow the list.");
  };
}
let catalog;
async function explore(rev) {
  const history = game.history({ verbose: true });
  const title = add(info, "h3", "Opening lines"),
    box = add(info, "div", "Loading lines…"),
    foot = add(info, "small", "");
  let lines;
  try {
    catalog ??= openings().then(rows => rows.map(({ eco, name, pgn }) => ({
      eco, name,
      moves: pgn.replace(/\d+\.+/g, "").trim().split(/\s+/),
    })));
    lines = await catalog;
  } catch {
    catalog = null;
    lines = [];
  }
  if (rev !== revision) return;
  const matched = lines.filter((row) =>
    history.every((m, i) => row.moves[i] === m.san),
  );
  if(lines.length){
    findOpenings350(matched,history,rev);
    info.append(box,foot);
  }
  const named = matched.find((x) => x.moves.length === history.length);
  if (named) title.textContent = named.eco + " · " + named.name;
  const counts = new Map();
  for (const row of matched) {
    let m = row.moves[history.length];
    if (m) counts.set(m, (counts.get(m) || 0) + 1);
  }
  const legal = game.moves({ verbose: true });
  function show(stats = []) {
    box.replaceChildren();
    const entries = legal
      .map((m) => ({
        m,
        count: counts.get(m.san) || 0,
        record: stats.find((x) => x.move === m.lan),
      }))
      .filter((r) => r.count || r.record)
      .sort(
        (a, b) =>
          (b.record?.total || 0) - (a.record?.total || 0) || b.count - a.count,
      );
    if (!entries.length)
      box.textContent =
        "No matching continuations. Try another move or go back.";
    for (const { m, count, record: r } of entries) {
      const b = button(box, "", () => play(m));
      b.className = "line66";
      add(b, "strong", m.san);
      add(b, "span", count + " line" + (count === 1 ? "" : "s"));
      if (r) add(b, "small", r.w + " W · " + r.d + " D · " + r.b + " B");
    }
  }
  show();
  foot.textContent =
    "Counts are catalog lines. Checking completed public games…";
  if (history.length > 30) {
    foot.textContent = "Only catalog lines are shown beyond 30 half-moves.";
    return;
  }
  try {
    const stats = await request("social", {
      task: "openings",
      moves: history.map((m) => m.lan),
    });
    if (rev !== revision) return;
    if (!Array.isArray(stats)) throw Error();
    show(stats);
    foot.textContent = stats.length
      ? "Lines come from the opening catalog. W, D and B count White wins, draws and Black wins in the latest 10,000 completed public Academy games, or all if fewer."
      : "Catalog lines only. No completed public games with another move here.";
  } catch {
    if (rev === revision)
      foot.textContent =
        "Catalog lines only. Public game counts are unavailable.";
  }
}
function probe(rev) {
  add(info, "h3", "Three-piece endings");
  const desc = add(
    info,
    "p",
    "Two kings and one pawn, rook, queen, bishop or knight. Results assume perfect play and ignore the move counter and repetition.",
  );
  const pieces = game.board().flat().filter(Boolean);
  if (pieces.length > 3 || game.fen().split(" ")[2] !== "-") {
    add(
      info,
      "strong",
      "Use the board editor to set up a three-piece ending without castling rights.",
    );
    return;
  }
  const choices = game.moves({ verbose: true });
  const status = add(info, "strong", "Calculating locally…");
  table ??= new Worker("./table.js?v=66", { type: "module" });
  table.onerror = () => {
    status.textContent = "Could not load the tablebase.";
    table?.terminate();
    table = null;
  };
  table.onmessage = (e) => {
    if (rev !== revision || e.data.fen !== game.fen()) return;
    const desc = (s) =>
      s
        ? (s.winner === "w" ? "White" : "Black") +
          (s.plies ? " mates in " + Math.ceil(s.plies / 2) : " wins")
        : "Draw";
    status.textContent = desc(e.data.score);
    const sorted = e.data.choices.sort(([, a], [, b]) => {
      const value = (s) =>
        !s ? 0 : (s.winner === game.turn() ? 1 : -1) * (100 - s.plies);
      return value(b) - value(a);
    });
    const list = add(info, "div", "");
    list.className = "tbMoves66";
    for (const [i, s] of sorted) {
      const m = choices[i];
      button(list, m.san + " · " + desc(s), () => play(m)).className = "line66";
    }
  };
  table.postMessage({
    fen: game.fen(),
    choices: choices.map((m, i) => [i, m.after]),
  });
}
for (let i = 0; i < 12; i++) {
  const b = button(el("box66"), "", () => {
    ink = types[i];
    for (const n of el("box66").children)
      n.setAttribute("aria-pressed", String(n === b));
  });
  b.append(window.academyPiece(i));
  b.dataset.piece = types[i];
  b.setAttribute(
    "aria-label",
    (i < 6 ? "White " : "Black ") +
      ["king", "queen", "rook", "bishop", "knight", "pawn"][i % 6],
  );
  b.setAttribute("aria-pressed", String(i === 0));
}
for (const key of "KQkq") {
  const l = add(el("castle66"), "label", ""),
    cb = add(l, "input", "");
  cb.type = "checkbox";
  cb.value = key;
  cb.checked = true;
  cb.onchange = render;
  l.append(
    { K: "White O-O", Q: "White O-O-O", k: "Black O-O", q: "Black O-O-O" }[key],
  );
}
el("erase66").onclick = () => {
  ink = ".";
  for (const n of el("box66").children) n.setAttribute("aria-pressed", "false");
};
el("initial66").onclick = () => {
  fillEditor(start);
  render();
};
el("clear66").onclick = () => {
  fillEditor("8/8/8/8/8/8/8/8 w - - 0 1");
  render();
};
el("color66").onchange = render;
el("prev66").onclick = () => setPath(cursor.parent);
el("next66").onclick = () => setPath(cursor.next[0]);
el("reset66").onclick = () => setPath(tree);
el("flip66").onclick = () => {
  flipped = !flipped;
  draw();
};
el("copy66").onclick = async () => {
  try {
    await navigator.clipboard.writeText(el("fen66").value);
    message("Position copied.");
  } catch {
    el("fen66").select();
    message("Copy the selected position.");
  }
};
el("load66").onclick = () => {
  try {
    const pos = checked(el("fen66").value);
    if (active === "editor") fillEditor(pos);
    else init(pos);
    render();
  } catch (e) {
    message("Invalid position. " + e.message);
  }
};
function loadLine(history) {
  for (const m of history) {
    game.move(m.lan);
    const item = { parent: cursor, move: m.lan, san: m.san, next: [] };
    cursor.next.push(item);
    cursor = item;
  }
  render();
  record("import");
}
installPgn123({
  checkPosition: checked,
  isActive: () => active === "analysisBoard",
  hasLine: () => base !== start || tree.next.length > 0,
  loadLine: ({history}) => {
    init(history[0].before);
    loadLine(history);
  },
});
el("importGame").insertAdjacentHTML("beforeend", `
  <form class="panel stack66" id="paste66">
    <strong>Find one move worth practicing</strong>
    <label>Choose a PGN file<input type="file" id="file66" accept=".txt,.pgn"></label>
    <label hidden id="pick264">Game in file<select id="games264"></select></label>
    <label>Or paste one game<textarea id="text66" required maxlength="100000" rows="4" placeholder="1. e4 e5 2. Nf3 Nc6"></textarea></label>
    <small>Standard chess · up to 600 half-moves in review, 240 in analysis. Only moves and the starting position are used for coaching.</small>
    <label>My side for review<select id="importSide79"><option value="">Choose your side</option><option value="w">White</option><option value="b">Black</option></select></label>
    <label class="check84"><input type="checkbox" id="keep264"> Also sync a copy to Practice &amp; imports on my account</label>
    <button class="primary" value="review">Review and find turning points</button>
    <small>Game Review saves moves and feedback to your account. For local analysis, leave the box unchecked and choose Open in analysis.</small>
    <button type="submit" value="analysis">Open in analysis</button>
    <p id="error66" role="status"></p>
  </form>`);
const keepBox=el("keep264"),side264=el("importSide79"),text264=el("text66");
keepBox.checked=false;
const picker264=el("games264");
let importTicket264=0,collection264=[];
function pickGame264(){
 const game=collection264[Number(picker264.value||0)];
 if(!game)return;
 text264.value=game;
 side264.value="";
 el('error66').textContent=game.length>100000?"This game exceeds 100,000 characters. Choose a shorter one.":"";
}
picker264.onchange=pickGame264;
el("file66").onchange=async e=>{
 const file=e.target.files[0],ticket=++importTicket264;
 if(!file)return;
 collection264=[];picker264.replaceChildren();el("pick264").hidden=true;
 text264.value="";el("error66").textContent="Reading PGN…";
 try{
   const list=await readPgn123(file);
   if(ticket!==importTicket264||window.inMatch)return;
   collection264=list;
   list.forEach((s,i)=>{
     const name=k=>s.match(new RegExp('^\\['+k+'\\s+"([^"]{1,64})"','mi'))?.[1]?.replace(/[\u202a-\u202e\u2066-\u2069]/g,'');
     const a=name('White'),b=name('Black');
     picker264.add(new Option((i+1)+'. '+(a&&b?a+' vs '+b:'Game '+(i+1)),String(i)));
   });
   el('pick264').hidden=list.length<2;pickGame264();
 }catch(err){if(ticket===importTicket264)el("error66").textContent=err.message}
};
text264.addEventListener('input',()=>{importTicket264++;el('error66').textContent=''});
for(const event of ['identityChanged','liveStart'])window.addEventListener(event,()=>{
 importTicket264++;collection264=[];keepBox.checked=false;text264.value='';side264.value='';el('file66').value='';picker264.replaceChildren();el('pick264').hidden=true;
});
el("paste66").onsubmit=e=>{
 e.preventDefault();
 if(window.inMatch)return;
 const review=e.submitter?.value!=="analysis",side=side264.value;
 const error=el("error66");error.textContent="";
 try{
   const games=splitPgn123(text264.value);
   if(games.length!==1)throw Error("Paste one game, or use the file picker to choose from a collection.");
   const {game,history}=parsePgn123(games[0],600,checked);
   if(!review&&history.length>240)throw Error("This game is too long for the analysis board. Game Review supports 600 half-moves.");
   if((review||keepBox.checked)&&!side){side264.focus();throw Error("Choose White or Black before reviewing or saving.")}
   if(keepBox.checked)saveImport(game,side,history);
   if(review){
     window.dispatchEvent(new Event("beginReview264"));
     window.academyReview(game.pgn(),side);
     record("import");return;
   }
   setTool("analysisBoard",history[0].before);
   loadLine(history);
 }catch(err){error.textContent=err.message||"Check your PGN and try again."}
};
// Load independent tools only on first entry. Keep the mounted clock so its
// pause-on-leave handler and user settings survive navigation.
const mounted=new Set();
async function loadTool(id){
  if(mounted.has(id))return;
  mounted.add(id);
  const status=document.createElement("p");
  status.textContent="Loading…";el(id).append(status);
  try{
    if(id==="scanner"){
      const {startScanner}=await import("./scan.js?v=66");
      startScanner(el(id),a=>{
        fillEditor(pack(a)+" w - - 0 1");setTool("editor");
        message("Review each piece and set the side to move before analysis.");
      });
    }else{
      const {mountClock}=await import("./desk.js?v=66");
      mountClock(el(id));
    }
    status.remove();
  }catch{
    mounted.delete(id);status.textContent="Couldn’t load this tool. ";
    const retry=document.createElement("button");retry.textContent="Retry";
    retry.onclick=()=>{status.remove();loadTool(id);};status.append(retry);
  }
}
initTraining();
window.addEventListener("visit", (e) => visit(e.detail));
window.addEventListener("liveStart", () => {
  revision++;
  stopBoardEngine();
  table?.terminate();
  table = null;
});
