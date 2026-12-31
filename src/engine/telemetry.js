import { Chess } from '../../assets/chess.mjs';

const outcomes = new Set(['1-0', '0-1', '1/2-1/2', '*']);
const version = /^gma-engine-v\d{1,2}\.\d{1,2}(?:-nnue|-smp-tb)?$/;
const cp = value => Number.isInteger(value) && Math.abs(value) <= 20000;
const depth = n => Number.isInteger(n) && n >= 1 && n <= 64;

export function quietPosition(fen) {
  if (typeof fen !== 'string' || fen.length > 120 || fen.split(' ').length !== 6) return;
  try {
    const game = new Chess(fen);
    const other = game.turn() === 'w' ? 'b' : 'w';
    if (game.isCheck() || game.isGameOver() ||
        game.isAttacked(game.findPiece({ type: 'k', color: other })[0], game.turn())) return;
    const moves = game.moves({ verbose: true });
    if (moves.some(m => m.captured || m.promotion)) return;
    return { fen: game.fen(), sign: game.turn() === 'w' ? 1 : -1,
      moves: new Set(moves.map(m => m.lan)) };
  } catch { return; }
}

// Both input scores are side-to-move centipawns. Only the explicit fields
// below may cross the RPC boundary, even if a caller includes PGN headers.
export function disagreement({ fen, gma, reference, gameResult = '*' }) {
  if (typeof gma?.engineId !== 'string' || !version.test(gma.engineId) || !outcomes.has(gameResult) ||
      ![gma, reference].every(r => r && r.mateIn == null &&
        cp(r.scoreCp) && depth(r.depth)) || Math.abs(gma.scoreCp-reference.scoreCp) < 120) return;
  const source = reference.engineId === gma.engineId ? 'gma-deep' : reference.engineId;
  if (source === 'gma-deep' ? reference.depth < gma.depth+2 :
      !['Stockfish 19 Lite','Stockfish 19 Full'].includes(source) ||
      reference.depth < 15 || reference.depth > 18) return;
  const position = quietPosition(fen);
  if (!position?.moves.has(gma.bestMove) || !position.moves.has(reference.bestMove)) return;
  return { p_fen: position.fen, p_gma: gma.scoreCp*position.sign,
    p_reference: reference.scoreCp*position.sign, p_result: gameResult,
    p_version: gma.engineId, p_source: source, p_depth: gma.depth,
    p_reference_depth: reference.depth, p_move: reference.bestMove };
}

export async function collect(rows, result, adapter, send, active) {
  const seen = new Set();
  for (const row of rows) {
    if (!active()) break;
    const position = quietPosition(row.fen);
    if (!position) continue;
    const key = position.fen.split(' ', 4).join(' ');
    if (seen.has(key)) continue;
    seen.add(key);
    const gma = await adapter.analyzePosition(position.fen, { depth: 4, movetime: 90, tablebase: false });
    if (!active()) break;
    const reference = row.reference ??
      await adapter.analyzePosition(position.fen, { depth: 9, movetime: 450, tablebase: false });
    const pair = disagreement({ fen: position.fen, gma, reference, gameResult: result });
    if (pair && active()) await send('collect_engine_pair', pair);
  }
}

function enabled() {
  return !!(globalThis.academyViews ?? document).getElementById('engineContribution')?.checked;
}

async function session() {
  const account = await import('../../account.js?v=220');
  if (!enabled() || !account.signedIn()) return;
  const token = await account.access();
  const { project, publishable } = await import('../../config.js?v=warm1');
  const active = () => enabled() && token && account.currentAccess() === token;
  if (!active()) return;
  return { active, async send(name, body) {
    if (!active()) return;
    const response = await fetch(project + '/rest/v1/rpc/' + name, {
      method: 'POST', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(8000),
      headers: { apikey: publishable, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    if (!response.ok) throw Error('Telemetry unavailable');
  }};
}

let queue = Promise.resolve();
function background(job) {
  if (!enabled()) return;
  const auth = session().catch(() => null);
  // A separate module instance keeps the playing adapter and worker untouched.
  queue = queue.then(async () => {
    const client = await auth;
    const active = () => client?.active() && !window.inMatch && !document.hidden;
    if (!active()) return;
    const engine = await import('./engineAdapter.js?postgame');
    try {
      await engine.init({ engineId: 'gma-engine', threads: 1 });
      await job(engine, client.send, active);
    } finally { engine.terminate(); }
  }).catch(() => {}); // Optional analytics must never block game completion.
  return queue;
}

export function reviewCompleted(rows, result, level, variant) {
  if (!enabled() || Number(level) < 15) return;
  const pairs = rows.filter(r => Number.isFinite(r.before) && Math.abs(r.before) < 100)
    .map(r => ({ fen: r.fen, reference: {
      scoreCp: Math.round(r.before * 100) * (r.side === 'w' ? 1 : -1),
      bestMove: r.bestU, depth: Number(level), engineId: 'Stockfish 19 ' + variant
    }}));
  return background((engine, send, active) =>
    collect(pairs, outcomes.has(result) ? result : '*', engine, send, active));
}

export function gameCompleted(history, result) {
  if (!outcomes.has(result) || result === '*') return;
  const rows = history.map(m => ({ fen: m.before }));
  return background((engine, send, active) => collect(rows, result, engine, send, active));
}

// Use the same fixed analysis depth for every persona, never its simulated
// playing strength. The child score belongs to the opponent. Mate is not CP.
export async function botLoss(history, color, engine, active) {
  let moves = 0, loss = 0;
  const search = (fen, depth) => engine.analyzePosition(fen, { depth, movetime: 180, useBook: false, tablebase: false });
  for (const m of history) {
    if (!active()) break;
    if (m.color !== color) continue;
    const best = await search(m.before, 5);
    if (!cp(best.scoreCp) || best.depth !== 5 || !active()) continue;
    if (best.bestMove !== m.lan) {
      const reply = await search(m.after, 4);
      if (!cp(reply.scoreCp) || (reply.bestMove && reply.depth !== 4)) continue;
      loss += Math.max(0, best.scoreCp + reply.scoreCp);
    }
    moves++;
  }
  return { p_loss: loss, p_moves: moves };
}

// Only call after the member's unrated M7 game is acknowledged by the server.
export function coachCompleted({ gameId, persona, color, history, result, engineId }) {
  if (!outcomes.has(result) || result === '*' || !version.test(engineId) ||
      !['w','b'].includes(color) || !history.length) return;
  return background(async (engine, send, active) => {
    const quality = await botLoss(history, color, engine, active);
    if (!active()) return;
    await send('engine_bot_result', {
      p_event: gameId, p_version: engineId, p_persona: persona,
      p_result: result, p_bot_color: color, ...quality
    });
    await collect(history.map(m => ({ fen:m.before })), result, engine, send, active);
  });
}
