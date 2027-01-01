import { Chess } from '../../assets/chess.mjs';
import { Board } from '../../quick/coachBoard.js';
import { GMA, init, analyzePosition, terminate } from './engineAdapter.js?practice';

const profile = {name:'Crownforge', id:'crownforge'};
const safety = () => globalThis.inMatch || document.getElementById('clocks')?.hidden === true;
const player = () => globalThis.academyLocalProfile;
const owner = () => player() && player() !== 'guest' ? player() : null;
const practiceLink = () => location.hash === '#crownforge' || location.hash.startsWith('#coaches');

export function openCoaches({rpc,blocked=safety}={}) {
  if (blocked() || document.getElementById('coach7-page')) return;
  const me = rpc ? owner() : null;
  const previous = {title:document.title, focus:document.activeElement, y:scrollY};
  const title = 'Play Crownforge | GM Academy';
  const pushed = !practiceLink();
  const page = document.createElement('div');
  page.id='coach7-page';
  page.className='coach7';
  page.setAttribute('role','main');
  page.setAttribute('aria-labelledby','coach7-title');
  // Static markup only. Server results, moves and feedback use textContent.
  page.innerHTML = `
    <div class="bar7">
      <img src="/assets/gm268-mark.svg" width="38" height="43" alt="">
      <div><small>GM Academy · Unrated</small><h1 id="coach7-title" tabindex="-1">Crownforge</h1></div>
      <button data-close><span aria-hidden="true">←</span> Back</button>
    </div>
    <div class="play7">
      <div class="squares7" role="grid" aria-label="Crownforge chessboard"></div>
      <div class="sr7" role="status" data-announce></div>
      <div data-setup>
        <h2>Choose your side</h2>
        <p>Practice against GM Academy’s chess engine. White moves first.</p>
        <div class="settings7" role="radiogroup" aria-label="Play as">
          <label><input type="radio" name="side7" value="w" checked> White</label>
          <label><input type="radio" name="side7" value="b"> Black</label>
        </div>
        <button data-start class="gold7">Start game</button>
        <p data-record role="status"></p>
      </div>
      <div data-match hidden>
        <div class="status7"><h2 data-turn role="status"></h2><span data-side></span></div>
        <div class="moves7">
          <div class="columns7"><span>#</span><span>White</span><span>Black</span></div>
          <div data-log tabindex="0" role="region" aria-label="Move history"></div>
        </div>
        <div class="actions7"><button data-exit>End practice</button><button data-resign>Resign</button>
          <button data-again class="gold7" hidden>Play again</button></div>
        <button data-retry hidden>Retry move</button>
        <p data-saved role="status"></p>
      </div>
    </div>
    <dialog aria-label="Promote pawn"><form method="dialog">
      <button value="q">Queen</button><button value="r">Rook</button>
      <button value="b">Bishop</button><button value="n">Knight</button>
    </form></dialog>`;
  if (pushed) history.pushState(null, '', '#crownforge');
  document.title=title;
  document.body.append(page);
  const $ = s => page.querySelector(s);
  const promo = $('dialog');
  const life = new AbortController();
  const board = new Board($('.squares7'),$('[data-announce]'),promo,human,life.signal);
  let round, version=0, readVersion=0;
  const active = () => page.isConnected && !blocked() && (!me || me===owner());
  const valid = ticket => ticket===version && active() && round && !round.done;
  const watch=setInterval(()=>{if (!active()) leave(false);},500);
  function stop() {
    version++;
    if (round) terminate();
    board.clearDrag();
    board.allowed=false;
    if (promo.open) promo.close('cancel');
    round=null;
  }
  function leave(restore) {
    stop();
    clearInterval(watch);
    life.abort();
    page.remove();
    if (document.title===title) document.title=previous.title;
    if (practiceLink()) history.replaceState(history.state, '', location.pathname+location.search);
    if (restore) {
      previous.focus?.focus({preventScroll:true});
      window.scrollTo({top:previous.y,behavior:'instant'});
    }
  }
  // The dashboard stays mounted so its live-game and account listeners keep working.
  window.addEventListener('hashchange',()=>{if (!practiceLink()) leave(true);},{signal:life.signal});
  for (const event of ['liveStart','identityChanged','visit']) {
    window.addEventListener(event,()=>leave(false),{signal:life.signal});
  }
  $('[data-close]').onclick=()=>{
    if (pushed && practiceLink()) history.back();
    else leave(true);
  };
  function recordFor(p) {
    const record=$('[data-record]');
    const current=++readVersion;
    record.textContent=me?'Loading record…':'Sign in from the play lobby to save your record.';
    if (me) rpc('academy_coach_record',{p_player:me,p_persona:p.id}).then(row=>{
      if (current!==readVersion || !active()) return;
      const recent=row.recent.slice(0,5).map(g=>g.outcome).join('  ·  ');
      record.textContent=`${row.wins} wins · ${row.draws} draws · ${row.losses} losses`+
        (recent?'  /  Latest first  '+recent:'');
    }).catch(()=>{if (current===readVersion) record.textContent='Record unavailable. You can still practice.';});
  }
  const sideChoice = () => $('input[name="side7"]:checked').value;
  function preview() {
    board.set(new Chess(),false,sideChoice()==='b');
    $('.squares7').inert=true;
  }
  $('.settings7').onchange=preview;
  function setup(initial=false) {
    stop();
    $('[data-match]').hidden=true;
    $('[data-setup]').hidden=false;
    preview();
    recordFor(profile);
    $(initial?'#coach7-title':'input:checked').focus({preventScroll:true});
  }
  function start() {
    if (!active()) return;
    stop();
    const side=sideChoice(),elo=0;
    round={game:new Chess(),history:[],side,elo,id:crypto.randomUUID(),done:false};
    $('[data-match]').hidden=false;
    $('[data-setup]').hidden=true;
    $('.squares7').inert=false;
    $('[data-side]').textContent=side==='w'?'You play White':'You play Black';
    $('[data-log]').replaceChildren();
    $('[data-saved]').textContent='';
    $('[data-again]').hidden=$('[data-retry]').hidden=true;
    $('[data-resign]').hidden=false;
    $('[data-exit]').textContent='End practice';
    turn();
    $('.squares7 [tabindex="0"]')?.focus({preventScroll:true});
  }
  function commit(uci) {
    const {game,history}=round;
    const fen=game.fen();
    const move=game.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]});
    history.push(fen);
    const log=$('[data-log]');
    if (move.color==='w') {
      const row=document.createElement('div');
      const number=document.createElement('span');
      number.textContent=String((history.length+1)/2);
      row.append(number);
      log.append(row);
    }
    const cell=document.createElement('span');
    cell.textContent=move.san;
    log.lastElementChild.append(cell);
    log.scrollTop=log.scrollHeight;
    turn();
  }
  function human(uci) {
    if (valid(version) && round.game.turn()===round.side) commit(uci);
  }
  function turn() {
    const {game,side,history}=round;
    const mine=game.turn()===side;
    board.set(game,mine,side==='b');
    $('[data-resign]').disabled=history.length===0;
    if (game.isGameOver()) return finish(game.isCheckmate()?'checkmate':'draw');
    $('[data-turn]').textContent=(game.inCheck()?'Check · ':'')+(mine?'Your move':profile.name+' is thinking…');
    if (!mine) void reply(++version);
  }
  async function reply(ticket) {
    $('[data-retry]').hidden=true;
    board.set(round.game,false,round.side==='b');
    try {
      if (!round.ready) {
        await init();
        if (!valid(ticket)) return;
        round.ready=true;
      }
      const result=await analyzePosition(round.game.fen(), {historyFens: round.history, depth:20, movetime:850, useBook:true});
      if (!valid(ticket)) return;
      if (!result.bestMove) throw Error('No move');

      if (valid(ticket)) commit(result.bestMove);
    } catch {
      if (!valid(ticket)) return;
      $('[data-turn]').textContent='Crownforge unavailable. Your position is safe.';
      round.ready=false;
      $('[data-retry]').hidden=false;
    }
  }
  function finish(reason) {
    if (!round || round.done) return;
    round.done=true;
    version++;
    terminate();
    const {game,side,id,elo}=round;
    board.set(game,false,side==='b');
    const loser=reason==='resignation'?side:game.turn();
    const result=reason==='draw'?'1/2-1/2':loser==='w'?'0-1':'1-0';
    $('[data-turn]').textContent=reason==='draw'?'Draw':(loser===side?'You lost':'You won')+' · '+reason;
    $('[data-exit]').textContent='New game';
    $('[data-again]').hidden=false;
    $('[data-resign]').hidden=$('[data-retry]').hidden=true;
    if (!me || !active()) return;
    const saved=$('[data-saved]');
    const persona=profile.name;
    const body={p_player:me,p_game:id,p_persona:profile.id,p_elo:elo,p_side:side,
      p_result:result,p_moves:game.history({verbose:true}).map(m=>m.lan),p_reason:reason};
    async function save() {
      if (!active() || round?.id!==id) return;
      saved.textContent='Saving…';
      try {
        await rpc('academy_save_coach_game',body);
        if (owner()===me && (globalThis.academyViews??document).getElementById('engineContribution')?.checked) {
          const batch={gameId:id, persona, color:side==='w'?'b':'w',
            history:game.history({verbose:true}), result, engineId:GMA};
          import('./telemetry.js').then(m=>m.coachCompleted(batch)).catch(()=>{});
        }
        if (round?.id===id) saved.textContent='Practice saved · Your multiplayer rating is unchanged.';
      } catch {
        if (round?.id!==id) return;
        saved.textContent='Save unconfirmed. ';
        const retry=document.createElement('button');
        retry.textContent='Retry save';
        retry.onclick=save;
        saved.append(retry);
      }
    }
    void save();
  }
  $('[data-start]').onclick=$('[data-again]').onclick=start;
  $('[data-exit]').onclick=()=>setup();
  $('[data-retry]').onclick=()=>void reply(++version);
  $('[data-resign]').onclick=()=>finish('resignation');
  setup(true);
  window.scrollTo({top:0,behavior:'instant'});
}

const trigger = document.getElementById('coach7-open');
if (trigger) {
  trigger.onclick=()=>openCoaches();
  const clocks=document.getElementById('clocks');
  if (clocks) new MutationObserver(()=>{trigger.hidden=clocks.hidden;}).observe(clocks,{attributes:true,attributeFilter:['hidden']});
  const followPracticeLink = () => { if (practiceLink() && !globalThis.quickLeaving) openCoaches(); };
  window.addEventListener('hashchange',followPracticeLink);
  followPracticeLink();
}
