import {Chess} from "./assets/chess.mjs";
// Short practice prompts. Each example comes from the legal moves of this
// position. These illustrate one idea, without claiming an engine evaluation.
const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
const value = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
function exampleFor(game,legal) {
  if (!legal.length) return null;
  const side = game.turn(), other = side === "w" ? "b" : "w";
  const rank = side === "w" ? "1" : "8";
  function idea(move, question, explanation) {
    return { move, question, answer: move.san + " · " + explanation };
  }
  const mate = legal.find(m => m.san.endsWith("#"));
  if (mate) return idea(mate, "Can you give checkmate in one move?",
    "The " + names[mate.piece] + " moves to " + mate.to + ". The king has no legal escape.");
  if (game.isCheck()) {
    const move = legal.find(m => m.captured) || legal.find(m => m.piece !== "k") || legal[0];
    return idea(move, "You’re in check. Can you capture, block or move your king?",
      move.piece === "k" ? "The king can safely move to " + move.to + " to escape check."
        : move.captured ? "Taking the " + names[move.captured] + " removes the check."
        : "The " + names[move.piece] + " blocks the line of check on " + move.to + ".");
  }
  const promote = legal.find(m => m.promotion === "q");
  if (promote) return idea(promote, "Which pawn can reach the last rank?",
    "On " + promote.to + " you can promote. Check for stalemate before choosing a queen.");
  const capture = legal.filter(m => m.captured && value[m.captured] > value[m.piece] && m.piece !== "k")
    .sort((a,b) => value[b.captured] - value[b.piece] - value[a.captured] + value[a.piece])[0];
  if (capture) return idea(capture, "Can you take a more valuable piece?",
    "Your " + names[capture.piece] + " can take the " + names[capture.captured] +
    " on " + capture.to + ". Check your opponent’s reply before committing.");
  const castle = legal.find(m => m.san.startsWith("O-O"));
  if (castle) return idea(castle, "How could you move the king away from the center?",
    "Castling brings the rook toward the center and moves the king to " + castle.to + ".");
  const center = legal.find(m => m.piece === "p" && ["e4","d4","e5","d5"].includes(m.to)
    && !m.captured && Math.abs(+m.to[1] - +m.from[1]) === 2 && !game.isAttacked(m.to, other));
  if (center) return idea(center, "Which pawn can claim space in the center?",
    "The pawn on " + center.to + " controls " + (center.to[0] === "e" ? "d" : "e") +
    (side === "w" ? "5" : "4") + ". See which lines have opened behind it.");
  const develop = legal.find(m => ["n","b"].includes(m.piece) && m.from[1] === rank &&
    "cdef".includes(m.to[0]) && m.to[1] !== rank && !game.isAttacked(m.to, other));
  if (develop) return idea(develop, "Which minor piece can you bring off the back rank?",
    "Develop the " + names[develop.piece] + " from " + develop.from + " toward the center.");
  const check = legal.find(m => m.san.endsWith("+"));
  if (check) return idea(check, "Can you find a check? What could they play in reply?",
    "This check forces a response. Make sure the " + names[check.piece] + " is safe afterward.");
  const take = legal.find(m => m.captured);
  if (take) return idea(take, "Which capture would you calculate first?",
    "Your " + names[take.piece] + " can take a " + names[take.captured] + ". Look for a recapture.");
  const move = legal.find(m => !game.isAttacked(m.to, other)) || legal[0];
  return idea(move, "Picture a move, then look for your opponent’s strongest reply.",
    "Try moving the " + names[move.piece] + " to " + move.to +
    ". What was it defending on " + move.from + "?");
}

// Check the actual opponent's legal replies before recommending an idea.
// Private positions keep the board history and pending input untouched.
function inspect(move,historyPosition){
  const next=historyPosition||new Chess(move.after);
  if(historyPosition)next.move(move.lan);
  try{
    const replies=next.moves();
    const mate=replies.find(san=>san.endsWith('#'));
    const draw=!replies.length?'stalemate':next.isInsufficientMaterial()?'insufficient material':
      next.isDrawByFiftyMoves()?'the fifty-move rule':next.isThreefoldRepetition()?'threefold repetition':'';
    const hanging=replies.some(san=>san.includes('x'+move.to));
    return {mate,draw,hanging};
  }finally{if(historyPosition)next.undo()}
}
function reversibleHistory(game){
  // Three occurrences need at least eight reversible half-moves. A pawn
  // move or capture resets the counter, so earlier positions are irrelevant.
  const halfmoves=Number(game.fen().split(' ')[4]);
  if(halfmoves<7)return null;
  const history=game.history({verbose:true}).slice(-halfmoves);
  if(history.length<7)return null;
  const copy=new Chess(history[0].before);
  for(const m of history)copy.move(m.lan);
  return copy;
}
export function ideaFor(game){
  const legal=game.moves({verbose:true});
  if(!legal.length||game.isInsufficientMaterial()||game.isDrawByFiftyMoves()||game.isThreefoldRepetition())return null;
  const original=exampleFor(game,legal),candidate=original.move;
  if(candidate.san.endsWith('#'))return original;
  const historyPosition=reversibleHistory(game);
  const warning=inspect(candidate,historyPosition);
  if(!warning.mate&&!warning.draw)return original;
  const side=game.turn()==='w'?'Black':'White';
  const idea=(move,question,why)=>({move,question,answer:move.san+' · '+why});
  if(warning.draw){
    let margin=0;
    for(const row of game.board())for(const p of row)if(p)margin+=(p.color===game.turn()?1:-1)*value[p.type];
    if(margin<0&&!candidate.promotion)return idea(candidate,'Can you secure a draw while down material?','This move draws by '+warning.draw+'.');
  }
  // Look first for another promotion on the same square, then a safe
  // capture or development move. A legal drawing option beats mate.
  const weight=m=>(m.promotion&&m.to===candidate.to?100+value[m.promotion]:0)+
    (value[m.captured]||0)+('nb'.includes(m.piece)?0.5:0)+(m.san.endsWith('+')?0.25:0);
  const alternatives=legal.filter(m=>m!==candidate).sort((a,b)=>weight(b)-weight(a));
  let fallback=null,draw=null;
  for(const move of alternatives){
    const check=inspect(move,historyPosition);
    if(check.draw){draw??={move,reason:check.draw};continue}
    if(check.mate)continue;
    fallback??=move;
    if(check.hanging&&(value[move.captured]||0)<value[move.promotion||move.piece])continue;
    fallback=move;break;
  }
  if(warning.mate){
    if(fallback)return idea(fallback,'Which move avoids checkmate on the next turn?',
      'After '+candidate.san+', '+side+' has '+warning.mate+'. With '+fallback.san+', '+side+' has no mate in one.');
    if(draw)return idea(draw.move,'Can you save a draw?',candidate.san+' allows '+warning.mate+'. '+draw.move.san+' draws by '+draw.reason+'.');
    return idea(candidate,'Can you spot the mating threat?',
      'After '+candidate.san+', '+side+' has '+warning.mate+'. No defense was found here. Try undoing the previous move.');
  }
  if(fallback?.promotion&&candidate.promotion&&fallback.to===candidate.to){
    return idea(fallback,'Which promotion keeps the game going?',
      candidate.san+' draws by '+warning.draw+'. Promote to a '+names[fallback.promotion]+' so the opponent still has a legal move.');
  }
  if(fallback)return idea(fallback,'Can you avoid an immediate draw?',
    candidate.san+' would draw by '+warning.draw+'. '+fallback.san+' keeps the game going.');
  return idea(candidate,'How can you secure a draw?','This move draws by '+warning.draw+'.');
}

