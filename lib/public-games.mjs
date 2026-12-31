const blocked = new Map();
async function request(url, signal, accept='application/json') {
  const host = new URL(url).host;
  const wait = 'Request limit reached. Wait a minute before trying again.';
  if (blocked.get(host)>Date.now()) throw Error(wait);
  const res = await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',headers:{Accept:accept}});
  if (res.status===429) {
    blocked.set(host,Date.now()+Math.max(60,Number(res.headers.get('Retry-After'))||0)*1000);
    throw Error(wait);
  }
  if (res.status===404) throw Error('Player not found. Check the username and site.');
  if (!res.ok) throw Error('Game service unavailable. Try again or paste PGN.');
  return res;
}

export async function games(provider, username, signal) {
  const user = username.trim().toLowerCase();
  if (!/^[a-z0-9_-]{1,50}$/.test(user)) throw Error('Enter a username, without a profile link.');
  if (provider==='lichess') {
    const url='https://lichess.org/api/games/user/'+user+'?max=10&finished=true&ongoing=false&sort=dateDesc&perfType=ultraBullet,bullet,blitz,rapid,classical,correspondence&pgnInJson=true&clocks=false&evals=false&opening=false';
    const body=await (await request(url,signal,'application/x-ndjson')).text();
    return body.split(/\r?\n/).filter(line=>line.trim()).map(line=>JSON.parse(line))
      .filter(g=>g.variant==='standard' && g.pgn && g.status!=='started' && g.status!=='aborted')
      .slice(0,10).map(g=>({
        white:g.players.white.user?.name || 'Anonymous',black:g.players.black.user?.name || 'Anonymous',
        pgn:g.pgn,date:g.createdAt,result:g.winner==='white'?'1-0':g.winner==='black'?'0-1':'½-½'
      }));
  }
  if (provider!=='chess') throw Error('Choose a site.');
  const base='https://api.chess.com/pub/player/'+user+'/games/';
  const {archives}=await (await request(base+'archives',signal)).json();
  const results=[];
  // Reconstruct each URL on the fixed origin. Read older months only when necessary.
  const months=archives.map(a=>a.match(/\/(\d{4}\/\d{2})$/)?.[1]).filter(Boolean);
  for (const month of [...new Set(months)].sort().reverse()) {
    const data=await (await request(base+month,signal)).json();
    for (const g of data.games.sort((a,b)=>b.end_time-a.end_time)) {
      if (g.rules!=='chess'||!g.pgn||!g.end_time) continue;
      results.push({white:g.white.username,black:g.black.username,date:g.end_time*1000,pgn:g.pgn,
        result:g.white.result==='win'?'1-0':g.black.result==='win'?'0-1':'½-½'});
      if (results.length===10) return results;
    }
  }
  return results;
}
