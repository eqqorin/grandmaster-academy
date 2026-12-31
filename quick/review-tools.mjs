import {showOpening} from '../lib/openings.mjs';
import {mountImport,share} from '../lib/review-tools.mjs';

export function quickOpening(board,moves) {
  board.el.querySelector('.quickBadge')?.remove();
  board.el.querySelector('.quickMarked')?.classList.remove('quickMarked');
  showOpening(document.getElementById('quickOpening'),moves,moves[0]?.before);
}

export function install(Chess,review,start,notify) {
  mountImport(document.getElementById('review'),document.getElementById('notation'),()=>review());
  const params=new URLSearchParams(location.search);
  if(params.get('quick')!=='comeback') return;
  try {
    const fen=params.get('fen');
    if(!fen || fen.length>150 || fen.split(' ').length!==6) throw Error();
    const game=new Chess(fen);
    const pieces=game.board().flat().filter(Boolean);
    for (const color of ["w","b"]) {
      const side=pieces.filter(p=>p.color===color);
      if(side.length>16 || side.filter(p=>p.type==="p").length>8) throw Error();
    }
    if(game.isGameOver() || game.isAttacked(game.findPiece({type:'k',color:game.turn()==='w'?'b':'w'})[0],game.turn())) throw Error();
    start(game.fen());
  } catch {notify('This challenge position is invalid or already finished.');}
}

export function quickResult(board,game,result,button) {
  share(button,result.fen);
  const moves=game.history({verbose:true});
  const label=document.getElementById('quickOpening');
  const update=count=>showOpening(label,moves,moves[0]?.before,count);
  update(result.ply-1);
  return ()=>{
    update(result.ply);
    const cell=board.cells.get(result.choice.slice(2,4));
    const badge=document.createElement('span');
    badge.className='quickBadge';
    // Quick review measures centipawn loss only. Do not infer sacrifices from a best move.
    badge.textContent=badge.dataset.mark=result.loss>=210?'??':result.loss>=115?'?':result.loss>=55?'?!':'';
    if(badge.textContent){
      cell.classList.add('quickMarked');
      cell.append(badge);
    }
  };
}
