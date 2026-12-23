// On-demand review of a finished game. No player identity, network requests,
// scores written to the database or automatic judgments about the players.
import {Chess} from "./assets/chess.mjs";

const depth=9, perSide=18;
const engineId="stockfish-19.0.2-lite-single";
const movePattern=/^[a-h][1-8][a-h][1-8][qrbn]?$/;
const summary=()=>({sampled:0,checked:0,matched:0,critical:0,criticalMatched:0,decisions:[]});

function sample(moves) {
  if(!Array.isArray(moves)||moves.length>600)throw Error("Invalid game record.");
  const board=new Chess(), seen=new Set(), sides={w:[],b:[]};
  let previous;
  for(let i=0;i<moves.length;i++) {
    const u=moves[i];
    if(typeof u!=="string"||!movePattern.test(u))throw Error("Invalid game record.");
    const side=board.turn(), fen=board.fen(), key=fen.split(" ",4).join(" ");
    const candidate=i>=20&&!board.inCheck()&&!seen.has(key);
    seen.add(key);
    // An exact legal replay is required before sending anything to the engine.
    const played=board.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
    if(played.lan!==u)throw Error("Invalid game record.");
    if(candidate&&!(previous?.captured&&previous.to===played.to)&&!played.san.endsWith("#")) {
      sides[side].push({ply:i+1,side,fen,played:u,recapture:previous?.captured?previous.to:null});
    }
    previous=played;
  }
  // Stratify both colors independently, so neither a long opening nor a
  // repeated endgame swamps a player's sample. Never select on match rate.
  return Object.values(sides).flatMap(rows=>rows.length<=perSide ? rows :
    Array.from({length:perSide},(_,i)=>rows[Math.floor((i+.5)*rows.length/perSide)]))
    .sort((a,b)=>a.ply-b.ply)
    .filter(p=>new Chess(p.fen).moves().length>=6);
}

function exchange(worker,commands,read,signal) {
  return new Promise((resolve,reject)=>{
    let settled=false;
    const timeout=setTimeout(()=>done(Error("Engine timed out.")),15000);
    const abort=()=>done(new DOMException("Review stopped.","AbortError"));
    const fail=()=>done(Error("Stockfish could not analyze this game."));
    function done(error) {
      if(settled)return;
      settled=true;
      clearTimeout(timeout);
      signal?.removeEventListener("abort",abort);
      worker.onmessage=worker.onerror=worker.onmessageerror=null;
      if(error)reject(error);
      else resolve();
    }
    if(signal?.aborted)return abort();
    signal?.addEventListener("abort",abort,{once:true});
    worker.onerror=worker.onmessageerror=fail;
    worker.onmessage=({data})=>{
      try { if(read(String(data).trim()))done(); }
      catch(error){done(error);}
    };
    try { for(const line of commands)worker.postMessage(line); }
    catch(error){done(error);}
  });
}

async function initialize133(worker,signal) {
  let identified=false;
  await exchange(worker,["uci"],line=>{
    if(line.startsWith("id name ")) {
      if(line!=="id name Stockfish 19 Lite WASM")throw Error("Unexpected fair-play engine.");
      identified=true;
    }
    if(line!=="uciok")return false;
    if(!identified)throw Error("Unidentified fair-play engine.");
    return true;
  },signal);
  await exchange(worker,["setoption name Hash value 8","setoption name Skill Level value 20",
    "setoption name MultiPV value 2","isready"],line=>line==="readyok",signal);
}

async function compare(worker,moves,row,signal,nodeBudget=0) {
  let limited=false;
  const ranks=[];
  // Resumed server plans store signed ply numbers only. Reconstruct the
  // pre-move position once so both variations start from the same board.
  let position=row.fen;
  if(position==null){
    const replay=new Chess();
    for(const u of moves.slice(0,row.ply-1)){
      const played=replay.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
      if(played.lan!==u)throw Error("Invalid game record.");
    }
    position=replay.fen();
  }
  // Treat an entire exact-depth variation as evidence only after replaying it.
  // A legal root with an impossible continuation is not a valid comparison.
  function legalVariation(line){
    const suffix=line.match(/\bpv (.+)$/)?.[1];
    const pv=suffix?.trim().split(/\s+/);
    if(!pv?.length||pv.length>96||pv.some(move=>!movePattern.test(move)))
      throw Error("Invalid engine comparison variation.");
    const board=new Chess(position);
    try{
      for(const u of pv){
        const played=board.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
        if(played.lan!==u)throw Error();
      }
    }catch{throw Error("Illegal engine comparison move.");}
    return pv[0];
  }
  await exchange(worker,[
    "ucinewgame",
    "position startpos moves "+moves.slice(0,row.ply-1).join(" "),
    "go depth "+depth+(nodeBudget?" nodes "+nodeBudget:"")
  ],line=>{
    if(line.startsWith("bestmove ")) {
      if(limited)return true;
      if(!ranks[1]||!ranks[2]||ranks[1].move!==line.split(/\s+/)[1]||ranks[1].move===ranks[2].move)
        throw Error("Incomplete engine comparison.");
      return true;
    }
    if(!line.startsWith("info "))return;
    // A server retry can cap the search. Never count a truncated result.
    if(nodeBudget && Number(line.match(/\bnodes (\d+)/)?.[1])>=nodeBudget)limited=true;
    const rank=Number(line.match(/\bmultipv ([12])\b/)?.[1]);
    if(!rank||Number(line.match(/\bdepth (\d+)/)?.[1])!==depth)return;
    const score=line.match(/\bscore (cp|mate) (-?\d+)/);
    // Mate distances and bounds are not exact centipawn comparisons.
    const exact=score?.[1]==="cp"&&!/\b(upperbound|lowerbound)\b/.test(line);
    if(!score)throw Error("Invalid engine comparison score.");
    const move=legalVariation(line),cp=Number(score[2]);
    if(!Number.isSafeInteger(cp))throw Error("Invalid engine comparison score.");
    ranks[rank]={move,cp:exact?cp:null};
  },signal);
  if(limited)return null;
  const [,top,second]=ranks;
  if(top.cp===null||second.cp===null||Math.abs(top.cp)>=300||top.move.slice(2,4)===row.recapture)return null;
  const gap=top.cp-second.cp;
  // Tiny differences are noisy, and an overwhelming gap often means there
  // was only one practical move. Exclude both from the denominator.
  if(gap<15||gap>250)return null;
  return {ply:row.ply,played:row.played,best:top.move,gap,matched:row.played===top.move,critical:gap>=80};
}

export async function analyze126(moves,{signal,onProgress}={}) {
  signal?.throwIfAborted();
  const rows=sample(moves), result={white:summary(),black:summary(),depth,engine:engineId};
  onProgress?.(0,rows.length);
  if(!rows.length)return result;
  const worker=new Worker(new URL("./assets/sf19/stockfish-19-lite-single.js",import.meta.url));
  try {
    await initialize133(worker,signal);
    for(const [index,row] of rows.entries()) {
      const counts=row.side==="w"?result.white:result.black;
      const choice=await compare(worker,moves,row,signal);
      counts.sampled++;
      if(choice) {
        counts.checked++;
        counts.matched+=Number(choice.matched);
        counts.critical+=Number(choice.critical);
        counts.criticalMatched+=Number(choice.critical&&choice.matched);
        counts.decisions.push(choice);
      }
      onProgress?.(index+1,rows.length);
    }
    signal?.throwIfAborted();
    return result;
  } finally { try{worker.terminate();}catch{} }
}
