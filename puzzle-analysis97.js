import './gm-stockfish.js';
import { Chess } from "./assets/chess.mjs";

const names = { k:"king", q:"queen", r:"rook", b:"bishop", n:"knight", p:"pawn" };
const side = color => color === "w" ? "White" : "Black";
const uci = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
const engine = "Stockfish 19 Lite";
const targetDepth = 12;
const moveNumber = game => game.fen().split(" ")[5] + (game.turn() === "w" ? ". " : "… ");

// Copy the completed puzzle into a separate timeline. No caller-owned game,
// saved progress, clock, or score is read or written during analysis.
export function analysisSteps97({fen,moves} = {}) {
  if (typeof fen !== "string" || fen.length > 110 || !Array.isArray(moves) ||
      !moves.length || moves.length > 128) throw Error("Missing puzzle solution.");
  const game = new Chess(fen);
  const steps = [{fen:game.fen(),label:"Start",note:side(game.turn())+" to move."}];
  for (const lan of moves) {
    if (typeof lan !== "string" || !uci.test(lan) || game.isGameOver()) throw Error("Invalid puzzle line.");
    const prefix = moveNumber(game);
    const m = game.move(lan);
    const action = m.isKingsideCastle() ? "castles kingside" : m.isQueensideCastle() ? "castles queenside" :
      m.captured ? "takes the "+names[m.captured]+(m.isEnPassant()?" en passant":" on "+m.to) :
      "moves the "+names[m.piece]+" to "+m.to;
    const note = side(m.color)+" "+action+(m.promotion?" and promotes to a "+names[m.promotion]:"")+".";
    const end = game.isCheckmate() ? " Checkmate." : game.isStalemate() ? " Stalemate." :
      game.isDraw() ? " Draw." : game.isCheck() ? " Check." : "";
    steps.push({fen:game.fen(),label:prefix+m.san,from:m.from,to:m.to,note:note+end,over:game.isGameOver()});
  }
  return steps;
}

// UCI scores are relative to the active player. Report signed centipawns in
// White's perspective and identify the attacking side for forced mates.
export function engineLine97(fen, best, info) {
  const g = new Chess(fen);
  const turn = g.turn();
  if (!uci.test(best)) throw Error("No recommendation.");
  const continuation = info.split(/\s+pv\s+/)[1]?.trim().split(/\s+/) || [];
  const sequence = continuation[0] === best ? continuation.slice(0,5) : [best];
  const line = [];
  for (const lan of sequence) {
    try {
      if (!uci.test(lan)) break;
      const prefix = g.turn()==="w" || !line.length ? moveNumber(g) : "";
      line.push(prefix + g.move(lan).san);
    } catch { break; }
  }
  if (!line.length) throw Error("Illegal engine move.");
  const score = info.match(/\bscore (mate|cp) (-?\d+)/);
  let evaluation = "";
  if (score && continuation[0]===best) {
    const value = Number(score[2]) * (turn==="w" ? 1 : -1);
    evaluation = score[1]==="mate"
      ? (value>0?"White":"Black")+" mates in "+Math.abs(value)
      : "White evaluation "+(value>0?"+":"")+(value/100).toFixed(2);
  }
  return {line:line.join(" "),evaluation};
}

function make(parent, kind, text = "", id = "") {
  const item = document.createElement(kind);
  if (id) item.id = id;
  if (text) item.textContent = text;
  parent.append(item);
  return item;
}
function button(parent, label, id, onClick) {
  const b = make(parent,"button",label,id);
  b.type = "button";
  b.onclick = onClick;
  return b;
}
function paint(board,step,black) {
  const game = new Chess(step.fen), occupied = [];
  board.replaceChildren();
  for(let i=0;i<64;i++) {
    const index = black ? 63-i : i;
    const sq = "abcdefgh"[index%8]+(8-(index>>3));
    const piece = game.get(sq);
    const tile = make(board,"span");
    tile.className = ((i%8)+(i>>3))%2 ? "pa-dark" : "pa-light";
    tile.dataset.square = sq;
    if (sq===step.from || sq===step.to) tile.classList.add("pa-move");
    if (piece) {
      occupied.push(side(piece.color)+" "+names[piece.type]+" "+sq);
      tile.append(window.academyPiece("kqrbnp".indexOf(piece.type)+(piece.color==="b"?6:0)));
    }
    if (i%8===0) tile.dataset.rank = sq[1];
    if (i>=56) tile.dataset.file = sq[0];
  }
  board.setAttribute("aria-label",step.label+". "+occupied.join(", "));
}

let dismiss;
export function analyzePuzzle97(puzzle) {
  if (window.inMatch || typeof window.academyPiece!=="function") return false;
  let steps;
  try { steps = analysisSteps97(puzzle); } catch { return false; }
  dismiss?.();
  let cursor = 0, worker, timer, closed = false;
  const black = steps[0].fen.split(" ")[1] === "b";
  const cache = new Map();
  const dialog = make(document.body,"dialog","","pa97");
  dialog.setAttribute("aria-labelledby","pa97title");
  const header = make(dialog,"div","","pa97head");
  const intro = make(header,"div");
  make(intro,"small","Previous puzzle");
  make(intro,"h2",String(puzzle.title || "Puzzle analysis").slice(0,96),"pa97title");
  const exit = button(header,"Back to puzzle","pa97close",close);
  const grid = make(dialog,"div","","pa97grid");
  const board = make(grid,"div","","pa97board");
  board.setAttribute("role","img");
  const panel = make(grid,"div","","pa97panel");
  const row = make(panel,"div","","pa97row");
  make(row,"h3","Solution");
  const count = make(row,"span","","pa97step");
  const strip = make(panel,"div","","pa97moves");
  strip.setAttribute("role","group");
  strip.setAttribute("aria-label","Jump to a move");
  const buttons = steps.map((s,i)=>button(strip,s.label,"",()=>show(i)));
  const nav = make(panel,"div","","pa97nav");
  const prev = button(nav,"← Previous","pa97prev",()=>show(cursor-1));
  const next = button(nav,"Next →","pa97next",()=>show(cursor+1));
  const note = make(panel,"p","","pa97note");
  note.setAttribute("aria-live","polite");
  const engineBox = make(panel,"div","","pa97eval");
  const analyze = button(engineBox,"","pa97engine",evaluate);
  const status = make(engineBox,"div","","pa97status");
  status.setAttribute("role","status");
  function stop() {
    clearTimeout(timer);
    worker?.terminate();
    worker = null;
  }
  function close() {
    if (closed) return;
    closed = true;
    stop();
    window.removeEventListener("liveStart",close);
    window.removeEventListener("pagehide",close);
    window.removeEventListener("visit",close);
    if (dialog.open) dialog.close();
    dialog.remove();
    dismiss = null;
  }
  function report(result) {
    status.replaceChildren();
    make(status,"span",result.evaluation || "Suggested line");
    make(status,"strong",result.line);
    analyze.textContent = engine+" · Depth "+result.depth;
    analyze.disabled = true;
  }
  function show(i) {
    if (closed || window.inMatch) return close();
    if (i<0 || i>=steps.length) return;
    stop();
    cursor = i;
    const s = steps[i];
    count.textContent = i+" / "+(steps.length-1);
    note.textContent = s.note;
    paint(board,s,black);
    buttons.forEach((b,j)=>b.setAttribute("aria-current",i===j?"step":"false"));
    if (strip.scrollHeight>strip.clientHeight) {
      strip.scrollTop = Math.max(0,buttons[i].offsetTop - strip.clientHeight/2);
    }
    prev.disabled = !i;
    next.disabled = i===steps.length-1;
    analyze.disabled = !!s.over;
    analyze.textContent = "Analyze with "+engine;
    status.textContent = s.over ? "Game over. Step back to analyze an earlier move." : "";
    if (cache.has(i)) report(cache.get(i));
  }
  function evaluate() {
    if (window.inMatch || closed) return close();
    if (analyze.disabled) return;
    const fen = steps[cursor].fen;
    let info = "", depth = 0;
    const fail = () => {
      stop();
      analyze.disabled = false;
      analyze.textContent = "Retry Stockfish";
      status.textContent = "Stockfish is unavailable. You can still review the solution.";
    };
    status.textContent = "Loading "+engine+"…";
    analyze.disabled = true;
    try {
      // The single-threaded worker fetches its matching WASM file on first use.
      const w = worker = gmStockfish.open(new URL("./assets/sf19/stockfish-19-lite-single.js",import.meta.url));
      const failed = () => { if (w===worker && !closed) fail(); };
      timer = setTimeout(failed,30000);
      w.onerror = w.onmessageerror = failed;
      w.onmessage = event => {
        if (w!==worker || closed) return;
        if (window.inMatch) return close();
        const text = String(event.data).trim();
        if (text==="uciok") {
          w.postMessage("setoption name Skill Level value 20");
          w.postMessage("isready");
        }
        if (text==="readyok") {
          clearTimeout(timer);
          timer = setTimeout(failed,30000);
          status.textContent = "Analyzing this position…";
          w.postMessage("position fen "+fen);
          w.postMessage("go depth "+targetDepth);
        }
        if (text.startsWith("info depth ") && !/lowerbound|upperbound/.test(text) &&
            text.includes(" score ") && text.includes(" pv ")) {
          const current = Number(text.split(/\s+/)[2]);
          if (Number.isInteger(current) && current>0 && current>=depth) {
            depth = current;
            info = text;
          }
        }
        if (text.startsWith("bestmove ")) {
          try {
            const best = text.split(/\s+/)[1];
            if (!depth || info.match(/\bpv\s+(\S+)/)?.[1]!==best) return fail();
            const result = { ...engineLine97(fen,best,info), depth };
            stop();
            cache.set(cursor,result);
            report(result);
          } catch { fail(); }
        }
      };
      w.postMessage("uci");
    } catch { fail(); }
  }
  dialog.onkeydown = e => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key==="ArrowLeft" || e.key==="ArrowRight") {
      e.preventDefault();
      e.stopPropagation();
      show(cursor+(e.key==="ArrowLeft"?-1:1));
    }
  };
  dialog.onclose = close;
  dialog.oncancel = close;
  dismiss = close;
  window.addEventListener("liveStart",close);
  window.addEventListener("visit",close);
  window.addEventListener("pagehide",close);
  try {
    show(0);
    dialog.showModal();
    exit.focus({preventScroll:true});
    return true;
  } catch {
    close();
    return false;
  }
}
