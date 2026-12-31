import { project,publishable } from '../../config.js?v=warm1';
import { Chess } from '../../assets/chess.mjs';
import { memberToken } from './shareCards.js';

const prompts = {
  checks:'Which legal checks can you find before choosing a move?',
  exchanges:'Count the attackers and defenders. Who can recapture last?',
  safety:'After each candidate, which checks could your opponent give?',
  plan:'Which of your pieces has the fewest useful squares?'
};

export async function coachNotes(snapshot,moves,signal) {
  const token = await memberToken();
  if (!token) throw Error('Sign in to use AI Coach.');
  const summary = snapshot.summary_json;
  const pairs = summary.points.map(({ply,best}) => [moves[ply].san,new Chess(moves[ply].before).move(best).san]);
  const response = await fetch(project+'/functions/v1/review-coach',{
    method:'POST',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
    headers:{apikey:publishable,Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify(pairs),signal:AbortSignal.any([signal,AbortSignal.timeout(16000)])
  });
  if (!response.ok) throw Error('AI Coach unavailable. Your local notes are ready.');
  const {topics} = await response.json();
  if (!Array.isArray(topics) || topics.length !== pairs.length || topics.some(t=>!Object.hasOwn(prompts,t))) throw Error('Invalid coach response.');
  return {...snapshot,summary_json:{...summary,coach:'AI Coach',points:summary.points.map((p,i)=>({
    ...p,note:prompts[topics[i]]+' '+p.note
  }))}};
}
