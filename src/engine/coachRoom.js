import { Chess } from '../../assets/chess.mjs';
import { Board } from '../../quick/coachBoard.js';
import { GMA, getAvailableBots, getBotMove, cancelBot } from './engineAdapter.js';

const paths = {Beginner:'/beginner-chess-lessons/',Intermediate:'/intermediate-chess-training/',Advanced:'/advanced-chess-strategy/'};
const profiles = getAvailableBots();
const safety = () => globalThis.inMatch || document.getElementById('clocks')?.hidden === true;
const player = () => globalThis.academyLocalProfile;
const owner = () => player() && player() !== 'guest' ? player() : null;
const pause = ms => new Promise(resolve => setTimeout(resolve, Math.max(0, ms)));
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
      <h2 id="coach7-title">Choose a coach</h2></div>
      <button data-close aria-label="Close coaching room">×</button></header>
    <section data-setup>
      <div data-list role="group" aria-label="Coaches"></div>
      <p data-focus></p>
      <div class="settings7">
        <label>Target Elo <input type="number" min="600" max="2500" step="1" inputmode="numeric" required></label>
        <label>Play as <select><option value="w">White</option><option value="b">Black</option></select></label>
        <button data-start class="gold7">Play coach</button>
      </div>
      <p data-note>Ratings are training targets. Choose 600–2500 or play GM Boss at full strength.</p>
      <a data-path></a>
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
  const field = $('input');
  const promo = $('dialog');
  const life = new AbortController();
  const board = new Board($('.squares7'),$('[data-announce]'),promo,human,life.signal);
  let profile, round, version=0, readVersion=0;
  const active = () => dialog.open && !blocked() && (!me || me===owner());
  const valid = ticket => ticket===version && active() && round && !round.done;
  const watch=setInterval(()=>{if (!active()) dialog.close();},500);
  function stop() {
    version++;
    if (round) cancelBot();
    board.clearDrag();
    board.allowed=false;
    if (promo.open) promo.close('cancel');
    round=null;
  }
  dialog.onclose=()=>{ stop();clearInterval(watch);life.abort();dialog.remove(); };
  $('[data-close]').onclick=()=>dialog.close();
  function select(p) {
    profile=p;
    for (const b of $('[data-list]').children) b.setAttribute('aria-pressed',String(b.dataset.coach===p.id));
    field.value=p.defaultElo;
    field.disabled=p.id==='boss';
    $('[data-focus]').textContent=p.focus;
    $('[data-path]').textContent=p.path+' learning path ↗';
    $('[data-path]').href=paths[p.path];
    const record=$('[data-record]');
    const current=++readVersion;
    record.textContent=me?'Loading record…':'Sign in from the play lobby to save your record.';
    if (me) rpc('academy_coach_record',{p_player:me,p_persona:p.id}).then(row=>{
      if (current!==readVersion || !active()) return;
      const recent=row.recent.slice(0,5).map(g=>g.outcome+' '+g.elo).join('  ·  ');
      record.textContent=`${row.wins} wins · ${row.draws} draws · ${row.losses} losses`+
        (recent?'  /  Latest first  '+recent:'');
    }).catch(()=>{if (current===readVersion) record.textContent='Record unavailable. You can still practice.';});
  }
  for (const p of profiles) {
    const b=document.createElement('button');
    b.dataset.coach=p.id;
    const rating=p.id==='boss'?'2900+':p.minElo+'–'+p.maxElo;
    for (const [tag,value] of [['strong',p.name],['b',rating],['span',p.style],['small',p.path]]) {
      const node=document.createElement(tag);
      node.textContent=value;
      b.append(node);
    }
    b.onclick=()=>select(p);
    $('[data-list]').append(b);
  }
  function setup() {
    stop();
    $('[data-match]').hidden=true;
    $('[data-setup]').hidden=false;
    $('#coach7-title').textContent='Choose a coach';
    select(profile);
    $('[aria-pressed="true"]').focus();
  }
  function start() {
    if (!active() || !field.reportValidity()) return;
    stop();
    const side=$('select').value,elo=Number(field.value);
    round={game:new Chess(),history:[],side,elo,id:crypto.randomUUID(),done:false};
    $('[data-match]').hidden=false;
    $('[data-setup]').hidden=true;
    $('#coach7-title').textContent=profile.name+' · '+(profile.id==='boss'?'Full':elo);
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
    const started=performance.now();
    try {
      const result=await getBotMove(round.game.fen(),round.history,profile.id,round.elo);
      if (!valid(ticket)) return;
      if (!result.bestMove) throw Error('No move');
      await pause(result.simulatedThinkMs-(performance.now()-started));
      if (valid(ticket)) commit(result.bestMove);
    } catch {
      if (!valid(ticket)) return;
      $('[data-turn]').textContent='Coach unavailable. Your position is safe.';
      $('[data-retry]').hidden=false;
    }
  }
  function finish(reason) {
    if (!round || round.done) return;
    round.done=true;
    version++;
    cancelBot();
    const {game,side,id,elo}=round;
    board.set(game,false,side==='b');
    const loser=reason==='resignation'?side:game.turn();
    const result=reason==='draw'?'1/2-1/2':loser==='w'?'0-1':'1-0';
    $('[data-turn]').textContent=reason==='draw'?'Draw':(loser===side?'You lost':'You won')+' · '+reason;
    $('[data-exit]').textContent='Choose coach';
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
  select(profiles.find(p=>p.id===location.hash.slice(8))??profiles[0]);
}

const trigger = document.getElementById('coach7-open');
if (trigger) {
  trigger.onclick=()=>openCoaches();
  const clocks=document.getElementById('clocks');
  if (clocks) new MutationObserver(()=>{trigger.hidden=clocks.hidden;}).observe(clocks,{attributes:true,attributeFilter:['hidden']});
  if (location.hash.startsWith('#coaches') && !globalThis.quickLeaving) openCoaches();
}
