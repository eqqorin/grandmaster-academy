// Unrated, on-demand endgame practice. We ask only for the positions needed
// by the drill; no account identifiers, engine or network during live play.
import {Chess} from './assets/chess.mjs';
import {tablebasePosition,getTablebase,outcome} from './positions143.js';
const playable=new Set(['win','draw']);
const opposite={win:'loss',draw:'draw'};
export const canTrain=data=>!!data&&!data.claim&&playable.has(data.category)&&data.moves.some(m=>m.category===data.category);
export function preservingMove(data,uci){
  const move=data?.moves.find(m=>m.uci===uci);
  if(!canTrain(data)||!move)throw Error('No verified move selected.');
  return {move,accepted:move.category===data.category};
}
// Stage the entire turn on a separate board. A failed or canceled request
// cannot corrupt the training board, spend credit, or award a successful move.
export async function tablebaseTurn(fen,data,uci,lookup){
  const {move,accepted}=preservingMove(data,uci);
  if(!accepted)return {accepted:false,category:move.category};
  const trial=tablebasePosition(fen),chosen=trial.move(uci);
  if(trial.isGameOver())return {accepted:true,line:[chosen.lan],terminal:true};
  const replyData=await lookup(trial.fen());
  if(replyData.claim||replyData.category!==opposite[data.category])throw Error('The outcome could not be verified.');
  // The API orders moves by preference. Pick its first outcome-preserving
  // response; DTZ is not presented as a distance to mate.
  const reply=replyData.moves.find(m=>m.category===replyData.category);
  if(!reply)throw Error('No verified opponent reply.');
  const answered=trial.move(reply.uci),line=[chosen.lan,answered.lan];
  if(trial.isGameOver())return {accepted:true,line,terminal:true};
  const next=await lookup(trial.fen());
  if(!canTrain(next)||next.category!==data.category)throw Error('The next outcome could not be verified.');
  return {accepted:true,line,next};
}
const add=(p,tag,text='',cls='')=>{const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;p.append(n);return n};
const button=(p,t,fn,cls='')=>{const b=add(p,'button',t,cls);b.type='button';b.onclick=fn;return b};
const names={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
export function mountTablebaseDrill(host,{fen,allowed=async()=>!window.inMatch,lookup=getTablebase}){
  const original=tablebasePosition(fen),side=original.turn();
  const section=add(host,'section','','position143');
  add(section,'strong','Tablebase practice');
  add(section,'p','Practice preserving a verified win or draw, against tablebase replies. Up to eight turns per drill. Each checked board FEN and your connection IP go to the free Lichess tablebase service; no Academy account token is sent.');
  const controls=add(section,'div','','row140'),start=button(controls,'Start tablebase drill',begin,'primary');
  const note=add(section,'p');note.setAttribute('role','status');
  const body=add(section,'div');body.hidden=true;
  const board=add(body,'div','','engineBoard144');board.setAttribute('role','img');
  const description=add(body,'p');
  const choices=add(body,'div','','row140');
  const label=add(choices,'label','Your move ');const picker=add(label,'select');picker.setAttribute('aria-label','Tablebase practice move');
  const play=button(choices,'Play selected move',submit,'primary');
  let game=original,data,closed=false,busy=false,controller,turns=0,misses=0;
  const live=async()=>!closed&&section.isConnected&&!window.inMatch&&await allowed()&&!closed&&section.isConnected&&!window.inMatch;
  async function verified(position){
    if(!await live())throw Error('Finish the online game before practicing.');
    const current=controller;
    const answer=await lookup(position,{signal:current.signal});
    if(current!==controller||current.signal.aborted||!await live())throw Error('Drill stopped.');
    return answer;
  }
  function draw(){
    board.replaceChildren();
    const pieces=[];
    for(let i=0;i<64;i++){
      const j=side==='b'?63-i:i,s='abcdefgh'[j%8]+(8-(j>>3)),p=game.get(s);
      const cell=add(board,'div','','engineSquare144 '+((j%8+(j>>3))%2?'dark':'light'));
      if(p){
        const pick='kqrbnp'.indexOf(p.type)+(p.color==='b'?6:0);
        if(window.academyPiece)cell.append(window.academyPiece(pick));else cell.textContent='♔♕♖♗♘♙♚♛♜♝♞♟'[pick];
        pieces.push(s+' '+(p.color==='w'?'white ':'black ')+names[p.type]);
      }
      if(i%8===0)add(cell,'small',s[1],'rank144');
      if(i>=56)add(cell,'small',s[0],'file144');
    }
    const turn=game.isGameOver()?'Game over':(game.turn()==='w'?'White':'Black')+' to move';
    board.setAttribute('aria-label',turn+'. '+pieces.join(', '));
    description.textContent=turn+' · '+turns+'/8 preserving moves · '+misses+' mistakes';
    picker.replaceChildren(new Option('Select a legal move',''));
    if(data)for(const m of [...data.moves].sort((a,b)=>a.san.localeCompare(b.san)))picker.add(new Option(m.san,m.uci));
    picker.disabled=busy||!data;play.disabled=true;start.disabled=busy;
  }
  picker.onchange=()=>{play.disabled=busy||!data||!picker.value};
  async function begin(){
    if(busy)return;
    busy=true;body.hidden=true;controller?.abort();controller=new AbortController();data=null;
    start.disabled=true;note.textContent='Checking the starting position…';
    try{
      game=new Chess(original.fen());turns=0;misses=0;
      if(game.isGameOver())throw Error('This position has already ended.');
      const answer=await verified(game.fen());
      if(!canTrain(answer))throw Error('Practice requires a verified winning or drawn position without a pending draw claim.');
      data=answer;body.hidden=false;note.textContent=answer.category==='win'?'Preserve the win.':'Preserve the draw.';
      start.textContent='Restart drill';
    }catch(e){if(!closed)note.textContent=e.message||'Tablebase unavailable. Reconnect and retry.'}
    finally{busy=false;if(!closed)draw()}
  }
  async function submit(){
    if(busy||!data||!picker.value)return;
    const uci=picker.value,current=data;
    busy=true;picker.disabled=play.disabled=start.disabled=true;note.textContent='Checking your move…';
    try{
      if(!await live())throw Error('Finish the online game before practicing.');
      const result=await tablebaseTurn(game.fen(),current,uci,verified);
      if(!await live())return;
      if(!result.accepted){
        misses++;note.textContent='That move changes the outcome to '+outcome[result.category]+'. Try again.';
      }else{
        const played=result.line.map(m=>game.move(m));turns++;
        if(game.isCheckmate()||game.isDraw()||result.terminal){
          data=null;note.textContent=game.isCheckmate()?'Drill completed: checkmate.':'Drill ended: draw.';
        }else if(turns>=8){
          data=null;note.textContent='Drill complete: eight outcome-preserving moves. Restart to practice again.';
        }else{
          data=result.next;
          note.textContent='Correct: '+played[0].san+(played[1]?' · Reply '+played[1].san:'')+'. Preserve the '+current.category+'.';
        }
      }
    }catch(e){if(!closed)note.textContent=e.message||'Tablebase unavailable. Retry your move.'}
    finally{busy=false;if(!closed)draw()}
  }
  return ()=>{closed=true;controller?.abort()};
}
