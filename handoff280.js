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
     ref?.notice(!board?'':ref.branch?'Saved separately · Another device changed this game.':'Saved · Continue from Home on any device');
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
 return {writer,save,drain};
}

export function installHandoff({call,active,owner,el}){
 const home=el('saved280'),dialog=el('boards280'),list=el('boardList280');
 if(!home||!dialog||!list||!owner||owner==='guest')return;
 const online=()=>active()&&!window.inMatch&&navigator.onLine!==false;
 const saves=gameSaves({owner,store:localStorage,call:args=>{
  if(!online())throw Error('Offline');
  return call(args);
 },active:()=>active()&&!window.inMatch,
 lock:(key,fn)=>navigator.locks?navigator.locks.request(key,fn):fn()});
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
   const start=variant?(await import('./games78.js?v=206')).prepareVariant280:window.prepareArena280;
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
   await saves.drain();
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
  if(onHome())refresh();else if(online())saves.drain().catch(()=>{});
 }},30000);
 refresh();
}
