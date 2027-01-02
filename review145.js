// Game-review results must contain a complete set of legal alternatives at the
// selected depth; an incomplete search is not a completed move review.
import {analysisInfo,verifyGroup} from './multi-engine144.js';
import {Chess} from './assets/chess.mjs';
const uci=/^[a-h][1-8][a-h][1-8][qrbn]?$/;
export function reviewRoot(initialFen,past,currentFen){
  if(!Array.isArray(past)||past.length>600||past.some(m=>!uci.test(m)))throw Error('Invalid game history.');
  const position=new Chess(initialFen),canonical=position.fen();
  // A caller with unverified moves can require an independent replay. The
  // review loop passes the prefix of the already parsed chess.js PGN.
  if(currentFen!==undefined){
    for(const m of past)if(position.move(m).lan!==m)throw Error('Invalid game history.');
    if(position.fen()!==new Chess(currentFen).fen())throw Error('Game history did not match the review position.');
  }
  return 'position fen '+canonical+(past.length?' moves '+past.join(' '):'');
}
export function reviewCollector(fen,requestedDepth,requestedLines,forced=''){
  const legalCount=forced?null:new Chess(fen).moves().length;
  const count=forced?1:Math.min(requestedLines,legalCount);
  if(!Number.isInteger(requestedDepth)||requestedDepth<1||!Number.isInteger(count)||count<1||count>10||
      (forced&&!uci.test(forced)))throw Error('Invalid review search.');
  const byRank=new Map();
  return {count,observe(message){
    const info=analysisInfo(message,count);
    if(info && (info.depth===requestedDepth || info.depth===1))byRank.set(info.rank,info);
    return message.startsWith('bestmove ');
  },finish(message,includeDisplay=false){
    const best=message.split(/\s+/)[1],rows=Array.from({length:count},(_,i)=>byRank.get(i+1));
    const group=verifyGroup(fen,rows,count);
    if(!group||(group.depth!==requestedDepth && !(group.lines[0].kind==='mate' && group.lines[0].value===1))||group.lines[0].pv[0]!==best||forced&&forced!==best)
      throw Error('Crownforge did not return complete, verified lines at this depth. Try fewer lines or a shallower search.');
    const top=group.lines[0];
    // Reuse only the fully verified top line. No replay of UCI text is
    // needed to label the first twelve plies of the displayed variation.
    return {...(includeDisplay?{variation:top.kind==='mate'?top.san:top.san.slice(0,12),legalCount}:{}),
      score:top.kind==='mate'?Math.sign(top.value)*100:top.value/100,
      mate:top.kind==='mate'?top.value:null,best:top.san[0],u:best,pv:top.pv.join(' '),
      depth:group.depth,runner:count>1?{
        u:group.lines[1].pv[0],depth:group.depth,
        score:group.lines[1].kind==='mate'?Math.sign(group.lines[1].value)*100:group.lines[1].value/100,
        mate:group.lines[1].kind==='mate'?group.lines[1].value:null
      }:null,
      lines:count>1?group.lines.map(r=>(r.kind==='mate'?r.san:r.san.slice(0,7)).join(' ')):[]};
  }};
}

// Distances are signed from the original mover's perspective. Only moves
// by the mating side consume a turn from its countdown.
export function mateStatus(row, mode, branch, board) {
  if (board.isCheckmate()) return 'Checkmate · ' + (board.turn()==='w'?'Black':'White') + ' wins';
  if (mode==='played' && row.bestMate===1 && row.best?.endsWith('#')) {
    return 'Missed mate in 1 with '+row.best;
  }
  const best = mode==='best' || mode==='before';
  const mate = best ? row.bestMate : row.playedMate;
  if (!mate || board.isDraw()) return '';
  const plies = mode==='before' ? 0 : mode==='reply' ? 2 : Math.max(1,branch+1);
  const left = Math.abs(mate) - (mate>0 ? Math.ceil(plies/2) : Math.floor(plies/2));
  if (left<=0) return '';
  const winner = (mate > 0) === (row.side === 'w') ? 'White' : 'Black';
  return winner+' mates in '+left;
}
