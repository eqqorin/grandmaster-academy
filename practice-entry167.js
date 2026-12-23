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
  panel.addEventListener('toggle',()=>sync(true));
  field.addEventListener('input',()=>field.removeAttribute('aria-invalid'));
  form.addEventListener('submit',event=>{
    event.preventDefault();
    const s=state();
    if(!panel.open||form.closest('[hidden],.hidden,[inert]')||form.ownerDocument.querySelector('dialog[open]'))return;
    if(blocked(s)||previousGame!==s.game||previousPly!==s.ply){sync(true);return}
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
