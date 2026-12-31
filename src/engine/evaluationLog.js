import {project, publishable} from '../../config.js?v=warm1';

// Keep session handling and Supabase out of the Worker. The caller opts in
// and rechecks the active-game gate before handing over a completed search.
export async function logEvaluation(result, access) {
  if (!result.complete || result.timedOut || result.terminal || !result.lines?.length) return false;
  const {bestMove, scoreCp, pv} = result.evaluation;
  const top = result.lines[0];
  const payload = {
    p_fen: result.fen,
    p_best_move: bestMove,
    p_score_cp: scoreCp,
    p_mate_in: top.kind === 'mate' ? top.value : null,
    p_pv: pv,
    p_depth: result.depth,
    p_multi_pv: result.requestedLines,
    p_engine: 'Stockfish 19 ' + result.engine
  };
  const token = await access();
  if (!token || globalThis.inMatch || globalThis.document?.hidden) return false;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(project + '/rest/v1/rpc/log_engine_evaluation', {
      method: 'POST', cache: 'no-store', redirect: 'error', signal: controller.signal,
      headers: {apikey: publishable, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json'},
      body: JSON.stringify(payload)
    });
    return response.ok && (await response.json()) === true;
  } finally {
    clearTimeout(timer);
  }
}
