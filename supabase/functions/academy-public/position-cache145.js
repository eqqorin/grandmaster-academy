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
    for(let i=start;i<moves.length;i++)playUci(board,moves[i]);
    if(moves.length<=maxPlies&&maxGames>0){
      games.set(id,{Chess,board,moves:moves.slice(),time});
      retained+=moves.length;
      trim();
    }
    return board;
  }
  function validate(Chess,id,moves,side,move){
    const board=boardFor(Chess,id,moves);
    if(board.turn()!==side)throw Error("Wait for your turn");
    let played;
    try{
      played=playUci(board,move);
      if(board.isCheckmate())return {outcome:side==="w"?"1-0":"0-1",reason:"Checkmate"};
      if(board.isDraw())return {outcome:"1/2-1/2",reason:board.isStalemate()?"Stalemate":
        board.isThreefoldRepetition()?"Threefold repetition":
        board.isInsufficientMaterial()?"Insufficient material":"Fifty moves"};
      return {};
    }finally{
      // The database decides whether the move commits. The cache retains the
      // pre-move board even when a concurrent request wins the version race.
      if(played){
        try{if(board.undo()?.lan!==played.lan)remove(id)}
        catch{remove(id)}
      }
    }
  }
  return {validate,stats:()=>({games:games.size,plies:retained})};
}
