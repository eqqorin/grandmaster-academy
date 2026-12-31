import {games} from './public-games.mjs';

export function share(button,fen) {
  button.textContent='Share Comeback Challenge';
  button.title='Replay from before this move';
  const url='https://gmacademy.app/comeback?fen='+encodeURIComponent(fen);
  button.onclick=async function copy(){
    try {
      await navigator.clipboard.writeText(url);
      if (button.onclick===copy) button.textContent='Link copied';
    } catch { window.prompt('Copy this challenge link',url); }
  };
}

export function mountImport(root, input, analyze) {
  const tabs=document.createElement('div'), panel=document.createElement('div');
  tabs.className='importTabs';
  tabs.setAttribute('role','group');
  tabs.setAttribute('aria-label','Game source');
  tabs.innerHTML='<button type="button">PGN</button><button type="button">Import games</button>';
  const [paste,lookup]=tabs.children;
  panel.className='importPanel';
  panel.innerHTML=`
    <form>
      <select aria-label="Chess site"><option value="chess">Chess.com</option><option value="lichess">Lichess</option></select>
      <input placeholder="Username" aria-label="Public username" maxlength="50" autocomplete="off" autocapitalize="none" required>
      <button type="submit">Find games</button>
    </form>
    <small role="status"></small><div class="publicGames"></div>`;
  const [form,status,list]=panel.children;
  const [site,name,submit]=form.children;
  const fields=[...root.children].filter(e=>!['reviewHint85','validation','switchback338'].includes(e.id)
    && !e.querySelector('#reviewTitle'));
  const landing=fields[0] || input;
  landing.before(tabs,panel);
  let active;
  function reset(){
    active?.abort();
    active=null;
    submit.disabled=false;
    list.replaceChildren();
    status.textContent='Up to 10 recent public standard games · Select one for free Stockfish 19 review.';
  }
  function select(importing){
    reset();
    paste.setAttribute('aria-pressed',String(!importing));
    lookup.setAttribute('aria-pressed',String(importing));
    panel.hidden=!importing;
    for(const field of fields) field.classList.toggle('sourceHidden',importing);
    if(importing) name.focus();
  }
  paste.onclick=()=>{select(false);input.focus()};
  lookup.onclick=()=>select(true);
  form.oninput=reset;
  root.addEventListener('close',()=>select(false));
  window.addEventListener('liveStart',()=>select(false));
  form.onsubmit=async event=>{
    event.preventDefault();
    if (active || window.inMatch) return;
    const controller=active=new AbortController();
    const timer=setTimeout(()=>controller.abort(),30000);
    submit.disabled=true;
    list.replaceChildren();
    status.textContent='Finding games…';
    try {
      const user=name.value.trim().toLowerCase();
      const found=await games(site.value,user,controller.signal);
      if(active!==controller) return;
      status.textContent=found.length?'Select a game to start Stockfish 19.':'No completed standard games found.';
      for(const game of found){
        const button=document.createElement('button');
        button.type='button';
        button.textContent=game.white+' vs '+game.black+' · '+game.result+' · '+new Date(game.date).toLocaleDateString();
        button.onclick=()=>{
          if(window.inMatch || input.disabled) {
            status.textContent='Finish your match or stop the current review first.';
            return;
          }
          select(false);
          input.value=game.pgn;
          analyze(game.pgn,game.black.toLowerCase()===user?'b':'w');
        };
        list.append(button);
      }
    } catch(error){
      if(active===controller) status.textContent=error.name==='Error'?error.message:'Could not fetch games. Retry or paste PGN.';
    } finally {
      clearTimeout(timer);
      if(active===controller){active=null;submit.disabled=false}
    }
  };
  select(false);
  return ()=>select(false);
}
