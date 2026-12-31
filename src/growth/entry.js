import { track } from './funnelTracker.js';
import { mountImporter } from './gameImporter.js';

export function install(input, mode, side = () => undefined) {
  if (!input || input.dataset.growth) return;
  input.dataset.growth = 'true';
  const host = document.createElement('section');
  host.className = 'growth growth-import';
  input.before(host);
  const paste = document.createElement('button');
  paste.type = 'button';
  paste.textContent = 'Review with GM Academy';
  input.after(paste);
  paste.classList.add('growth-paste');
  async function launch(game,retry) {
    if (window.inMatch || input.disabled) return;
    input.value = game.pgn;
    input.dispatchEvent(new Event('input',{bubbles:true}));
    try {
      const {openGame} = await import('./review.js');
      if (!window.inMatch && input.isConnected && !input.disabled && (!modal || modal.open)) await openGame(game,retry);
    } catch { host.querySelector('small').textContent = 'Could not open the engine. Check your connection and retry.'; }
  }
  const reset = mountImporter(host, mode, (game,retry) => {
    if (window.inMatch || input.disabled) return;
    track('importer_used');
    return launch(game,retry);
  });
  const update = () => {
    reset();
    paste.textContent = mode() ? 'Try Comeback with GM Academy' : 'Review with GM Academy';
  };
  paste.onclick = () => launch({pgn:input.value,side:side()},mode());
  const modal = input.closest('dialog');
  if (modal) new MutationObserver(update).observe(modal,{attributes:true,attributeFilter:['open']});
  else if (input.id === 'reviewPGN') {
    window.addEventListener('visit',update);
    window.addEventListener('liveStart',reset);
  }
  update();
}

const input = document.querySelector('#notation');
if (input) install(input,() => document.querySelector('#reviewTitle').textContent.includes('Comeback'));
const publicInput = document.querySelector('#growth-pgn');
if (publicInput) {
  const params = new URLSearchParams(location.search);
  if (params.has('id')) {
    const host = document.querySelector('#growth-review');
    import('./sharedReview.js').then(m=>m.loadReview(host,params.get('id')))
      .catch(()=>{ host.textContent = 'Review unavailable. Please reload.'; });
  } else install(publicInput,() => false);
}
