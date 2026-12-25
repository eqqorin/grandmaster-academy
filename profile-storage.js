/* Select the profile before the landing page or any training store opens. */
(() => {
  const storage = window.localStorage;
  const proto = Storage.prototype;
  const get = proto.getItem, set = proto.setItem, remove = proto.removeItem;
  const keys = new Set(["gm-academy-v1","gm-tactics-v3","gm-daily-plan","gm-catalog-progress","gm-coach-v1","gm-appearance","gm-ui-mode","gm-study","gm-lines","gm-sync-owner","gm-recovery"]);
  const valid = id => typeof id === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
  const tabKey="gm-auth-tab-v1", deviceKey="gm-device-session108", marker="gm-device-id108";
  function read(store,key){
    try{return JSON.parse(store.getItem(key)||"null");}catch{return null;}
  }
  const device=()=>read(storage,deviceKey);
  let saved=read(sessionStorage,tabKey);
  let id=sessionStorage.getItem(marker);
  const installed=navigator.standalone===true || window.matchMedia?.("(display-mode: standalone)")?.matches===true;
  const shared=device();
  if(id&&shared?.id!==id){
    saved=null;
    sessionStorage.removeItem(tabKey);
    sessionStorage.removeItem(marker);
    id=null;
  }
  if((!saved?.access_token||!saved.refresh_token||id)&&shared?.id&&valid(shared.user?.id)&&shared.access_token&&shared.refresh_token){
    id=shared.id;
    saved=shared;
    sessionStorage.setItem(marker,id);
    sessionStorage.setItem(tabKey,JSON.stringify(saved));
  }
  // Keep OAuth provider credentials and the full profile out of device storage.
  function write(value,persist){
    if(!value){
      sessionStorage.removeItem(tabKey);
      sessionStorage.removeItem(marker);
      if(id&&device()?.id===id)storage.removeItem(deviceKey);
      id=null;
      return;
    }
    if(persist===true)id=crypto.randomUUID();
    const record={id,access_token:value.access_token,refresh_token:value.refresh_token,
      expires_at:value.expires_at,user:{id:value.user.id}};
    const data=JSON.stringify(record);
    sessionStorage.setItem(tabKey,data);
    if(!id)return;
    if(persist!==true&&device()?.id!==id)return;
    try{
      storage.setItem(deviceKey,data);
      sessionStorage.setItem(marker,id);
    }catch{
      id=null;
      sessionStorage.removeItem(marker);
    }
  }
  window.academySession108={
    installed,
    write,latest:()=>id&&device()?.id===id?device():null,
    exclusive:task=>id&&navigator.locks?navigator.locks.request(deviceKey,task):task()
  };
  window.addEventListener?.("storage",event=>{
    if(!id||(event.key!==deviceKey&&event.key!==null))return;
    if(device()?.id!==id){
      sessionStorage.removeItem(tabKey);
      sessionStorage.removeItem(marker);
      id=null;
      location.replace(new URL("../",location.href).pathname+"?account=1");
    }
  });
  // A suspended Home Screen window may resume the guest screen after an
  // OAuth return has finished in another window of this app.
  function resume(){
    const pending=device();
    if(!installed||document.hidden||id||saved||!pending?.id||!valid(pending.user?.id)||!pending.access_token||!pending.refresh_token)return;
    const current=new URL(location.href);
    if(current.searchParams.has("code")||current.searchParams.has("error")||current.hash)return;
    location.replace(current.pathname+(current.searchParams.has("go")?current.search:""));
  }
  if(installed&&!saved){
    window.addEventListener("pageshow",resume);
    window.addEventListener("focus",resume);
    document.addEventListener("visibilitychange",resume);
  }
  const profile = saved?.access_token && valid(saved?.user?.id) ? saved.user.id : "guest";
  const prefix = id => "gm-profile-v81:" + id + ":";
  const perPlayer=/^(gm-(drills66|coach80|practice78|vision78|three-v1|v68|library65|level79):|gm-rush-v1$|gma-daily-mate-v1$)/;
  const map=(self,k)=>self===storage && (keys.has(String(k)) || perPlayer.test(String(k))) ? prefix(profile)+k : k;
  proto.getItem = function(k) { return get.call(this,map(this,k)); };
  proto.setItem = function(k,v) {
    const result=set.call(this,map(this,k),v);
    // Signal only after durable local storage succeeds. Never send the value.
    if(this===storage && profile!=="guest" &&
       (keys.has(k) && k!=="gm-sync-owner" && k!=="gm-recovery" ||
        perPlayer.test(k) || String(k).startsWith("gm84:"+profile+":")))
      window.dispatchEvent?.(new Event("progressStored279"));
    return result;
  };
  proto.removeItem = function(k) { return remove.call(this,map(this,k)); };
  Object.defineProperty(window,"academyLocalProfile",{value:profile,writable:false,configurable:false});
})();
