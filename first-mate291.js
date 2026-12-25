import {project,publishable} from './config.js?v=warm1';
const key='gm-first-mate-auth291',pending='gm-pending-mates291';
let loading, queue=Promise.resolve(), disabled=false;
const solutions=['h5f7','e1e8'];
function read(){
  try{return JSON.parse(sessionStorage.getItem(pending))||{}}catch{return {}}
}
function store(entry){
  try{sessionStorage.setItem(pending,JSON.stringify(entry))}catch{}
}
export function pendingMates(){
  return solutions.filter(move=>read().moves?.includes(move));
}
export function hasGuest(){
  try{return !!JSON.parse(sessionStorage.getItem(key))?.user?.is_anonymous}catch{return false}
}
async function client(){
  loading??=import('./assets/guest-auth291.js').then(m=>m.guestClient(project,publishable,key))
    .catch(error=>{loading=null;throw error});
  return loading;
}
async function save(token,moves){
  if(!moves.length)return;
  const result=await fetch(project+'/rest/v1/first_mates',{
    method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(8000),
    headers:{apikey:publishable,Authorization:'Bearer '+token,'Content-Type':'application/json',
      Prefer:'resolution=ignore-duplicates,return=minimal'},
    body:JSON.stringify(moves.map(solution=>({solution})))
  });
  if(!result.ok)throw Error('Medal sync pending');
}
async function syncGuest(){
  const entry=read();
  if(!entry.moves?.length||entry.member||window.academyLocalProfile!=='guest'||disabled)return false;
  if(!hasGuest()){
    const response=await fetch(project+'/auth/v1/settings',{headers:{apikey:publishable},
      cache:'no-store',redirect:'error',signal:AbortSignal.timeout(4500)});
    if(!response.ok)return false;
    if((await response.json()).external?.anonymous_users!==true){disabled=true;return false}
  }
  const supabase=await client();
  let {data:{session},error}=await supabase.auth.getSession();
  if(error)throw error;
  if(!session){
    const result=await supabase.auth.signInAnonymously();
    if(result.error)throw result.error;
    session=result.data.session;
  }
  if(!session?.user?.is_anonymous||read().member)return false;
  await save(session.access_token,pendingMates());
  return true;
}
export function recordMate(move){
  if(!solutions.includes(move)||window.academyLocalProfile!=='guest')return Promise.resolve(false);
  if(read().member)sessionStorage.removeItem(pending);
  store({moves:[...new Set([...pendingMates(),move])]});
  queue=queue.then(syncGuest).catch(()=>false);
  return queue;
}

export async function activeGuest(){
  await queue;
  if(!hasGuest()||read().member)return false;
  const supabase=await client();
  const {data,error}=await supabase.auth.getSession();
  if(error)throw Error('Reconnect before linking your puzzle, or sign in to an existing account.');
  return !!data.session?.user?.is_anonymous;
}
// The app has a single PKCE callback for email and Google. Pass the SDK's
// verifier to that expiring handoff. Never persist a password or provider token.
export async function linkGuest(kind,email,callback,remember){
  const supabase=await client();
  const result=kind==='email'
    ? await supabase.auth.updateUser({email},{emailRedirectTo:callback})
    : await supabase.auth.linkIdentity({provider:'google',options:{redirectTo:callback,skipBrowserRedirect:true}});
  if(result.error){
    if(['email_exists','identity_already_exists'].includes(result.error.code))
      throw Error('That account already exists. Choose Sign in to keep your puzzle.');
    if(result.error.code==='manual_linking_disabled')return false;
    throw Error('Could not link your account. Please retry or choose Sign in.');
  }
  const verifier=JSON.parse(sessionStorage.getItem(key+'-code-verifier')||'null');
  if(!verifier)throw Error('Could not start verification. Please try again.');
  remember(kind,verifier,true);
  if(kind==='google')location.assign(result.data.url);
  return true;
}

// On conversion the UUID stays the same. On existing-account sign-in replay
// just the two non-rated solutions against the verified recipient's own RLS.
// No guest UUID is accepted as authority to read or transfer another profile.
export function claimMates(id,returned=[]){
  const entry=read();
  if(entry.member&&entry.member!==id)return;
  const moves=solutions.filter(m=>pendingMates().includes(m)||returned.includes(m));
  if(moves.length)store({moves,member:id});
  try{
    for(const k of Object.keys(sessionStorage))if(k.startsWith(key))sessionStorage.removeItem(k);
  }catch{}
}
export async function displayMedal(id,access,element){
  async function sync(){
    if(window.academyLocalProfile!==id)return;
    const token=await access();
    if(!token)return;
    const entry=read();
    if(entry.member===id){
      await save(token,pendingMates());
      sessionStorage.removeItem(pending);
    }
    const r=await fetch(project+'/rest/v1/first_mates?select=medal,solution,solved_at&order=solved_at.asc&limit=2',{
      cache:'no-store',redirect:'error',signal:AbortSignal.timeout(7000),
      headers:{apikey:publishable,Authorization:'Bearer '+token}
    });
    if(!r.ok)return;
    const rows=await r.json();
    if(rows?.[0]?.medal && window.academyLocalProfile===id && element){
      element.hidden=false;
      element.querySelector('span').textContent='First checkmate medal · '+rows.length+' of 2 introductory puzzles solved';
      // Credit the first solve once, after the verified training store is mounted.
      const day=ms=>Math.floor(ms/86400000);
      if(day(Date.parse(rows[0].solved_at))===day(Date.now())){
        const {creditFirstMate}=await import('./training.js?v=123');
        if(window.academyLocalProfile===id)creditFirstMate();
      }
    }
  }
  const retry=()=>sync().catch(()=>{
    if(read().member===id&&element){
      element.hidden=false;
      element.querySelector('span').textContent='First checkmate medal · Waiting to sync';
    }
  });
  window.addEventListener('online',retry);
  await retry();
}
if(window.academyLocalProfile==='guest'){
  const retryGuest=()=>{queue=queue.then(syncGuest).catch(()=>false)};
  window.addEventListener('online',retryGuest);
  if(pendingMates().length&&!read().member&&!location.search&&!location.hash)retryGuest();
}
