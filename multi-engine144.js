import './gm-stockfish.js';
// Local, cancellable multi-PV analysis. All shown lines must be legal, have
// unique first moves, and come from the same fully reported search depth.
import {Chess} from './assets/chess.mjs';
import {legalPosition} from './engine140.js';

const clamp=(n,min,max,fallback)=>Math.max(min,Math.min(max,Number.isFinite(+n)?Math.trunc(+n):fallback));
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
export function scoreLabel(line,turn){
  const us=turn==='w'?'White':'Black',them=turn==='w'?'Black':'White';
  if(line.kind==='mate')return line.value>0?us+' mates in '+line.value:
    line.value<0?them+' mates in '+Math.abs(line.value):'Checkmate';
  return (line.value>0?'+':'')+(line.value/100).toFixed(2);
}
export async function searchLines(fen,{depth=12,count=3,full=false,signal,onProgress,timeout=90000,workerFactory=url=>gmStockfish.open(url)}={}){
  const position=legalPosition(fen),canonical=position.fen(),target=gmStockfish.depth(clamp(depth,6,18,12));
  if(signal?.aborted)throw new DOMException('Stopped','AbortError');
  if(position.isGameOver())return {depth:0,requestedDepth:target,lines:[],terminal:position.isCheckmate()?'Checkmate':position.isStalemate()?'Stalemate':'Draw',complete:true,engine:full?'Full':'Lite'};
  const total=Math.min(position.moves().length,clamp(count,1,10,3));
  const engine=full?'Full':'Lite';
  const filename='stockfish-19-'+(full?'':'lite-')+'single.js';
  return new Promise((resolve,reject)=>{
    const unavailable=()=>Error('Stockfish could not load or communicate. Try Lite or reconnect.');
    let worker;
    try{worker=workerFactory(new URL('./assets/sf19/'+filename,import.meta.url))}
    catch{return reject(unavailable())}
    const groups=new Map();let closed=false,name='',phase='uci',latest=0;
    function verified(best){
      const ordered=[...groups.keys()].sort((a,b)=>b-a);
      for(const depth of ordered){
        const group=groups.get(depth);
        if(group.size!==total)continue;
        const rows=Array.from({length:total},(_,i)=>group.get(i+1));
        if(best&&rows[0]?.pv[0]!==best)continue;
        const valid=verifyGroup(canonical,rows,total);
        if(valid)return {...valid,requestedDepth:target,requestedLines:total,engine,complete:valid.depth>=target};
      }
      return null;
    }
    const stop=()=>finish(new DOMException('Stopped','AbortError'));
    const timer=setTimeout(()=>{
      const partial=verified(null);
      if(partial)finish(null,{...partial,complete:false,timedOut:true});
      else finish(Error('Stockfish timed out before a complete set of lines was available.'));
    },timeout);
    function finish(error,result){
      if(closed)return;closed=true;clearTimeout(timer);signal?.removeEventListener('abort',stop);
      worker.onmessage=worker.onerror=worker.onmessageerror=null;
      // A stopped or crashed worker must not strand the analysis promise.
      try{worker.terminate()}catch{}
      if(error)reject(error);else resolve(result);
    }
    function send(command){
      if(closed)return false;
      try{worker.postMessage(command);return true}
      catch{finish(unavailable());return false}
    }
    signal?.addEventListener('abort',stop,{once:true});
    if(signal?.aborted){stop();return}
    worker.onerror=worker.onmessageerror=()=>finish(unavailable());
    worker.onmessage=({data})=>{
      if(closed)return;
      const line=String(data).trim();
      if(phase==='uci'){
        if(line.startsWith('id name '))name=line.slice(8);
        if(line==='uciok'){
          if(name!==(full?'Stockfish 19 WASM':'Stockfish 19 Lite WASM'))return finish(Error('Unexpected Stockfish version. Reload the Academy.'));
          phase='ready';if(send('setoption name MultiPV value '+total))send('isready');
        }
        return;
      }
      if(phase==='ready'){
        if(line==='readyok'){
          phase='search';if(send('position fen '+canonical))send('go depth '+target);
        }
        return;
      }
      const info=analysisInfo(line,total);
      if(info){
        if(!groups.has(info.depth))groups.set(info.depth,new Map());
        const group=groups.get(info.depth);group.set(info.rank,info);
        if(group.size===total&&info.depth>latest){
          latest=info.depth;try{onProgress?.(latest,target)}catch{}
        }
        // Bound retained search output even when the engine sends duplicate data.
        for(const k of groups.keys())if(k<latest-4)groups.delete(k);
      }
      if(line.startsWith('bestmove ')){
        const best=line.split(/\s+/)[1];
        const result=uci.test(best)?verified(best):null;
        if(!result)return finish(Error('No complete verified Stockfish variations. Try fewer lines or a lower depth.'));
        finish(null,result);
      }
    };
    send('uci');
  });
}

