// Imported by sw.js. This small account binding survives app-shell cache upgrades.
// Only routing metadata and a clicked public announcement are kept here.
(() => {
  const scope=self.registration.scope;
  const cacheName="academy-device118:"+scope;
  const key=new URL(".device118",scope).href;
  const admin=new Set(["registration","application","test","ticket"]);
  const topics=new Set(["search","challenge","match","turn","dm","friend","support","founder",
    "youtube","chest","streak","overtaken","report","announcement",...admin]);
  const uuid=x=>typeof x==="string" && /^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(x);
  const app=client=>{
    if(!client?.url)return false;
    const u=new URL(client.url);
    return [scope,scope+"index.html"].includes(u.origin+u.pathname);
  };
  const allowed=(s,item)=>item && topics.has(item.kind) && (!admin.has(item.kind)||s.admin)
    && (!s.enabled || s.enabled.includes(item.kind))
    && Number.isSafeInteger(item.expires) && item.expires>Date.now();
  const reference=({kind,ref})=>{
    if(kind==="challenge" && typeof ref==="string" && ref.startsWith("custom:") && uuid(ref.slice(7)))return ref;
    if(kind==="dm" && typeof ref==="string" && /^[a-z][a-z0-9_]{2,19}$/i.test(ref))return ref;
    return ["challenge","match","turn"].includes(kind) && uuid(ref)?ref:"";
  };
  async function badge(n){
    try{
      if(n)await self.navigator.setAppBadge?.(n);
      else await self.navigator.clearAppBadge?.();
    }catch{/* Badging is optional. */}
  }
  async function clear(){
    await badge(0);
    try{
      for(const n of await self.registration.getNotifications())if(n.data?.alert118)n.close();
    }catch{/* Some browsers can show notifications but cannot enumerate them. */}
  }
  // A foreground reset and two simultaneous pushes must not overwrite each other.
  let queue=Promise.resolve();
  function run(event,task){
    const done=queue.then(async()=>{
      const storage=await caches.open(cacheName);
      const previous=await storage.match(key);
      const state=previous?await previous.json():null;
      const save=value=>storage.put(key,new Response(JSON.stringify(value)));
      return task(state,save);
    });
    queue=done.catch(()=>{});
    event.waitUntil(done);
  }
  async function reset(previous){
    await Promise.all([caches.delete(cacheName),previous && clear()]);
  }
  function bind(event,{device,owner,admin,topics:chosen}){
    if(!(uuid(device)&&uuid(owner)) && !(device===null&&owner===null))return;
    run(event,async(s,save)=>{
      const same=s && s.owner===owner && s.device===device;
      if(!device)return reset(s);
      const enabled=Array.isArray(chosen)?chosen.filter(k=>topics.has(k)).sort():null;
      if(same && s.admin===(admin===true) && JSON.stringify(s.enabled)===JSON.stringify(enabled))return;
      if(s)await clear();
      try{
        await save({device,owner,enabled,admin:admin===true,count:0,items:[],seen:same?s.seen:[]});
      }catch{await reset(s);}
    });
  }
  self.addEventListener("pushsubscriptionchange",e=>run(e,reset));
  self.addEventListener("message",e=>{
    if(!app(e.source))return;
    const m=e.data;
    if(m?.type==="push118")return bind(e,m);
    if(m?.type!=="seen118" && m?.type!=="claim118")return;
    run(e,async(s,save)=>{
      if(!s || s.owner!==m.owner)return;
      if(m.type==="seen118"){
        if(s.count){s.count=0;await save(s);await badge(0);}
        return;
      }
      // One use only. A URL alone cannot select a destination or read a thread.
      const item=s.pending;
      if(!allowed(s,item) || item.id!==m.id)return;
      delete s.pending;
      await save(s);
      e.source.postMessage({type:"route118",owner:s.owner,...item});
    });
  });

  self.addEventListener("push",e=>{
    let p;
    try{p=e.data.json();}catch{return;}
    if(!uuid(p?.id)||!uuid(p.device)||!topics.has(p.kind))return;
    run(e,async(s,save)=>{
      if(!s || s.device!==p.device || !allowed(s,p) || s.seen.includes(p.id))return;
      // Even a malformed server payload must not put a private message on a lock screen.
      const privateText={
        dm:["New message","Open your Academy inbox to read it."],
        support:["Support update","Open My requests to see the update."],
        ticket:["New support ticket","Open the admin inbox to review it."],
        application:["New beta application","Open the beta dashboard to review it."],
        registration:["New player registered","Open the admin dashboard to see registrations."],
        test:["Playtest completed","Open the beta dashboard to review feedback."]
      }[p.kind];
      const text=(x,n)=>typeof x==="string"?x.trim().slice(0,n):"";
      const [title,body]=privateText || [text(p.title,90)||"Grandmaster Academy",text(p.body,200)];
      const tag="academy118:"+p.kind+":"+(!privateText && typeof p.tag==="string" && /^[a-z0-9:_-]{1,100}$/i.test(p.tag)?p.tag:p.id);
      const item={id:p.id,kind:p.kind,ref:reference(p),expires:p.expires,tag};
      s.seen=[...s.seen.slice(-127),item.id];
      s.items=s.items.filter(i=>allowed(s,i)&&i.tag!==tag).slice(-63).concat(item);
      s.count=Math.min(999,s.count+1);
      await self.registration.showNotification(title,{
        body,tag,icon:new URL("assets/192.png",scope).href,badge:new URL("assets/64.png",scope).href,
        data:{alert118:item.id}
      });
      await save(s);
      await badge(s.count);
    });
  });

  // An open window can be a different account or a signed-out landing page.
  // Ask for the current profile before focusing. Never send thread details here.
  function profile(client){
    return new Promise(resolve=>{
      const {port1,port2}=new MessageChannel();
      const finish=id=>{clearTimeout(timer);port1.close();resolve(id);};
      const timer=setTimeout(()=>finish(null),300);
      port1.onmessage=e=>finish(e.data);
      try{client.postMessage({type:"profile118"},[port2]);}catch{finish(null);}
    });
  }
  async function open(owner,id){
    const windows=(await self.clients.matchAll({type:"window",includeUncontrolled:true})).filter(app);
    const owners=await Promise.all(windows.map(profile));
    for(const [i,client] of windows.entries()){
      if(owners[i]!==owner)continue;
      try{
        await client.focus();
        client.postMessage({type:"open118",id});
        return;
      }catch{/* Closed while switching windows. */}
    }
    // loginRoute preserves ?go through sign-in. Keep names, game IDs and
    // account identifiers out of history, access logs and the referrer.
    const url=new URL(scope);
    url.searchParams.set("go","alert-"+id);
    const client=await self.clients.openWindow(url.href);
    if(app(client))client.postMessage({type:"open118",id});
  }
  self.addEventListener("notificationclick",e=>{
    const id=e.notification.data?.alert118;
    if(!uuid(id))return;
    e.notification.close();
    run(e,async(s,save)=>{
      const item=s?.items.find(i=>i.id===id);
      if(!allowed(s,item))return;
      s.items=s.items.filter(i=>i.id!==id);
      s.count=0;
      s.pending={id,kind:item.kind,ref:item.ref,expires:Math.min(Date.now()+600000,item.expires)};
      if(item.kind==="announcement"){
        s.pending.title=e.notification.title;
        s.pending.body=e.notification.body;
      }
      await save(s);
      await badge(0);
      await open(s.owner,id);
    });
  });
})();
