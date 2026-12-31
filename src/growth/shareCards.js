import { track } from './funnelTracker.js';
import { project, publishable } from '../../config.js?v=warm1';

const slugPattern = /^[A-Za-z0-9_-]{22}$/;
async function rpc(name,args,token) {
  const response = await fetch(project + '/rest/v1/rpc/' + name,{
    method:'POST',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
    signal:AbortSignal.timeout(15000),
    headers:{apikey:publishable,'Content-Type':'application/json',...(token ? {Authorization:'Bearer ' + token} : {})},
    body:JSON.stringify(args)
  });
  if (!response.ok) throw Error(response.status === 401 || response.status === 403 ? 'Sign in to publish this review.' : 'Sharing is unavailable. Please retry.');
  return response.json();
}
export async function memberToken() {
  if (window.supportSession291) return (await window.supportSession291())?.token;
  try {
    const marker = sessionStorage.getItem('gm-device-id108');
    const device = JSON.parse(localStorage.getItem('gm-device-session108'));
    if (marker && marker !== device?.id) return;
    const session = marker ? device : JSON.parse(sessionStorage.getItem('gm-auth-tab-v1')) || device;
    if (!session?.user?.id || session.user.is_anonymous || session.expires_at < Date.now()/1000+5) return;
    return session.access_token;
  } catch { return; }
}

export async function publishReview(snapshot,token) {
  if (!token) throw Error('Sign in to publish this review.');
  const slug = await rpc('publish_review',{p_pgn:snapshot.pgn,p_fen:snapshot.turning_point_fen,
    p_summary:snapshot.summary_json,p_engine:snapshot.engine_version},token);
  if (!slugPattern.test(slug)) throw Error('Publication could not be confirmed.');
  return 'https://gmacademy.app/game-review/?id=' + slug;
}

export function shareButton(host,snapshot) {
  host.innerHTML = `<small>Anyone with the link can view the moves and notes. Names and comments are removed.</small>
    <button type="button">Share Review Link</button><p role="status"></p>
    <a hidden href="/?account=1&amp;next=gameReview">Sign in to share</a>
    <input hidden readonly aria-label="Public review link">`;
  const button = host.querySelector('button'), status = host.querySelector('p'), url = host.querySelector('input');
  let link;
  button.onclick = async () => {
    track('share_clicked');
    button.disabled = true;
    try {
      if (!link) {
        status.textContent = 'Creating link…';
        const token = await memberToken();
        if (!token) host.querySelector('a').hidden = false;
        link = await publishReview(snapshot,token);
        url.value = link; url.hidden = false;
      }
      try { await navigator.clipboard.writeText(link); status.textContent = 'Review link copied.'; }
      catch { url.select(); status.textContent = 'Copy the selected link.'; }
      button.textContent = 'Copy Review Link';
    } catch (error) {
      status.textContent = error.message || 'Could not publish. Please retry.';
    } finally { button.disabled = false; }
  };
}

export async function readReview(slug) {
  if (!slugPattern.test(slug)) throw Error('Invalid review link.');
  const snapshot = await rpc('get_public_review',{p_slug:slug});
  if (!snapshot || snapshot.slug !== slug) throw Error('Review unavailable.');
  return snapshot;
}

// Daily positions rotate in UTC. Day one is the launch date of Daily Comeback.
export function dailyCard(challenge, moves, today = new Date().toISOString().slice(0,10)) {
  if (!challenge.is_daily || challenge.daily_date !== today || !Number.isInteger(challenge.eval_cp)) return null;
  const day = Math.floor((Date.parse(today+'T00:00:00Z') - Date.UTC(2026,11,31))/86400000) + 1;
  const count = moves.filter(m => m.color === challenge.player_color).length;
  const evaluation = challenge.eval_cp <= -90000 ? 'a mating threat' : (challenge.eval_cp/100).toFixed(1);
  return 'GM Academy Daily Comeback ' + (day > 0 ? '#' + day : today) + ' ♟️\nSaved from ' + evaluation +
    ' in ' + count + (count === 1 ? ' move' : ' moves') + ' vs. Stockfish 19\nPlay today’s position: https://gmacademy.app/comeback/daily/';
}
