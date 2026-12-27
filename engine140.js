import './gm-stockfish.js';
// One isolated, cancellable UCI search per request. The bundled single-thread
// worker requires no remote service and runs only after an explicit request.
import { Chess } from "./assets/chess.mjs";

export function legalPosition(fen) {
  if (typeof fen !== "string" || !/^[a-zA-Z0-9 /-]{15,120}$/.test(fen)) throw Error("Invalid position.");
  const game = new Chess(fen);
  const pieces = game.board().flat().filter(Boolean);
  const enemy = game.turn() === "w" ? "b" : "w";
  const king = pieces.find(p=>p.type==="k" && p.color===enemy);
  if (!king || game.isAttacked(king.square,game.turn())) throw Error("The side that just moved cannot leave its king in check.");
  for (const color of ["w","b"]) {
    const set = pieces.filter(p=>p.color===color);
    if (set.length>16 || set.filter(p=>p.type==="p").length>8) throw Error("Too many pieces.");
  }
  return game;
}

export async function analyze(fen,{depth=12,signal,move}={}) {
  const game=legalPosition(fen);
  if (signal?.aborted) throw new DOMException("Stopped","AbortError");
  if (game.isGameOver()) {
    const mate=game.isCheckmate();
    return {score:mate?-100000:0,mate:mate?0:null,pv:[],depth:0};
  }
  if (move && !game.moves({verbose:true}).some(m=>m.lan===move)) throw Error("Choose a legal move.");
  const target=gmStockfish.depth(Math.min(16,Math.max(6,Math.trunc(Number(depth))||12)));
  return new Promise((resolve,reject)=>{
    const worker=gmStockfish.open("./assets/sf19/stockfish-19-lite-single.js");
    let closed=false,result=null,version="";
    const timer=setTimeout(()=>end(Error("Stockfish took too long. Try again.")),60000);
    const cancel=()=>end(new DOMException("Stopped","AbortError"));
    function end(error) {
      if(closed) return;
      closed=true;
      clearTimeout(timer);
      signal?.removeEventListener("abort",cancel);
      worker.terminate();
      if(error) reject(error); else resolve(result);
    }
    signal?.addEventListener("abort",cancel,{once:true});
    worker.onerror=worker.onmessageerror=()=>end(Error("Stockfish could not load. Reconnect and retry."));
    const post=cmd=>worker.postMessage(cmd);
    worker.onmessage=({data})=>{
      if(closed) return;
      const line=String(data).trim();
      if(line.startsWith("id name ")) version=line.slice(8);
      if(line==="uciok") {
        if(version!=="Stockfish 19 Lite WASM") return end(Error("Reload to get the current engine."));
        post("isready");
      }
      if(line==="readyok"){
        post("ucinewgame");
        post("position fen "+game.fen());
        post("go depth "+target+(move?" searchmoves "+move:""));
      }
      const match=line.match(/^info depth (\d+) .*?score (cp|mate) (-?\d+) .*?\bpv (.+)$/);
      if(match && !/lowerbound|upperbound/.test(line)) {
        const n=Number(match[3]), mate=match[2]==="mate"?n:null;
        result={depth:Number(match[1]),score:mate===null?n:Math.sign(n)*(100000-Math.abs(n)),mate,pv:match[4].split(/\s+/)};
      }
      if(line.startsWith("bestmove ")){
        try {
          if(!result || result.pv[0]!==line.split(" ")[1] || (move && result.pv[0]!==move)) throw Error();
          for(const uci of result.pv) if(game.move(uci).lan!==uci) throw Error();
          end();
        } catch {end(Error("No verified engine line. Try again."));}
      }
    };
    post("uci");
  });
}
