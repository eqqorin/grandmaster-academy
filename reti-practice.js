import { currentAccess } from './account.js?v=220';
import { rpc } from './gallery.js?v=123';
import { line, lesson, startAt, phase, result } from './reti-line.js';
import { practiceSnapshot } from './practice-history177.js';

export async function openReti(panel, signal) {
  const token = currentAccess();
  const active = () => token && currentAccess() === token && panel.isConnected &&
    !panel.hidden && !document.hidden && !window.inMatch && !signal.aborted;
  if (!active() || (await rpc('academy_admin_summary', {}, token))?.role !== 'admin' || !active())
    throw Error('Admin access required');

  const dialog = document.createElement('dialog');
  dialog.id = 'retiLab';
  dialog.setAttribute('aria-label', 'Réti practice');
  dialog.innerHTML = `<style>
  #retiLab{background:#141413;color:#faf6ed;border:1px solid #786138;border-radius:18px;padding:16px;
    width:min(920px,96vw);max-height:94dvh;box-sizing:border-box;overflow:auto;font:16px/1.4 system-ui}
  #retiLab::backdrop{background:#000c}
  #retiLab header,#retiLab nav,#retiLab footer{position:static;display:flex;gap:8px;flex-wrap:wrap;align-items:center;
    background:none;margin:0 0 12px;padding:0;width:auto;height:auto}
  #retiLab strong{margin-right:auto;color:#f1ce83;font-size:20px}
  #retiLab button,#retiLab select{border:1px solid #625237;background:#24231f;color:inherit;border-radius:9px;
    padding:8px;min-height:40px;width:auto;font:inherit;cursor:pointer}
  #retiLab button:disabled{opacity:.5;cursor:default}
  #retiLab button:focus-visible{outline:3px solid #ffbe43;z-index:1}
  #retiLab .gold{background:#eac579;color:#16130e;font-weight:bold}
  #retiLab .layout{display:grid;grid-template-columns:minmax(0,1fr) minmax(245px,34%);gap:18px}
  #retiLab .frame{position:relative;width:min(100%,65dvh);align-self:start;margin:auto}
  #retiBoard{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));grid-template-rows:repeat(8,minmax(0,1fr));width:100%;aspect-ratio:1}
  #retiLab #retiBoard button{display:grid;place-items:center;position:relative;background:#e9d8b5;color:#15110b;
    padding:0;border:none;border-radius:0;min-width:0;min-height:0;font:clamp(18px,5vmin,40px)/1 "Segoe UI Symbol",serif}
  #retiLab #retiBoard .dark{background:#aa8156}
  #retiLab #retiBoard .selected,#retiLab #retiBoard .hint{box-shadow:inset 0 0 0 4px #ffb000}
  #retiLab p{margin:8px 0 14px;color:inherit;font:inherit}
  #retiLab output{display:block;max-height:6em;overflow:auto;color:#ccc3af;font-size:14px}
  #retiLab [hidden]{display:none!important}
  @media(max-width:700px){#retiLab{padding:10px}#retiLab .layout{grid-template-columns:1fr;gap:10px}}
  </style>
  <header><strong>Réti practice</strong><button data-close>Close</button></header>
  <nav aria-label="New practice game">
    <select aria-label="Your side"><option value="w">Play White</option><option value="b">Play Black</option></select>
    <select aria-label="Starting point"><option value="0">Opening</option><option value="18">Middlegame</option><option value="48">Rook endgame</option></select>
    <button class="gold" data-start>Start over</button>
  </nav>
  <div class="layout"><div class="frame"><div id="retiBoard" aria-label="Chessboard"></div></div>
    <div><strong role="status"></strong><p data-idea></p>
      <div data-promote hidden>Promote to <button value="q">Queen</button> <button value="r">Rook</button>
        <button value="b">Bishop</button> <button value="n">Knight</button></div>
      <footer><button data-hint>Hint</button><button data-undo>Undo turn</button><button data-retry hidden>Retry reply</button></footer>
      <output aria-label="Moves"></output>
      <p><small>Unrated · Follow the example or choose any legal move to play freely against the practice bot. Closing this window, switching tabs or changing sides resets practice.</small></p>
    </div>
  </div>`;
  const find = s => dialog.querySelector(s);
  const board = find('#retiBoard'), status = find('[role=status]'), idea = find('[data-idea]');
  const [color, stage] = dialog.querySelectorAll('select');
  const promote = find('[data-promote]'), hint = find('[data-hint]'), undo = find('[data-undo]');
  const retry = find('[data-retry]'), moves = find('output');
  let game, side, floor, selected, pending, marked, job, worker, timer;
  const valid = () => active() && dialog.open;
  function cancel() {
    job?.abort();
    clearTimeout(timer);
    worker?.terminate();
    worker = null;
    job = new AbortController();
    retry.hidden = true;
    pending = selected = marked = null;
  }
  function close() {
    cancel();
    window.ground233?.(board, null);
    dialog.close();
    dialog.remove();
    signal.removeEventListener('abort', close);
  }
  signal.addEventListener('abort', close, {once:true});
  dialog.oncancel = e => { e.preventDefault(); close(); };
  dialog.onclose = () => { if (dialog.isConnected) close(); };
  find('[data-close]').onclick = close;
  document.body.append(dialog);
  dialog.showModal();

  function start() {
    cancel();
    side = color.value;
    floor = Number(stage.value);
    game = startAt(floor);
    if (side === 'b') game.move(line[floor++]);
    draw();
  }
  color.onchange = stage.onchange = find('[data-start]').onclick = start;
  undo.onclick = () => {
    if (!valid() || game.history().length <= floor) return;
    cancel();
    do { game.undo(); } while (game.turn() !== side && game.history().length > floor);
    draw();
  };
  function play(move) {
    if (!valid()) return close();
    cancel();
    game.move(move);
    draw();
    if (!game.isGameOver() && game.turn() !== side) timer = setTimeout(reply, 400);
  }
  function reply() {
    if (!valid()) return close();
    retry.hidden = true;
    const book = lesson(game);
    if (book) return play(book.san);
    const task = job.signal;
    function fail() {
      if (task.aborted) return;
      cancel();
      status.textContent = 'Reply unavailable';
      idea.textContent = 'Reconnect and retry, or undo your turn.';
      retry.hidden = false;
    }
    try {
      worker = new Worker('./practice-bot139.js?v=177', {type:'module'});
      worker.onerror = worker.onmessageerror = fail;
      worker.onmessage = ({data}) => {
        if (task.aborted) return;
        if (!game.moves({verbose:true}).some(m => m.lan === data)) return fail();
        play(data);
      };
      const fen = game.fen();
      worker.postMessage({fen, style:'guardian', snapshot:practiceSnapshot(fen, game.history({verbose:true}))});
      timer = setTimeout(fail, 12000);
    } catch { fail(); }
  }
  retry.onclick = reply;
  function square(to) {
    if (!valid()) return close();
    if (pending || game.isGameOver() || game.turn() !== side) return;
    if (selected) {
      const move = game.moves({square:selected, verbose:true}).find(m => m.to === to);
      if (move?.promotion) {
        cancel();
        selected = move.from;
        pending = {from:selected, to};
        draw();
        promote.querySelector('button').focus();
        return;
      }
      if (move) return play(move.san);
    }
    selected = selected !== to && game.get(to)?.color === side ? to : null;
    paint();
  }
  promote.onclick = e => {
    if (pending && ['q','r','b','n'].includes(e.target.value)) play({...pending,promotion:e.target.value});
  };
  function paint() {
    const locked = !!pending || game.isGameOver() || game.turn() !== side;
    for (const cell of board.children) {
      const key = cell.dataset.square, piece = game.get(key);
      cell.classList.toggle('selected', selected === key);
      cell.classList.toggle('hint', !!marked?.includes(key));
      cell.textContent = piece ? '♔♕♖♗♘♙♚♛♜♝♞♟'['kqrbnp'.indexOf(piece.type)+(piece.color==='b'?6:0)] : '';
      cell.setAttribute('aria-label', key+' '+(cell.textContent || 'empty'));
      cell.disabled = locked;
    }
    window.ground233?.(board, game, side === 'b', game.history({verbose:true}).at(-1),
      {locked, selected, hint:marked});
  }
  function draw() {
    if (!valid()) return close();
    const over = result(game), book = lesson(game), mine = game.turn() === side;
    const history = game.history();
    status.textContent = over || phase(game)+' · '+(mine ? game.isCheck() ? 'In check' : 'Your turn' : 'Bot thinking…');
    idea.textContent = over ? 'Undo to try another finish or start over.' : pending ? 'Choose a promotion piece.' :
      !mine ? 'Watch what changes after the reply.' : book?.idea || (game.isCheck() ? 'Get out of check by moving, blocking or capturing.' :
      phase(game)==='Endgame' ? 'Look for passed pawns on both sides. Bring your king closer and count the moves to promotion.' :
      side==='w' ? 'Free play · Check what Black threatens, then look for a safe pawn break to open your bishops.' :
      'Free play · Check what White threatens before advancing a central pawn. Watch the long diagonals.');
    hint.disabled = !!over || !mine || !!pending;
    undo.disabled = history.length <= floor;
    promote.hidden = !pending;
    moves.textContent = history.map((m,i) => (i%2 ? '' : (i/2+1)+'. ')+m).join(' ');
    moves.scrollTop = moves.scrollHeight;
    if (board.dataset.side !== side) {
      board.dataset.side = side;
      board.replaceChildren();
      for (let i=0;i<64;i++) {
        const n = side==='w' ? i : 63-i;
        const cell = document.createElement('button');
        cell.dataset.square = 'abcdefgh'[n%8]+(8-Math.floor(n/8));
        if ((n%8+Math.floor(n/8))%2) cell.className='dark';
        cell.onclick = () => square(cell.dataset.square);
        board.append(cell);
      }
    }
    paint();
  }
  hint.onclick = async () => {
    if (!valid() || hint.disabled) return;
    const task = job.signal, book = lesson(game);
    hint.disabled = true;
    try {
      let choice = book?.san;
      if (!choice) {
        idea.textContent = 'Checking with Stockfish…';
        const {analyze} = await import('./engine140.js');
        if (task.aborted || !valid()) return;
        choice = (await analyze(game.fen(),{depth:10,signal:task})).pv[0];
      }
      if (task.aborted || !valid()) return;
      const move = game.moves({verbose:true}).find(m => m.san===choice || m.lan===choice);
      marked = [move.from,move.to];
      idea.textContent = move.san+' · '+move.from+' → '+move.to+'. '+(book?.idea || 'Stockfish suggestion. Check the opponent’s reply before playing it.');
      paint();
    } catch {
      if (!task.aborted) idea.textContent = 'Hint unavailable. You can still play or retry.';
    } finally {
      if (!task.aborted) hint.disabled = !!pending;
    }
  };
  start();
}
