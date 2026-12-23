// The board controller already mirrors confirmed, legal move objects. Carry
// that exact history into local engines rather than reducing it to a FEN.
const uci=/^[a-h][1-8][a-h][1-8][qrbn]?$/;
export function practiceSnapshot(fen,played){
  const start=played[0]?.before||fen,moves=[];
  let previous=start;
  for(const m of played){
    if(m.before!==previous||!uci.test(m.lan)||typeof m.after!=='string')throw Error('Practice history is inconsistent.');
    previous=m.after;moves.push(m.lan);
  }
  if(previous!==fen)throw Error('Practice history does not match the board.');
  return {start,fen,moves};
}
export function uciPosition({start,moves}){
  return 'position fen '+start+(moves.length?' moves '+moves.join(' '):'');
}
export function restorePractice(Chess,{start,fen,moves}){
  const board=new Chess(start);
  for(const move of moves)board.move(move);
  if(board.fen()!==fen)throw Error('Practice history does not match the board.');
  return board;
}
