import {Chess} from '../../assets/chess.mjs';
import {nextPuzzle,grade} from './personalPuzzles.js';
const el=(tag,t='')=>Object.assign(document.createElement(tag),{textContent:t});
const dialog=el('dialog');
dialog.id='gmaDrill';
dialog.setAttribute('aria-label','My Missed Wins / Personal Puzzles');
const close=el('button','Close'),title=el('h2','My Missed Wins'),header=el('div');
header.append(title,close);
const status=el('p'),board=el('div'),promote=el('select'),next=el('button','Next puzzle');
status.setAttribute('role','status');
board.className='gmaPuzzleBoard';
board.setAttribute('role','group');
board.setAttribute('aria-label','Personal puzzle board');
promote.setAttribute('aria-label','Promote to');
for(const [id,text] of Object.entries({q:'Queen',r:'Rook',b:'Bishop',n:'Knight'}))
  promote.add(new Option('Promote to '+text,id));
dialog.append(header,status,board,promote,next);
let epoch=0;
close.onclick=()=>dialog.close();
dialog.onclose=()=>{epoch++;board.replaceChildren();status.textContent='';};
for(const event of ['liveStart','identityChanged','pagehide'])window.addEventListener(event,()=>dialog.close());
next.onclick=()=>openPuzzles();
export async function openPuzzles(){
  if(window.inMatch)return;
  if(!dialog.isConnected)document.body.append(dialog);
  if(!dialog.open)dialog.showModal();
  const turn=++epoch;
  next.hidden=promote.hidden=true;
  board.replaceChildren();
  status.textContent='Checking your review schedule…';
  try{
    const p=await nextPuzzle();
    if(turn!==epoch||!dialog.open)return;
    if(!p){status.textContent='No missed wins yet. Finish a game or review one to create drills.';return;}
    if(new Date(p.next_review_at)>new Date()){
      status.textContent='Caught up. Next review '+new Date(p.next_review_at).toLocaleString()+'.';return;
    }
    const g=new Chess(p.fen),black=g.turn()==='b',line=new Chess(p.fen);
    const answer=p.solution_pv.map(m=>line.move(m).san).join(' ');
    let source,busy=false;
    status.textContent=(black?'Black':'White')+' to move · Find the best move. Solved '+p.solved_count+' times.';
    promote.hidden=!g.moves({verbose:true}).some(m=>m.promotion);
    promote.value='q';
    function paint(){
      const options=source?g.moves({square:source,verbose:true}):[];
      board.replaceChildren();
      for(let i=0;i<64;i++){
        const j=black?63-i:i,sq='abcdefgh'[j%8]+(8-(j>>3)),piece=g.get(sq);
        const button=el('button');
        button.type='button';
        button.dataset.square=sq;
        button.classList.toggle('dark',!!((j%8+(j>>3))%2));
        button.classList.toggle('legal',options.some(m=>m.to===sq));
        button.setAttribute('aria-pressed',String(sq===source));
        const names={k:'king',q:'queen',r:'rook',b:'bishop',n:'knight',p:'pawn'};
        button.setAttribute('aria-label',sq+(piece?' '+(piece.color==='w'?'white ':'black ')+names[piece.type]:' empty'));
        if(piece)button.append(window.academyPiece('kqrbnp'.indexOf(piece.type)+(piece.color==='b'?6:0)));
        button.onclick=async()=>{
          if(busy)return;
          const move=options.find(m=>m.to===sq&&(!m.promotion||m.promotion===promote.value));
          if(!move){
            source=piece?.color===g.turn()&&sq!==source?sq:null;
            paint();
            board.querySelector('[data-square="'+sq+'"]').focus({preventScroll:true});
            return;
          }
          busy=true;status.textContent='Saving your attempt…';
          try{
            const result=await grade(p,move.lan);
            if(turn!==epoch)return;
            if(result.correct){g.move(move.lan);source=null;paint();}
            status.textContent=(result.correct?'Correct! ':'Try again in 10 minutes. ')+p.theme_tag+' · '+answer+
              (result.correct?' · Next review '+new Date(result.next_review_at).toLocaleDateString():'');
          }catch{status.textContent='Could not record this attempt. Reload your puzzles.';}
          if(turn===epoch){promote.hidden=true;next.hidden=false;next.focus();}
        };
        board.append(button);
      }
    }
    paint();
  }catch(e){if(turn===epoch)status.textContent=e.message;}
}
