// The editor and the private match server use the same position checks.
// Handicap starts need not be reachable from a standard game.
export function check119(Chess,fen){
  if(typeof fen!=="string"||fen.length>120)throw Error("Use a valid chess position.");
  const fields=fen.trim().split(/\s+/);
  if(fields.length!==6)throw Error("Use all six fields of the starting position.");
  const [rows,turn,rights,ep]=fields;
  if((rows.match(/K/g)||[]).length!==1||(rows.match(/k/g)||[]).length!==1)
    throw Error("Place exactly one king of each color.");
  if(/[pP]/.test(rows.split("/")[0]+rows.split("/").at(-1)))throw Error("Move pawns off the first and last ranks.");
  if(!/^[wb]$/.test(turn)||!/^(-|K?Q?k?q?)$/.test(rights)||!/^(-|[a-h][36])$/.test(ep)||
    !/^\d{1,5}$/.test(fields[4])||!/^[1-9]\d{0,4}$/.test(fields[5]))throw Error("Check the position and whose turn it is.");
  let game;
  // New games always start with fresh move counters.
  try{game=new Chess([rows,turn,rights,ep,0,1].join(" "))}
  catch{throw Error("Check the eight ranks and special move settings.")}
  const square=game.board().flat().find(p=>p&&p.type==="k"&&p.color!==turn).square;
  if(game.isAttacked(square,turn))throw Error("The king waiting for its turn can’t be in check. Move it or switch who starts.");
  for(const [letter,rank,file,color] of [["K","1","h","w"],["Q","1","a","w"],["k","8","h","b"],["q","8","a","b"]]){
    if(!rights.includes(letter))continue;
    const king=game.get("e"+rank),rook=game.get(file+rank);
    if(king?.type!=="k"||king.color!==color||rook?.type!=="r"||rook.color!==color)
      throw Error("Remove castling rights for missing kings or rooks.");
  }
  if(ep!=="-"){
    const pawn=game.get(ep[0]+(turn==="w"?"5":"4"));
    if(game.get(ep)||pawn?.type!=="p"||pawn.color===turn||game.get(ep[0]+(turn==="w"?"7":"2")))
      throw Error("Check the en passant square.");
  }
  if(game.isCheckmate())throw Error("That’s already checkmate. Give the side to move a legal move.");
  if(game.isStalemate())throw Error("That’s already stalemate. Give the side to move a legal move.");
  if(game.isInsufficientMaterial())throw Error("Add enough material for a possible checkmate.");
  return game.fen();
}

// Only server-validated starting positions, moves and results reach storage.
export async function command119(Chess,call,input){
  const op=input?.op;
  if(op==="invite"){
    const {handle,fen,side,seconds}=input;
    if(!/^[a-z][a-z0-9_]{2,19}$/i.test(handle)||typeof handle!=="string"||
       !["w","b"].includes(side)||![0,180,300,600,900].includes(seconds))return {error:"invalid"};
    let start;
    try{start=check119(Chess,fen)}catch{return {error:"position"}}
    return call(op,{handle,fen:start,side,seconds});
  }
  if(!["cancel","decline","accept","resign","move"].includes(op))return {error:"invalid"};
  const {id,version,move}=input;
  if(typeof id!=="string"||!/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/.test(id)||
     !Number.isSafeInteger(version)||version<1||version>2147483646)return {error:"invalid"};
  if(op!=="move")return call(op,{id,version});
  if(typeof move!=="string"||!/^([a-h][1-8]){2}[qrbn]?$/.test(move))return {error:"invalid"};
  const game=await call("read",{id});
  if(game?.error||game?.status==="finished")return game;
  if(game?.version!==version||game?.status!=="active")return {error:"stale"};
  const board=new Chess(game.fen);
  for(const uci of game.moves)board.move(uci);
  if(board.turn()!==game.side)return {error:"turn"};
  const choice=board.moves({square:move.slice(0,2),verbose:true}).find(m=>m.lan===move);
  if(!choice)return {error:"illegal"};
  board.move(choice);
  const args={id,version,move};
  if(board.isCheckmate()){
    args.outcome=game.side==="w"?"1-0":"0-1";
    args.reason="Checkmate";
  }else if(board.isDraw()){
    args.outcome="1/2-1/2";
    args.reason=board.isStalemate()?"Stalemate":board.isThreefoldRepetition()?"Threefold repetition":
      board.isInsufficientMaterial()?"Insufficient material":"Fifty moves";
  }
  return call(op,args);
}
