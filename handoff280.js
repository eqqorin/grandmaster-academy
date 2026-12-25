// A new writer starts at the exact revision read from the server. Keep one
// in-flight ticket and coalesce any subsequent moves into its successor.
export function gameSaves({owner,store,call,active,uuid=()=>crypto.randomUUID(),lock=(_,fn)=>fn()}){
 const prefix='gm280:'+owner+':',writers=new Map(),running=new Map();
 const read=k=>JSON.parse(store.getItem(k)||'null');
 const put=(k,v)=>store.setItem(k,JSON.stringify(v));
 function writer(row){
  const key=prefix+uuid(),ref={id:row?.id||uuid(),rev:row?.rev||null};
  writers.set(key,ref);
  return key;
 }
 function save(key,board,notice){
  const ref=writers.get(key);
  if(!ref||!active())return;
  ref.notice=notice;
  try{
   const entry=read(key)||{id:ref.id,rev:ref.rev};
   if(!entry.first&&!board&&!entry.rev)return;
   const move={ticket:uuid(),board};
   if(entry.first)entry.next=move;else entry.first=move;
   put(key,entry);
   notice('Saving game…');
   return flush(key);
  }catch{notice('Game not saved. Check device storage.')}
 }
 function flush(key){
  if(running.has(key))return running.get(key);
  const ref=writers.get(key);
  const task=Promise.resolve().then(()=>lock(key,async()=>{
   while(active()){
    const row=read(key);
    if(!row?.first)return;
    const {ticket,board}=row.first;
    const r=await call({game_id:row.id,previous:row.rev,ticket,position_data:board});
    if(!active())return;
    const latest=read(key);
    if(latest?.first?.ticket!==ticket)continue;
    if(r?.full){ref?.notice('Saved here. Finish or remove a saved game on Home to sync.');return}
    if(r?.conflict){
     // A different device has advanced. Keep its line and save our line separately.
     const last=latest.next||latest.first;
     if(last.board){
      put(key,{id:uuid(),rev:null,first:{ticket:uuid(),board:{...last.board,branch:true}}});
      if(ref)ref.branch=true;
      continue;
     }
     store.removeItem(key);ref?.notice('Other device’s game kept.');return;
    }
    if(r?.ack!==ticket)throw Error('Missing game receipt');
    if(ref){ref.id=row.id;ref.rev=board?ticket:null}
    if(latest.next){
     put(key,{id:row.id,rev:board?ticket:null,first:latest.next});
    }else{
     store.removeItem(key);
     ref?.notice(!board?'':ref.branch?'Saved separately · Another device changed this game.':'Saved · Syncing across devices');
     return;
    }
   }
  })).catch(()=>ref?.notice('Saved here · Waiting for connection')).finally(()=>running.delete(key));
  running.set(key,task);
  return task;
 }
 async function drain(){
  const keys=[];
  for(let i=0;i<store.length;i++){const k=store.key(i);if(k?.startsWith(prefix))keys.push(k)}
  for(const k of keys)await flush(k);
 }
 // Never replace an unconfirmed local move, including during a slow read.
 function cursor(key){
  const ref=writers.get(key);
  if(!ref?.rev||read(key)||running.has(key))return null;
  return {id:ref.id,rev:ref.rev};
 }
 async function pull(key,current,apply){
  const before=cursor(key);
  if(!before||!active()||!current())return;
  const rows=await call({game_id:before.id,previous:before.rev});
  if(!active()||!current()||!Array.isArray(rows))return;
  const after=cursor(key),row=rows[0];
  if(after?.id!==before.id||after.rev!==before.rev)return;
  if(!rows.length){apply(null);return}
  if(row?.id!==before.id||!row.rev||row.rev===before.rev||!row.board)return;
  if(apply(row)===true)writers.get(key).rev=row.rev;
 }
 return {writer,save,drain,cursor,pull};
}

// A socket event only prompts an authenticated revision check. Never accept
// moves from the broadcast packet. Poll when the socket is unavailable.
export function followBoards({saves,online,el,project,publishable}){
 const views=new Map();
 let current=null,socket=null,ready=false,beat,retry,poll,soon,backoff=1000;
 function eligible(w){
  return w&&online()&&!document.hidden&&!window.inMatch&&w.visible()&&el(w.view)?.isConnected;
 }
 function disconnect(){
  clearTimeout(current?.deadline);clearInterval(beat);clearTimeout(retry);clearTimeout(poll);clearTimeout(soon);
  const old=socket;socket=null;ready=false;current=null;
  try{old?.close()}catch{}
 }
 function schedule(ms){
  clearTimeout(poll);poll=setTimeout(check,ms);
 }
 function signal(){
  if(!current)return;
  clearTimeout(soon);
  soon=setTimeout(check,Math.max(0,180-(Date.now()-(current.last||0))));
 }
 async function check(){
  const w=current;
  if(!eligible(w))return reconcile();
  if(w.request){w.again=true;return}
  const request=w.request={};
  const valid=()=>w===current&&w.request===request;
  w.last=Date.now();
  // A suspended fetch can outlive its timer on mobile. Retire the read
  // before retrying so even a late success cannot roll the board back.
  w.deadline=setTimeout(()=>{
   if(!valid())return;
   w.request=null;w.again=false;
   reconcile();
  },4000);
  try{
   await saves.pull(w.key,()=>valid()&&eligible(w),w.apply);
  }catch{/* Keep the position until a verified read succeeds. */}
  finally{
   if(valid()){
    clearTimeout(w.deadline);w.request=null;
    if(!eligible(w))reconcile();
    else if(w.again){w.again=false;signal()}
    else schedule(ready?2400:1600);
   }
  }
 }
 function connect(w){
  if(w!==current||!eligible(w))return;
  const topic='realtime:practice282-'+w.id;
  let ws,seq=0,last=Date.now();
  function failed(){
   if(w!==current||socket!==ws)return;
   clearInterval(beat);socket=null;ready=false;schedule(1000);
   retry=setTimeout(()=>connect(w),backoff);backoff=Math.min(30000,backoff*2);
  }
  try{
   ws=new WebSocket(project.replace(/^https:/,'wss:')+'/realtime/v1/websocket?apikey='+encodeURIComponent(publishable)+'&vsn=1.0.0');
  }catch{return}
  socket=ws;
  const send=(topic,event,payload)=>{if(socket===ws&&ws.readyState===1)
   ws.send(JSON.stringify({topic,event,payload,ref:String(++seq)}))};
  ws.onopen=()=>send(topic,'phx_join',{config:{broadcast:{ack:false,self:false},presence:{enabled:false},postgres_changes:[],private:false}});
  ws.onmessage=e=>{
   if(socket!==ws||w!==current)return;
   let msg;try{msg=JSON.parse(e.data)}catch{return}
   if(msg?.event==='phx_reply'&&msg.payload?.status==='ok'){
    last=Date.now();
    if(msg.topic===topic){ready=true;backoff=1000;signal()}
   }
   if(msg?.topic!==topic)return;
   if(msg.event==='broadcast'&&msg.payload?.event==='refresh')signal();
   if(msg.event==='phx_close'||msg.event==='phx_error'||msg.payload?.status==='error')ws.close();
  };
  ws.onclose=failed;
  beat=setInterval(()=>{
   if(Date.now()-last>45000)ws.close();
   else send('phoenix','heartbeat',{});
  },18000);
 }
 function reconcile(){
  const view=[...views.values()].find(eligible);
  if(!view){disconnect();return}
  let state;
  try{state=saves.cursor(view.key)}catch{return}
  if(!state){if(current?.key!==view.key)disconnect();return}
  if(current?.key===view.key&&current.id===state.id){signal();return}
  disconnect();current={...view,id:state.id};
  connect(current);signal();
 }
 saves.follow=(view,key,visible,apply)=>{
  if(key)views.set(view,{view,key,visible,apply});else views.delete(view);
  reconcile();
 };
 // A new board has no cloud revision until the first save is acknowledged.
 const save=saves.save;
 saves.save=(...args)=>{
  const task=save(...args);
  task?.then(reconcile).catch(()=>{});
  return task;
 };
 for(const event of ['online','focus','pageshow','identityChanged','visit','liveStart'])
  window.addEventListener(event,()=>queueMicrotask(reconcile));
 document.addEventListener('visibilitychange',reconcile);
 document.addEventListener('resume',reconcile);
 document.addEventListener('freeze',disconnect);
 window.addEventListener('pagehide',disconnect);
 window.addEventListener('offline',disconnect);
 return reconcile;
}

export function installHandoff({call,active,owner,el,project,publishable}){
 const home=el('saved280'),dialog=el('boards280'),list=el('boardList280');
 if(!home||!dialog||!list||!owner||owner==='guest')return;
 const online=()=>active()&&!window.inMatch&&navigator.onLine!==false;
 const saves=gameSaves({owner,store:localStorage,call:args=>{
  if(!online())throw Error('Offline');
  return call(args);
 },active:()=>active()&&!window.inMatch,
 lock:(key,fn)=>navigator.locks?navigator.locks.request(key,fn):fn()});
 const reconcile=followBoards({saves,online,el,project,publishable});
 window.gameSaves280=saves;
 window.dispatchEvent(new Event('gameSavesReady280'));
 let seq=0,opening=false;
 const onHome=()=>!el('home').classList.contains('hidden');
 const names={free:'Both sides',sim:'Elo simulator',random:'Random bot',basic:'Tactical bot',engine:'Stockfish',
  adaptive:'Adaptive Stockfish',three:'Three-check',hill:'King of the Hill',ghost99:'Ghost',
  'boss-raider':'The Raider','boss-guardian':'The Guardian','boss-strategist':'The Strategist','boss-trickster':'The Trickster'};
 function button(parent,label,action){
  const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;parent.append(b);return b;
 }
 async function openGame(id){
  if(opening||!online())return;
  opening=true;
  try{
   const [row]=await call({game_id:id});
   if(!online()||!dialog.open)return;
   if(!row||row.id!==id)return await refresh();
   const data=row.board,variant=data.kind==='variants';
   const start=variant?(await import('./games78.js?v=284')).prepareVariant280:window.prepareArena280;
   if(!online()||!dialog.open||!onHome())return;
   if(!start)throw Error('Board still loading');
   const resume=start(row);
   if(!resume)throw Error('Invalid board');
   dialog.close();resume();
  }catch{list.textContent='Unable to open this position. Your saved game is unchanged.'}
  finally{opening=false}
 }
 function render(rows){
  list.replaceChildren();
  if(!rows.length)list.textContent='No unfinished practice games.';
  for(const {id,rev,board,at} of rows){
   const item=document.createElement('section'),label=document.createElement('p');
   const side=board.fen.split(' ')[1]==='b'?'Black':'White';
   label.textContent=(board.branch?'Separate line · ':'')+(board.challenge?'Comeback Challenge':names[board.mode]||'Practice')+
    ' · '+side+' to move · Move '+board.fen.split(' ')[5]+' · '+new Date(at).toLocaleString();
   item.append(label);
   button(item,'Continue',()=>openGame(id)).className='primary';
   button(item,'Remove',async()=>{
    if(!online()||!confirm('Remove this unfinished game from saved games on all devices?'))return;
    try{
     const result=await call({game_id:id,previous:rev,ticket:crypto.randomUUID()});
     if(result.conflict)alert('Game changed on another device. It was kept.');
     await refresh();
    }catch{label.textContent='Unable to confirm removal. Reopen saved games to check.'}
   });
   list.append(item);
  }
 }
 async function refresh(){
  const ticket=++seq;
  if(!active()){home.hidden=true;dialog.close();list.replaceChildren();return}
  if(!online()||document.hidden)return;
  try{
   await saves.drain();reconcile();
   if(!online()||!onHome()||ticket!==seq)return;
   const rows=await call({});
   if(ticket!==seq||!online()||!Array.isArray(rows))return;
   home.hidden=!rows.length;
   home.textContent='Continue practice · '+rows.length;
   if(dialog.open)render(rows);
  }catch{if(dialog.open)list.textContent='Reconnect to load saved games.'}
 }
 home.onclick=()=>{
  if(!active()||window.inMatch)return;
  list.textContent=online()?'Checking latest moves…':'Reconnect to load saved games.';
  dialog.showModal();refresh();
 };
 for(const event of ['pageshow','online','focus','identityChanged','academyReady'])window.addEventListener(event,refresh);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh()});
 window.addEventListener('visit',e=>{if(e.detail==='home')refresh()});
 setInterval(()=>{if(!document.hidden&&!dialog.open&&active()&&!window.inMatch){
  if(onHome())refresh();else if(online())saves.drain().then(reconcile).catch(()=>{});
 }},30000);
 refresh();
}
