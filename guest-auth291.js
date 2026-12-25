// Bundle the official Auth client locally. Guest credentials never enter the
// Academy member session, even during a refresh or provider callback.
import { AuthClient } from '@supabase/auth-js';
export function guestClient(project,publishable,storageKey){
  return {auth:new AuthClient({
    url:project+'/auth/v1', headers:{apikey:publishable},
    storageKey, storage:sessionStorage, flowType:'pkce',
    autoRefreshToken:false, detectSessionInUrl:false, persistSession:true,
    fetch:(url,init)=>fetch(url,{...init,cache:'no-store',redirect:'error',
      signal:AbortSignal.timeout(8000)})
  })};
}
