// Local practice only. Compute on a private position, never on the UI's game.
import { Chess } from "./assets/chess.mjs";
const value={p:1,n:3,b:3,r:5,q:9,k:0};
function biggestCapture(position){
  let max=0;
  // SAN already contains the destination of every legal capture. Avoid
  // building a full Move and two FEN strings per reply just to get its value.
  for(const san of position.moves()){
    const x=san.indexOf("x");
    if(x<0)continue;
    const target=position.get(san.slice(x+1,x+3));
    max=Math.max(max,target?value[target.type]:1); // en passant
    if(max===9)break;
  }
  return max;
}
export function choosePracticeMove(fen,style,random=Math.random){
  let best=null,score=-Infinity;
  for(const m of new Chess(fen).moves({verbose:true})){
    if(m.san.endsWith("#"))return m.lan;
    const taken=value[m.captured]||0;
    let n=taken+(m.promotion?8:0)-biggestCapture(new Chess(m.after))+.1*random();
    const check=m.san.endsWith("+");
    if(style==="raider")n+=(check?1.8:0)+taken*.4;
    if(style==="guardian")n+=(m.san.includes("O-O")?2:0)+(taken ? 0.4 : 0);
    if(style==="strategist"){
      const center=7-Math.abs("abcdefgh".indexOf(m.to[0])-3.5)-Math.abs(Number(m.to[1])-4.5);
      n+=center*.12+((m.piece==="n"||m.piece==="b") ? 0.35 : 0);
    }
    if(style==="trickster")n+=(m.piece==="n" ? 0.6 : 0)+(check?1:0);
    if(n>score){score=n;best=m.lan;}
  }
  return best;
}
if(typeof WorkerGlobalScope!=="undefined" && self instanceof WorkerGlobalScope){
  self.onmessage=({data})=>self.postMessage(choosePracticeMove(data.fen,data.style));
}
