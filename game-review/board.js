import '../pieces.js?v=234';
import {drills, position, examine} from './drills.mjs';

const by = id => document.getElementById(id);
let sampleVersion=0;
function clearSample(){
  sampleVersion++;
  by('sampleCoach').replaceChildren();
  by('sampleCoach').hidden=true;
}
async function sampleWhy(fen,played){
  const version=sampleVersion;
  try {
    const {analyzeMoveWithDiagnostics}=await import('../src/engine/engineAdapter.js');
    const d=await analyzeMoveWithDiagnostics(fen,played);
    const {reviewPanel}=await import('../src/coaching/reviewPanel.js');
    if(version===sampleVersion && d.evalSwingCp<=-50)reviewPanel(by('sampleCoach'),[d],0);
  } catch { /* Practice and its original explanations work offline. */ }
}
const cells = [], board = by('position'), status = by('response');
const white = 'White', black = 'Black';
const names = {p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
const square = (index, inverted) => {
  const i = inverted ? 63-index : index;
  return 'abcdefgh'[i%8] + (8-Math.floor(i/8));
};
let task, game, selected, targets, last, finished, focus, inverted, clock;
function say(message, success = false) {
  status.textContent = message;
  status.classList.toggle('right',success);
}
function setClock() {
  clearInterval(clock);
  by('timer').textContent = 'Start 90 seconds';
  by('elapsed').textContent = 'Optional · untimed by default';
  by('timer').disabled = false;
}
by('timer').onclick = () => {
  const end = performance.now() + 90000;
  by('timer').disabled = true;
  by('timer').textContent = 'Timing';
  const tick = () => {
    const left = Math.max(0, Math.ceil((end-performance.now())/1000));
    by('elapsed').textContent = left ? Math.floor(left/60) + ':' + String(left%60).padStart(2,'0') + ' remaining' : 'Time is up. Finish your line at your own pace.';
    if (!left) {
      clearInterval(clock);
      by('timer').disabled = false;
      by('timer').textContent = 'Restart timer';
    }
  };
  clock = setInterval(tick,250);
  tick();
};
function paint() {
  for (const [index,cell] of cells.entries()) {
    const name = square(index,inverted), p = game.get(name);
    const destination = targets.find(m => m.to === name);
    const label = p ? (p.color === 'w' ? white : black) + ' ' + names[p.type] : 'empty';
    cell.className = 'sq' + ((index+Math.floor(index/8))%2 ? ' dark' : '') +
      (selected === name ? ' chosen' : '') + (destination ? (p ? ' capture' : ' go') : '') +
      ([last?.from,last?.to].includes(name) ? ' played' : '');
    cell.dataset.square = name;
    cell.tabIndex = name === focus ? 0 : -1;
    cell.setAttribute('aria-label',name + ', ' + label + (destination ? ', legal destination' : ''));
    cell.setAttribute('aria-pressed',String(selected === name));
    const current = p ? p.color+p.type : '';
    if (cell.dataset.piece !== current) {
      cell.replaceChildren();
      cell.dataset.piece = current;
      if (p) cell.append(window.academyPiece('kqrbnp'.indexOf(p.type) + (p.color === 'b' ? 6 : 0)));
    }
  }
  for (const [id,labels] of [['files','abcdefgh'],['ranks','87654321']]) {
    const order = inverted ? [...labels].reverse() : [...labels];
    by(id).replaceChildren(...order.map(label => {
      const node = document.createElement('div');
      node.textContent = label;
      return node;
    }));
  }
}
function finish(result, show = false) {
  clearSample();
  const move = result.played;
  if (!result.success && !show) void sampleWhy(game.fen(),move.lan);
  selected = null;
  targets = [];
  if (result.success) {
    finished = true;
    last = move;
    game = result.game;
    focus = move.to;
    by('hint').disabled = by('reveal').disabled = true;
    by('next').hidden = !drills[task].next;
    by('rubric').hidden = task !== 'compare';
    if (task === 'compare') {
      clearInterval(clock);
      by('timer').disabled = true;
      by('timer').textContent = 'Finished';
      by('elapsed').textContent = 'Review your notes below.';
    }
    say((show ? 'Example · ' : 'Correct · ') + move.san + '. ' + result.feedback, true);
  } else {
    say(move.san + ' · ' + result.feedback + ' Try again from the original position.');
  }
  paint();
}
function choose(at) {
  if (finished) return;
  focus = at;
  const move = targets.find(m => m.to === at);
  if (move) return finish(examine(task,move.san));
  const p = game.get(at);
  if (selected === at || p?.color !== game.turn()) {
    say(selected === at ? 'Selection cleared.' : 'Choose one of your pieces, then a legal destination.');
    selected = null;
    targets = [];
  } else {
    selected = at;
    targets = game.moves({square:at, verbose:true});
    say(at + ' · ' + (targets.length ? 'Move to ' + targets.map(m => m.to).join(', ') + '.' : 'No legal moves from this square.'));
  }
  paint();
}
for (let i = 0; i < 64; i++) {
  const b = document.createElement('button');
  b.type = 'button';
  b.onclick = () => choose(b.dataset.square);
  b.onkeydown = e => {
    if (e.key === 'Escape') {
      if (selected) choose(selected);
      return;
    }
    const change = {ArrowLeft:-1,ArrowRight:1,ArrowUp:-8,ArrowDown:8}[e.key];
    if (!change) return;
    e.preventDefault();
    const target = i+change;
    if (!cells[target] || (Math.abs(change)===1 && Math.floor(i/8)!==Math.floor(target/8))) return;
    b.tabIndex = -1;
    cells[target].tabIndex = 0;
    focus = cells[target].dataset.square;
    cells[target].focus();
  };
  cells.push(b);
  board.append(b);
}
function start(id) {
  clearSample();
  task = Object.hasOwn(drills,id) ? id : 'attack';
  const drill = drills[task];
  game = position(task);
  selected = last = null;
  finished = false;
  targets = [];
  inverted = game.turn() === 'b';
  focus = inverted ? 'e7' : task === 'attack' ? 'h5' : task === 'compare' ? 'd5' : task === 'skewer' ? 'a1' : 'd1';
  by('side').textContent = (inverted ? black : white) + ' to move';
  by('question').textContent = drill.question;
  by('sequence').textContent = drill.caption;
  by('next').hidden = by('rubric').hidden = true;
  by('next').textContent = drill.next ? 'Next · '+drills[drill.next].label : '';
  by('thinking').hidden = task !== 'compare';
  by('hint').disabled = by('reveal').disabled = false;
  for (const b of document.querySelectorAll('[data-task]')) b.setAttribute('aria-pressed',String(b.dataset.task === task));
  setClock();
  say('Choose a piece, then its destination.');
  paint();
}
function openTask(id) {
  history.replaceState(null,'','#'+id);
  start(id);
  by('question').focus({preventScroll:true});
  by('exercise').scrollIntoView({block:'nearest'});
}
for (const button of document.querySelectorAll('[data-task]')) button.onclick = () => openTask(button.dataset.task);
by('next').onclick = () => openTask(drills[task].next);
by('reset').onclick = () => start(task);
by('hint').onclick = () => say(drills[task].hint);
by('reveal').onclick = () => {
  const example = {attack:'Bxf7#',defend:'g6',skewer:'Rd1+',loose:'Rxd8',compare:'Qxd6'};
  finish(examine(task,example[task]),true);
};
by('clear').onclick = () => { by('notes').value = ''; by('notes').focus(); };
window.addEventListener('hashchange',() => {
  if (Object.hasOwn(drills,location.hash.slice(1))) start(location.hash.slice(1));
});
window.addEventListener('pagehide',() => {
  setClock();
  by('notes').value = '';
});
start(location.hash.slice(1));
