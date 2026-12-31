import { coach_move, coach_draw, nnue_loaded } from './wasm/gma_engine.js';
import { initPool, runSearch } from './smpPool.js';
import { eligible, probe, cachedOutcomes } from './syzygy.js';

let ready;
async function pick({fen, historyFens, personaId, elo, seed}) {
  const boss = personaId === 'boss';
  const threads = boss ? Math.min(8, navigator.hardwareConcurrency || 1) : 1;
  await (ready ??= initPool(threads));
  if (boss && coach_draw(fen,historyFens)) {
    return {bestMove:null,pv:[],depth:0,nodes:0,scoreCp:0,mateIn:null,source:'terminal',simulatedThinkMs:0};
  }
  if ((boss || personaId === 'professor') && eligible(fen)) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 1800);
    try {
      const hit = await probe(fen,historyFens,ctrl.signal);
      if (hit) return {...hit,source:'syzygy',simulatedThinkMs:boss ? 0 : 380 + seed%240};
    } catch {
      // Timeouts and offline games fall through to a local legal search.
    } finally { clearTimeout(timer); }
  }
  if (!boss) return {...coach_move(fen,historyFens,personaId,elo,seed),nnue:nnue_loaded()};
  // Exactly the same ceilings as unrestricted analysis. No skill parameter.
  const result = await runSearch({fen, historyFens, depth:64, movetime:0, useBook:true,
    random:seed, wdl:cachedOutcomes()});
  return {...result, nnue:nnue_loaded(), simulatedThinkMs:0,
    source:!result.bestMove ? 'terminal' : result.nodes ? 'search' : 'book'};
}
self.onmessage = async ({data}) => {
  try { self.postMessage({id:data.id, result:await pick(data)}); }
  catch (error) { self.postMessage({id:data.id,error:String(error)}); }
};
