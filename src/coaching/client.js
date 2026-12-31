import {project,publishable} from '../../config.js?v=warm1';

export function tier(rating) {
  return rating >= 1800 ? 'Advanced' : rating >= 1200 ? 'Intermediate' : 'Beginner';
}
export async function member() {
  if (globalThis.inMatch || globalThis.academyLocalProfile === 'guest') return null;
  const {coachSession} = await import('../../support291.js');
  const current = await coachSession();
  return current?.id && (!globalThis.academyLocalProfile || current.id === globalThis.academyLocalProfile)
    ? current : null;
}
export async function request(path, body, {owner, prefer}={}) {
  const current=await member();
  if(!current || (owner && current.id!==owner)) throw Error('Sign in to GM Academy to continue.');
  const headers={apikey:publishable, Authorization:'Bearer '+current.token,'Content-Type':'application/json'};
  if(prefer)headers.Prefer=prefer;
  const res=await fetch(project+path,{method:body?'POST':'GET',headers,
    body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(28000),cache:'no-store',redirect:'error'});
  if(!res.ok)throw Error(({401:'Sign in again to continue.',403:'A member account is required.',
    409:'The coach is preparing this position. Try again shortly.',429:'Coach limit reached. Try again later.'})[res.status]
    || 'This feature is temporarily unavailable.');
  const text=await res.text();
  if((await member())?.id!==current.id)throw Error('Account changed.');
  return text ? JSON.parse(text) : null;
}
export const ask=body=>request('/functions/v1/ai-chess-coach',body);
