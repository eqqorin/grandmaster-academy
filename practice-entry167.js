// Only the local Practice Arena uses typed moves. Matching reads the rules
// library's legal moves. The existing board controller commits a match once.
export function parsePracticeMove(game,raw){
  let input=String(raw??'').trim();
  if(!input||input.length>12||/\s/.test(input))return null;
  const coords=/^[a-h][1-8][a-h][1-8][qrbn]?$/i.test(input);
  if(coords)input=input.toLowerCase();
  else if(/^[0oO]-[0oO](-[0oO])?[+#]?$/.test(input))input=input.replace(/[0o]/g,'O');
  // Preserve SAN case. In particular, bxc3 and Bxc3 can both be legal.
  const match=game.moves({verbose:true}).filter(m=>coords?
    m.lan===input:m.san===input||m.san.replace(/[+#]$/,'')===input);
  return match.length===1?match[0]:null;
}
// Read-only queries share the keyboard move form. Only an explicit question
// mark selects this path, so a bare pawn move such as e4 keeps its meaning.
const pieceNames={k:'king',q:'queen',r:'rook',b:'bishop',n:'knight',p:'pawn'};
const sideName=c=>c==='w'?'White':'Black';
function moveText(m){
  let label=m.flags.includes('k')?'castle kingside':m.flags.includes('q')?'castle queenside':
    (m.captured?'capture on ':'')+m.to;
  if(m.flags.includes('e'))label+=' en passant';
  if(m.promotion)label+=' promote to '+pieceNames[m.promotion];
  if(m.san.endsWith('#'))label+=' checkmate';
  else if(m.san.endsWith('+'))label+=' check';
  return label;
}
export function inspectPractice(game,raw){
  const q=String(raw??'').trim().toLowerCase();
  if(!q.startsWith('?'))return null;
  const turn=sideName(game.turn())+' to move.'+(game.isCheck()?' In check.':'');
  if(q==='?turn')return turn;
  if(q==='?last'){
    const m=game.history({verbose:true}).at(-1);
    if(!m)return 'No moves yet. '+turn;
    if(m.flags.includes('k')||m.flags.includes('q'))return sideName(m.color)+' castled '+(m.flags.includes('k')?'kingside':'queenside')+'. '+turn;
    const action=m.captured?' captured a '+pieceNames[m.captured]+' on ':' to ';
    const detail=m.promotion?' and promoted to '+pieceNames[m.promotion]:m.flags.includes('e')?' en passant':'';
    return sideName(m.color)+' '+pieceNames[m.piece]+' from '+m.from+action+m.to+detail+'. '+turn;
  }
  if(q==='?white'||q==='?black'){
    const color=q[1],pieces=game.board().flat().filter(p=>p?.color===color);
    const groups=[];
    for(const [type,label] of Object.entries(pieceNames)){
      const squares=pieces.filter(p=>p.type===type).map(p=>p.square).sort();
      if(squares.length)groups.push((squares.length>1?label+'s':'a '+label)+' on '+squares.join(', '));
    }
    return sideName(color)+' has '+groups.join(', ')+'.';
  }
  if(/^\?[a-h][1-8]$/.test(q)){
    const sq=q.slice(1),p=game.get(sq);
    if(!p)return sq+' is empty. '+turn;
    const description=sideName(p.color)+' '+pieceNames[p.type]+' on '+sq+'. ';
    if(p.color!==game.turn())return description+turn;
    const moves=game.moves({square:sq,verbose:true}).map(moveText);
    return description+(moves.length?'Legal moves include '+moves.join(', ')+'.':'No legal moves for this piece.');
  }
  return 'Use ?e2 for a square and legal moves, ?white or ?black for pieces, ?turn for check and turn, or ?last for the last move.';
}
export function mountPracticeEntry({form,field,button,status,state,commit}){
  // The move form is optional. A stale shell or embedded practice board
  // should still initialize its chess and puzzle controls without it.
  const panel=form?.closest?.('details');
  if(!panel||!field||!button||!status)return ()=>{};
  let previousGame,previousPly;
  function blocked(s){
    if(s.live)return 'Finish your online game first.';
    if(s.over)return 'This practice game is over.';
    if(s.choosing)return 'Choose a promotion on the board.';
    if(s.bot)return 'Waiting for the computer.';
    return '';
  }
  function sync(clear=false){
    const s=state(),reason=blocked(s);
    const changed=previousGame!==s.game||previousPly!==s.ply;
    if(clear||changed||reason){
      field.value='';field.removeAttribute('aria-invalid');
    }
    previousGame=s.game;previousPly=s.ply;
    field.readOnly=!!reason;button.disabled=!!reason;
    if(!panel.open){status.textContent='';return}
    if(clear||changed||reason||!status.textContent){
      const last=s.last?(s.last.color==='w'?'White':'Black')+' played '+s.last.san+'. ':'';
      status.textContent=last+(reason||(s.game.turn()==='w'?'White':'Black')+' to move.');
    }
  }
  // A queued opening toggle can run after the first keypress. Preserve input
  // for the current position only. Closing, blocking and a new ply still clear.
  panel.addEventListener('toggle',()=>sync(!panel.open));
  field.addEventListener('input',()=>field.removeAttribute('aria-invalid'));
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const s=state();
    if(!panel.open||form.closest('[hidden],.hidden,[inert]')||form.ownerDocument.querySelector('dialog[open]'))return;
    if(blocked(s)||previousGame!==s.game||previousPly!==s.ply){sync(true);return}
    const answer=inspectPractice(s.game,field.value);
    if(answer!==null){
      field.value='';field.removeAttribute('aria-invalid');
      status.textContent=answer;
      field.focus({preventScroll:true});return;
    }
    const move=parsePracticeMove(s.game,field.value);
    if(!move){
      status.textContent='No matching legal move. Use Nf3 or g1f3. Include the piece for promotion, such as e8=Q.';
      field.setAttribute('aria-invalid','true');field.focus();field.select();return;
    }
    field.value='';field.removeAttribute('aria-invalid');
    commit(move);
    if(panel.open&&!form.ownerDocument.querySelector('dialog[open]')&&!state().over)field.focus({preventScroll:true});
  });
  sync(true);
  return sync;
}
