// Only public, finished standard games. No credentials, proxies or saved usernames.
const CHESS = 'https://api.chess.com/pub/player/';
const LICHESS = 'https://lichess.org/api/games/user/';
const draws = new Set(['agreed','repetition','stalemate','insufficient','50move','timevsinsufficient','threecheckdraw','draw']);
const usernamePattern = /^[a-z0-9_-]{2,30}$/i;

function clock(seconds, bonus = 0) {
  if (!Number.isFinite(seconds) || seconds < 0) return 'Untimed';
  return (seconds % 60 ? seconds + 's' : seconds / 60) + '+' + bonus;
}
function control(game) {
  if (game.clock) return clock(game.clock.initial, game.clock.increment);
  if (game.daysPerTurn) return game.daysPerTurn + ' d/move';
  const value = game.time_control || '';
  const daily = /^1\/(\d+)$/.exec(value);
  if (daily) return Number(daily[1]) / 86400 + ' d/move';
  const timed = /^(\d+)(?:\+(\d+))?$/.exec(value);
  return timed ? clock(+timed[1], Number(timed[2] || 0)) : 'Untimed';
}
function normalize(game, name, lichess) {
  if (!game || typeof game.pgn !== 'string' || !game.pgn.trim() || game.pgn.length > 65536) return;
  const players = lichess ? game.players : game;
  const playerName = p => p?.user?.name || p?.user?.id || p?.username;
  const side = ['white','black'].find(color => playerName(players?.[color])?.toLowerCase() === name);
  if (!side) return;
  const me = players[side], other = players[side === 'white' ? 'black' : 'white'];
  if (!other) return;
  let result;
  if (lichess) {
    if (game.variant !== 'standard' || ['created','started','aborted','noStart','unknownFinish'].includes(game.status)) return;
    if (['white','black'].includes(game.winner)) result = game.winner === side ? 'Win' : 'Loss';
    else if (['draw','stalemate','timeout','outoftime'].includes(game.status)) result = 'Draw';
  } else {
    if (game.rules !== 'chess') return;
    if (me.result === 'win') result = 'Win';
    else if (other.result === 'win') result = 'Loss';
    else if (draws.has(me.result)) result = 'Draw';
  }
  if (!result) return;
  return {pgn: game.pgn, side: side[0], opponent: playerName(other) || (other.aiLevel ? 'Computer' : 'Guest'),
    rating: other.rating ?? '—', time: control(game), result, timestamp: Number(game.lastMoveAt || game.end_time || game.createdAt || 0)};
}

export async function publicGames(source, username, {signal, request = fetch} = {}) {
  const name = username.trim().toLowerCase();
  if (!usernamePattern.test(name)) throw Error('Enter a username without a link or @ sign.');
  if (!['chess','lichess'].includes(source)) throw Error('Select a chess site.');
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (signal?.aborted) throw new DOMException('Canceled','AbortError');
  signal?.addEventListener('abort', abort, {once:true});
  const timer = setTimeout(abort, 30000);
  const results = [], seen = new Set();
  function add(games, lichess) {
    if (!Array.isArray(games)) throw new SyntaxError();
    for (const game of games) {
      const row = normalize(game, name, lichess);
      if (!row) continue;
      const key = game.uuid || game.id || game.url || row.pgn;
      if (!seen.has(key)) { seen.add(key); results.push(row); }
    }
  }
  async function read(url, ndjson = false) {
    const response = await request(url, {signal:controller.signal, credentials:'omit', referrerPolicy:'no-referrer',
      headers:{Accept:ndjson ? 'application/x-ndjson' : 'application/json'}});
    if (response.status === 404) throw Error('Player not found. Check the username and site.');
    if (response.status === 429) throw Error('Too many requests. Wait a minute and try again.');
    if (!response.ok) throw Error('The game archive is unavailable. Try again or paste PGN.');
    return ndjson ? (await response.text()).split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line)) : response.json();
  }
  try {
    if (source === 'lichess') {
      add(await read(LICHESS + name + '?max=10&pgnInJson=true&finished=true&ongoing=false&perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence', true), true);
    } else {
      const root = CHESS + name + '/games/';
      const {archives} = await read(root + 'archives');
      if (!Array.isArray(archives)) throw new SyntaxError();
      // Construct each request locally. Never follow arbitrary URLs in archive JSON.
      const months = archives.map(url => typeof url === 'string' && url.toLowerCase().startsWith(root)
        ? url.slice(root.length) : '').filter(month => /^\d{4}\/(0[1-9]|1[0-2])$/.test(month));
      for (const month of [...new Set(months)].sort().reverse()) {
        add((await read(root + month)).games, false);
        if (results.length >= 10) break;
      }
    }
    return results.sort((a,b) => b.timestamp - a.timestamp).slice(0,10);
  } catch (error) {
    if (signal?.aborted) throw new DOMException('Canceled','AbortError');
    if (controller.signal.aborted) throw Error('The archive took too long. Retry or paste PGN.');
    if (error instanceof TypeError || error instanceof SyntaxError) throw Error('Could not read the archive. Retry or paste PGN.');
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort',abort);
  }
}

export function mountImporter(host, isComeback, select) {
  host.innerHTML = `<form class="growth-search">
    <strong>Import from Chess.com / Lichess</strong>
    <select aria-label="Chess site"><option value="chess">Chess.com</option><option value="lichess">Lichess</option></select>
    <input aria-label="Chess username" placeholder="Username" required maxlength="30" autocomplete="off" autocapitalize="none" spellcheck="false">
    <button type="submit">Find games</button>
    <small role="status"></small><div class="growth-games"></div>
  </form>`;
  const [form,site,user,submit,status,list] = ['form','select','input','button','small','div'].map(s => host.querySelector(s));
  let active;
  function reset() {
    active?.abort(); active = null;
    list.replaceChildren(); status.textContent = ''; submit.disabled = false;
    form.removeAttribute('aria-busy');
  }
  user.oninput = site.onchange = reset;
  host.closest('dialog')?.addEventListener('close',reset);
  form.onsubmit = async event => {
    event.preventDefault();
    reset();
    const task = active = new AbortController();
    form.setAttribute('aria-busy','true'); submit.disabled = true;
    status.textContent = 'Finding recent games…';
    try {
      const games = await publicGames(site.value,user.value,{signal:task.signal});
      if (active !== task) return;
      const comeback = isComeback();
      status.textContent = games.length ? (comeback ? 'Choose a loss to replay or review another game.' : 'Most recent games first') : 'No finished standard games found. You can still paste PGN.';
      for (const game of games) {
        const retry = comeback && game.result === 'Loss';
        const row = document.createElement('button');
        row.type = 'button'; row.dataset.result = game.result;
        for (const label of [game.opponent + ' · ' + game.rating, game.time, game.result, retry ? 'Try Comeback' : 'Review Game']) {
          const span = document.createElement('span');
          span.textContent = label; row.append(span);
        }
        row.onclick = () => select(game, retry);
        list.append(row);
      }
    } catch (error) {
      if (active === task) status.textContent = error.message;
    } finally {
      if (active === task) { submit.disabled = false; form.removeAttribute('aria-busy'); }
    }
  };
  return reset;
}
