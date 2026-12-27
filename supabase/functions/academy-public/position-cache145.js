// Reuse only positions established by an authenticated, canonical database read.
// Never use client FENs, claimed results, speculative moves, or cached authorization.
const uci=/^[a-h][1-8][a-h][1-8][qrbn]?$/;
export function playUci(board,move){
  if(typeof move!=="string"||!uci.test(move))throw Error("Invalid move");
  const request={from:move.slice(0,2),to:move.slice(2,4)};
  if(move.length===5)request.promotion=move[4];
  let played;
  try{played=board.move(request)}catch{throw Error("Invalid move")}
  if(!played||played.lan!==move){
    if(played)board.undo();
    throw Error("Invalid move");
  }
  return played;
}
// chess.js 1.4.0: use the same legal generator and history updates as move/undo,
// without formatting SAN, before/after FENs or enumerating unrelated origins.
// Keep playUci's public return type intact for callers outside this cache.
function advance(board,move){
  if(typeof move!=="string"||!uci.test(move))throw Error("Invalid move");
  if(typeof board._moves!=="function"||typeof board._makeMove!=="function"||
     typeof board._undoMove!=="function"||typeof board._incPositionCount!=="function"||
     typeof board._decPositionCount!=="function"||typeof board._hash!=="bigint"){
    playUci(board,move);
    return null;
  }
  const from=move.slice(0,2);
  const index=i=>(56-move.charCodeAt(i+1))*16+move.charCodeAt(i)-97;
  const legal=board._moves({square:from,legal:true});
  const raw=legal.find(m=>m.from===index(0)&&m.to===index(2)&&m.promotion===move[4]);
  if(!raw)throw Error("Invalid move");
  board._makeMove(raw);
  board._incPositionCount();
  return raw;
}
function rewind(board,raw,move){
  if(!raw)return board.undo()?.lan===move;
  const hash=board._hash;
  const undone=board._undoMove();
  board._decPositionCount(hash);
  return undone===raw;
}
export function createPositionCache({maxGames=512,maxPlies=10000,ttl=120000,now=()=>Date.now()}={}){
  const games=new Map();
  let retained=0;
  function remove(id){
    const prior=games.get(id);
    if(prior){retained-=prior.moves.length;games.delete(id)}
  }
  function trim(){
    while(games.size>maxGames||retained>maxPlies)remove(games.keys().next().value);
  }
  function boardFor(Chess,id,moves){
    if(!Array.isArray(moves))throw Error("Game unavailable");
    const entry=games.get(id),time=now();
    const match=entry&&time-entry.time<ttl&&entry.Chess===Chess&&entry.moves.length<=moves.length&&
      entry.moves.every((move,i)=>move===moves[i]);
    let board=match?entry.board:new Chess();
    const start=match?entry.moves.length:0;
    remove(id);
    // Replay exact canonical UCI moves from the original starting position.
    // Keeping the chess.js history preserves threefold and fifty-move rules.
    for(let i=start;i<moves.length;i++)advance(board,moves[i]);
    if(moves.length<=maxPlies&&maxGames>0){
      games.set(id,{Chess,board,moves:moves.slice(),time});
      retained+=moves.length;
      trim();
    }
    return board;
  }
  // Deterministic chess decisions only. The Edge handler still checks the
  // caller, canonical history and version on every attempt, including hits.
  // A FEN alone would lose repetition history. Never share mutable boards.
  const openings=new Map();
  function validate(Chess,id,moves,side,move){
    if(maxGames<=0 || ttl<=0 || !Array.isArray(moves) ||
       moves.length>Math.min(16,maxPlies) || typeof move!=="string" ||
       !uci.test(move) || (side!=="w"&&side!=="b") ||
       !moves.every(m=>typeof m==="string"&&uci.test(m)))
      return evaluate(Chess,id,moves,side,move);
    const key=side+":"+moves.join(",")+":"+move;
    const hit=openings.get(key);
    if(hit&&hit.Chess===Chess&&now()-hit.time<ttl)return {...hit.result};
    const result=evaluate(Chess,id,moves,side,move);
    openings.set(key,{Chess,time:now(),result:{...result}});
    if(openings.size>Math.min(maxGames,512))openings.delete(openings.keys().next().value);
    return result;
  }
  function evaluate(Chess,id,moves,side,move){
    const board=boardFor(Chess,id,moves);
    if(board.turn()!==side)throw Error("Wait for your turn");
    let raw,applied=false;
    try{
      raw=advance(board,move);
      applied=true;
      if(board.isCheckmate())return {outcome:side==="w"?"1-0":"0-1",reason:"Checkmate"};
      if(board.isDraw())return {outcome:"1/2-1/2",reason:board.isStalemate()?"Stalemate":
        board.isThreefoldRepetition()?"Threefold repetition":
        board.isInsufficientMaterial()?"Insufficient material":"Fifty moves"};
      return {};
    }finally{
      // The database decides whether the move commits. The cache retains the
      // pre-move board even when a concurrent request wins the version race.
      if(applied){
        try{if(!rewind(board,raw,move))remove(id)}
        catch{remove(id)}
      }
    }
  }
  return {validate,stats:()=>({games:games.size,plies:retained})};
}
