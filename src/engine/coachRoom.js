import { Chess } from '../../assets/chess.mjs';
import { Board } from '../../quick/coachBoard.js';
import { GMA, init, analyzePosition, terminate } from './engineAdapter.js?practice';

const profile = {name:'Crownforge', id:'crownforge'};
const safety = () => globalThis.inMatch || document.getElementById('clocks')?.hidden === true;
const player = () => globalThis.academyLocalProfile;
const owner = () => player() && player() !== 'guest' ? player() : null;
let room;

export function openCoaches({rpc,blocked=safety}={}) {
  if (blocked() || room?.open) return;
  const me = rpc ? owner() : null;
  const dialog = document.createElement('dialog');
  room = dialog;
  dialog.className='coach7';
  dialog.setAttribute('aria-labelledby','coach7-title');
  // Static markup only. Server results, moves and feedback use textContent.
  dialog.innerHTML = `
    <header><div><small>GM ACADEMY &nbsp; / &nbsp; UNRATED</small>
      <h2 id="coach7-title">Play Crownforge</h2></div>
      <button data-close aria-label="Close coaching room">×</button></header>
    <section data-setup>
      <p>Play an unrated game against GM Academy’s own chess engine. Choose your side and make the first move as White.</p>
      <div class="settings7">
        <label>Play as <select><option value="w">White</option><option value="b">Black</option></select></label>
        <button data-start class="gold7">Start game</button>
      </div>
      <p data-record role="status"></p>
    </section>
    <section data-match hidden>
      <p data-turn role="status"></p>
      <div class="squares7" role="grid" aria-label="Coach game"></div>
      <div class="sr7" role="status" data-announce></div>
      <p data-log></p>
      <div class="actions7"><button data-exit>End practice</button><button data-resign>Resign</button>
        <button data-retry hidden>Retry move</button><button data-again class="gold7" hidden>Play again</button></div>
      <p data-saved role="status"></p>
    </section>
    <dialog aria-label="Promote pawn"><form method="dialog">
      <button value="q">Queen</button><button value="r">Rook</button>
      <button value="b">Bishop</button><button value="n">Knight</button>
    </form></dialog>`;
  document.body.append(dialog);
  const $ = s => dialog.querySelector(s);
  const promo = $('dialog');
  const life = new AbortController();
  const board = new Board($('.squares7'),$('[data-announce]'),promo,human,life.signal);
  let round, version=0, readVersion=0;
  const active = () => dialog.open && !blocked() && (!me || me===owner());
  const valid = ticket => ticket===version && active() && round && !round.done;
  const watch=setInterval(()=>{if (!active()) dialog.close();},500);
  function stop() {
    version++;
    if (round) terminate();
    board.clearDrag();
    board.allowed=false;
    if (promo.open) promo.close('cancel');
    round=null;
  }
  dialog.onclose=()=>{ stop();clearInterval(watch);life.abort();dialog.remove(); };
  $('[data-close]').onclick=()=>dialog.close();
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
  function setup() {
    stop();
    $('[data-match]').hidden=true;
    $('[data-setup]').hidden=false;
    $('#coach7-title').textContent='Play Crownforge';
    recordFor(profile);
    $("select").focus();
  }
  function start() {
    if (!active()) return;
    stop();
    const side=$('select').value,elo=0;
    round={game:new Chess(),history:[],side,elo,id:crypto.randomUUID(),done:false};
    $('[data-match]').hidden=false;
    $('[data-setup]').hidden=true;
    $('#coach7-title').textContent=profile.name;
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
    game.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]});
    history.push(fen);
    turn();
  }
  function human(uci) {
    if (valid(version) && round.game.turn()===round.side) commit(uci);
  }
  function turn() {
    const {game,side,history}=round;
    const mine=game.turn()===side;
    board.set(game,mine,side==='b');
    $('[data-log]').textContent=game.history().slice(-8).join('   ') || 'You play '+(side==='w'?'White':'Black');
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
  $('[data-exit]').onclick=setup;
  $('[data-retry]').onclick=()=>void reply(++version);
  $('[data-resign]').onclick=()=>finish('resignation');
  dialog.showModal();
  recordFor(profile);
}

const trigger = document.getElementById('coach7-open');
if (trigger) {
  trigger.onclick=()=>openCoaches();
  const clocks=document.getElementById('clocks');
  if (clocks) new MutationObserver(()=>{trigger.hidden=clocks.hidden;}).observe(clocks,{attributes:true,attributeFilter:['hidden']});
  if ((location.hash === '#crownforge' || location.hash.startsWith('#coaches')) && !globalThis.quickLeaving) openCoaches();
}
