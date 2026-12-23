// Local practice only. Compute on a private position, never on the UI's game.
import { Chess } from "./assets/chess.mjs";
import { restorePractice } from "./practice-history177.js";
const value={p:1,n:3,b:3,r:5,q:9,k:0};
function material(game){
  let score=0;
  for(const row of game.board())for(const piece of row){
    if(piece)score+=(piece.color===game.turn()?1:-1)*value[piece.type];
  }
  return score;
}
// SAN includes checkmate, promotions and capture destinations. Scan all
// replies even after a queen capture: a different reply can be checkmate.
function replyRisk(position){
  const replies=position.moves();
  if(!replies.length||position.isInsufficientMaterial()||position.isDrawByFiftyMoves()||position.isThreefoldRepetition())return 'draw';
  let worst=0;
  for(const san of replies){
    if(san.endsWith("#"))return 'mate';
    const x=san.indexOf("x"),promotion=san.indexOf("=");
    let gain=promotion<0?0:value[san[promotion+1].toLowerCase()]-1;
    if(x>=0){
      const target=position.get(san.slice(x+1,x+3));
      gain+=target?value[target.type]:1; // en passant
    }
    worst=Math.max(worst,gain);
  }
  return worst;
}
export function choosePracticeMove(fen,style,random=Math.random,snapshot=null){
  const game=snapshot?restorePractice(Chess,snapshot):new Chess(fen);
  if(game.fen()!==fen||game.isGameOver())return null;
  const moves=game.moves({verbose:true});
  const mate=moves.find(m=>m.san.endsWith("#"));
  if(mate)return mate.lan;
  const balance=material(game);
  let best=null,score=-Infinity;
  for(const m of moves){
    game.move(m.lan);
    let risk;
    try{risk=replyRisk(game)}finally{game.undo()}
    const taken=value[m.captured]||0;
    const promotion=m.promotion?value[m.promotion]-1:0;
    const check=m.san.endsWith("+");
    let n=taken+promotion+.1*random();
    if(style==="raider")n+=(check?1.8:0)+taken*.4;
    if(style==="guardian")n+=(m.san.includes("O-O")?2:0)+(taken ? 0.4 : 0);
    if(style==="strategist"){
      const center=7-Math.abs("abcdefgh".indexOf(m.to[0])-3.5)-Math.abs(Number(m.to[1])-4.5);
      n+=center*.12+((m.piece==="n"||m.piece==="b") ? 0.35 : 0);
    }
    if(style==="trickster")n+=(m.piece==="n" ? 0.6 : 0)+(check?1:0);
    // A draw neutralizes the pre-move material balance. Avoid a gratuitous
    // stalemate when ahead; take a draw over an immediate forced loss.
    n=risk==='mate'?-1000:risk==='draw'?-balance:n-risk;
    if(n>score){score=n;best=m.lan;}
  }
  return best;
}
if(typeof WorkerGlobalScope!=="undefined" && self instanceof WorkerGlobalScope){
  self.onmessage=({data})=>self.postMessage(choosePracticeMove(data.fen,data.style,Math.random,data.snapshot));
}

