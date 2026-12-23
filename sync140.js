// Cloud access is opt-in, through the same verified session as Academy accounts.
// No service keys, browser-supplied actor IDs or writes on a failed read.
import { access } from './account.js?v=220';
import { project, publishable } from './config.js?v=warm1';

const messages = {
  auth: 'Sign in with a verified Academy profile to use cloud studies.',
  access: 'This study is no longer available to you.',
  conflict: 'A newer version is on the server. Save a separate copy or open the latest version.',
  limit: 'Study limit reached. Export your study and try again later.',
  size: 'This study exceeds the cloud limit of 1 MB. Split it into smaller studies.',
  invalid: 'Check the study title, folder and chapters.',
  unavailable: 'Cloud studies are unavailable. Check your connection and try again.',
  player: 'Check the username. Choose another eligible Academy player.',
  moderation: 'Please check the study for private contact details or inappropriate language before sharing.',
  active: 'Cloud studies are paused during an online game.',
};
function failure(code) {
  return Object.assign(new Error(messages[code] || messages.unavailable), { code });
}

export function createCloud(call) {
  const send = async (action, args = {}) => {
    const result = await call(action, args);
    if (!result || typeof result !== 'object') throw failure('unavailable');
    if (result.error) throw failure(result.error);
    return result;
  };
  return {
    info: () => send('info'),
    list: (scope = 'mine', query = '', offset = 0) => send('list', {scope, query, offset}),
    get: id => send('get', {id}),
    save: (id, revision, doc) => send('save', {id, revision, doc}),
    share: (id, revision, name, role) => send('share', {id, revision, name, role}),
    remove: (id, revision) => send('remove', {id, revision}),
    watch(id, currentRevision, onUpdate, onError = () => {}) {
      let stopped = false, delay = 10000, timer;
      const poll = async () => {
        if (stopped) return;
        if (!document.hidden && navigator.onLine !== false) {
          const revision = currentRevision();
          if (Number.isSafeInteger(revision) && revision > 0) {
            try {
              // Only ask for the document when its revision changes. Discard
              // replies for a different view or an intervening local save.
              const result = await send('get', {id, revision});
              if (!stopped && !result.unchanged && currentRevision() === revision) {
                await onUpdate(result);
              }
              delay = 10000;
            } catch (error) {
              if (stopped) return;
              if (['auth','access'].includes(error.code)) stopped = true;
              delay = Math.min(delay * 2, 120000);
              onError(error);
            }
          }
        }
        if (!stopped) timer = setTimeout(poll, delay);
      };
      timer = setTimeout(poll, delay);
      return () => { stopped = true; clearTimeout(timer); };
    }
  };
}

async function rpc(endpoint,action,args){
  let token;
  try { token = await access(); } catch { throw failure('unavailable'); }
  if (!token) throw failure('auth');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 16000);
  try {
    const response = await fetch(project + '/rest/v1/rpc/'+endpoint, {
      method: 'POST', cache: 'no-store', redirect: 'error', signal: controller.signal,
      headers: { apikey: publishable, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({action, args})
    });
    if (response.status === 401) return {error:'auth'};
    if (response.status === 413) return {error:'size'};
    if (!response.ok) return {error:'unavailable'};
    return await response.json();
  } catch {
    throw failure('unavailable');
  } finally {
    clearTimeout(timeout);
  }
}
export const cloud=createCloud((action,args)=>rpc('academy_study140',action,args));
export async function community(action,args={}){
  const result=await rpc('academy_study141',action,args);
  if(!result||typeof result!=='object'||result.error)throw failure(result?.error||'unavailable');
  return result;
}
