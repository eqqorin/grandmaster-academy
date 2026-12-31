import { track } from './funnelTracker.js';
import { shareButton } from './shareCards.js';
import { Chess } from '../../assets/chess.mjs';
import { terminate } from '../engine/engineAdapter.js';
import { parseGame, analyze } from './analysis.js';
import { board, practice, readyBoard } from './board.js';

const color = side => side === 'w' ? 'White' : 'Black';

export function showReview(host, snapshot, moves) {
  const {points,side,coach} = snapshot.summary_json;
  host.innerHTML = `<div class="growth-report"><div class="growth-frame"></div><div class="growth-copy">
    <small></small><h3>Turning points</h3><div class="growth-controls"></div>
    <p role="status"></p><p class="growth-note"></p>
    <div class="growth-controls"><button type="button">← Previous</button><button type="button">Next →</button></div>
    <div class="growth-share"></div></div></div>`;
  const surface = board(host.querySelector('.growth-frame'),side);
  const [tabs,nav] = host.querySelectorAll('.growth-controls');
  const [prev,next] = nav.children;
  host.querySelector('small').textContent = snapshot.engine_version + ' · ' + coach;
  let index;
  function go(ply) {
    index = ply;
    const move = moves[ply], last = moves[ply-1];
    surface.show(new Chess(move?.before ?? last.after),last);
    const point = points.find(p => p.ply === ply);
    [...tabs.children].forEach((button,i) => button.setAttribute('aria-pressed',String(points[i] === point)));
    host.querySelector('[role=status]').textContent = move ? color(move.color) + ' to play · ' + (ply+1) + ' of ' + moves.length : 'Final position';
    host.querySelector('.growth-note').textContent = point?.note || (last ? 'Played ' + last.san : 'Starting position');
    prev.disabled = !ply; next.disabled = ply === moves.length;
  }
  for (const point of points) {
    const m = moves[point.ply], button = document.createElement('button');
    button.type = 'button'; button.textContent = m.before.split(' ')[5] + (m.color === 'w' ? '. ' : '… ') + m.san;
    button.onclick = () => go(point.ply);
    tabs.append(button);
  }
  prev.onclick = () => go(index-1); next.onclick = () => go(index+1);
  go(points[0].ply);
  return () => surface.destroy();
}

export async function openGame({pgn,side}, comeback) {
  if (window.inMatch || document.querySelector('.growth-dialog[open]')) return;
  const dialog = document.createElement('dialog');
  dialog.className = 'growth-dialog growth';
  dialog.setAttribute('aria-label',comeback ? 'Comeback Challenge' : 'Game Review');
  dialog.innerHTML = `<div class="growth-controls"><h2></h2><button type="button">Close</button></div>
    <div class="growth-stage"><p role="status">Reading game…</p><progress></progress></div>`;
  dialog.querySelector('h2').textContent = comeback ? 'Comeback Challenge' : 'Game Review';
  const stage = dialog.querySelector('.growth-stage'), task = new AbortController();
  const {signal} = task;
  let dispose;
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.onclose = () => { task.abort(); dispose?.(); terminate(); dialog.remove(); };
  window.addEventListener('liveStart',()=>dialog.close(),{signal});
  window.addEventListener('pagehide',()=>dialog.close(),{signal});
  document.body.append(dialog);
  dialog.showModal();
  try {
    const game = parseGame(pgn);
    const loser = game.result === '1-0' ? 'b' : game.result === '0-1' ? 'w' : null;
    if (comeback && !side && !loser) throw Error('Choose a decisive game with a 1-0 or 0-1 result.');
    side ||= loser || game.moves[0].color;
    await readyBoard();
    const snapshot = await analyze(game,side,(n,total) => {
      stage.querySelector('progress').max = total;
      stage.querySelector('progress').value = n;
      stage.querySelector('p').textContent = 'Reviewing move ' + n + ' of ' + total + ' with GM Academy…';
    },signal);
    if (comeback) {
      dispose = practice(stage,snapshot.turning_point_fen,{bot:'GM Academy',onSave:()=>track('comeback_won'),goal:'Play ' + color(side) + ' against GM Academy. Draw or win to save the game.'});
    } else {
      dispose = showReview(stage,snapshot,game.moves);
      track('review_completed');
      const share = stage.querySelector('.growth-share');
      shareButton(share,snapshot);
      const enhance = document.createElement('button');
      enhance.type = 'button'; enhance.textContent = 'Add AI Coach prompts';
      const explain = document.createElement('small');
      explain.textContent = 'Optional for members. Only move pairs go to the AI service.';
      share.before(enhance,explain);
      enhance.onclick = async () => {
        enhance.disabled = share.hidden = true;
        explain.textContent = 'Choosing prompts…';
        try {
          const {coachNotes} = await import('./coach.js');
          const coached = await coachNotes(snapshot,game.moves,signal);
          if (signal.aborted) return;
          dispose();
          dispose = showReview(stage,coached,game.moves);
          shareButton(stage.querySelector('.growth-share'),coached);
        } catch {
          enhance.disabled = share.hidden = false;
          explain.textContent = 'AI Coach unavailable. Sign in or retry later. Local notes are ready.';
        }
      };
    }
  } catch (error) {
    if (!signal.aborted) stage.textContent = error.message || 'Game unavailable. Try again.';
  }
}
