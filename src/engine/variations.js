// Verify UCI output before exposing it to the position panel or Game Review.
import {Chess} from '../../assets/chess.mjs';

const uci=/^[a-h][1-8][a-h][1-8][qrbn]?$/;
export function analysisInfo(line,count){
  if(!line.startsWith('info ')||/\b(?:lowerbound|upperbound)\b/.test(line))return null;
  const depth=Number(line.match(/\bdepth (\d+)\b/)?.[1]);
  const rank=Number(line.match(/\bmultipv (\d+)\b/)?.[1]||1);
  const score=line.match(/\bscore (cp|mate) (-?\d+)\b/),variation=line.match(/\bpv (.+)$/)?.[1].trim().split(/\s+/);
  if(!Number.isInteger(depth)||depth<1||depth>128||!Number.isInteger(rank)||rank<1||rank>count||
    !score||!variation?.length||variation.length>150||variation.some(m=>!uci.test(m)))return null;
  const value=Number(score[2]);
  if(!Number.isSafeInteger(value)||Math.abs(value)>100000)return null;
  return {depth,rank,kind:score[1],value,pv:variation};
}
export function verifyGroup(fen,rows,count){
  if(!Array.isArray(rows)||rows.length!==count||!rows.length||!rows[0])return null;
  const depth=rows[0].depth,roots=new Set(),lines=[];
  try{
    for(let i=0;i<count;i++){
      const r=rows[i];
      if(!r||r.rank!==i+1||r.depth!==depth||roots.has(r.pv[0]))return null;
      const game=new Chess(fen),san=[];
      for(const m of r.pv){
        // The engine speaks UCI. Skip SAN parsing while preserving full
        // chess.js legality and exact promotion and coordinate checks.
        if(typeof m!=='string'||!uci.test(m))return null;
        const played=game.move({from:m.slice(0,2),to:m.slice(2,4),promotion:m[4]});
        if(played.lan!==m)return null;
        san.push(played.san);
      }
      roots.add(r.pv[0]);lines.push({...r,san});
    }
    return {depth,lines};
  }catch{return null}
}
// verifyGroup replays each move legally. Check the engine's signed distance
// against that replay before displaying a mating line on the board.
export function isMateFinish(line){
  return line?.kind==='mate' && line.value!==0 &&
    line.san.length===2*Math.abs(line.value)-(line.value>0?1:0) &&
    line.san.at(-1).endsWith('#');
}
export function scoreLabel(line,turn){
  const us=turn==='w'?'White':'Black',them=turn==='w'?'Black':'White';
  if(line.kind==='mate')return line.value>0?us+' mates in '+line.value:
    line.value<0?them+' mates in '+Math.abs(line.value):'Checkmate';
  return (line.value>0?'+':'')+(line.value/100).toFixed(2);
}
