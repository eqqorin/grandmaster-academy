// Compact coach events travel in the existing private plan outbox. Keep
// lesson progress and the daily puzzle session in separate account keys.
const coachThemes254=new Set(["Prevent checkmate","Missed checkmate","Knight fork","Promotion",
 "Find the capture","Find a forcing check","Endgame technique","Improve the position"]);
export function mergeCoach254(previous,delta,now=Date.now()){
 const games=new Map();
 for(const g of [...(Array.isArray(previous?.weeks257)?previous.weeks257:[]),...(Array.isArray(previous?.games)?previous.games:[]),...(Array.isArray(delta?.games)?delta.games.slice(0,20):[])]){
  if(typeof g?.id!=="string"||!/^[a-z0-9]{1,8}\.[a-z0-9]{1,8}$/.test(g.id)||
     !Number.isSafeInteger(g.at)||g.at<0||g.at>now+300000||!Array.isArray(g.themes))continue;
  const prev=games.get(g.id);
  const updated=Number.isSafeInteger(g.updated)&&g.updated>=g.at&&g.updated<=now+300000?g.updated:g.at;
  if(prev&&(prev.updated??prev.at)>updated)continue;
  // Reanalysis can revise the evidence but cannot count as a new week's game.
  const first=Math.min(prev?.first??prev?.at??g.at,Number.isSafeInteger(g.first)&&g.first>0?g.first:g.at,g.at);
  games.set(g.id,{id:g.id,at:g.at,...(first!==g.at?{first}:{}),...(updated!==g.at?{updated}:{}),themes:[...new Set(g.themes.filter(t=>coachThemes254.has(t)))].sort()});
 }
 // A later clean retry earns completion but cannot overwrite a first miss.
 const attempts=new Map(),today=Math.floor(now/86400000);
 for(const t of [...(previous?.trials||[]),...(Array.isArray(delta?.trials)?delta.trials.slice(0,80):[])]){
  if(!Number.isSafeInteger(t?.day)||t.day<today-100||t.day>today+1||
     !Number.isSafeInteger(t.at)||t.at<0||t.at>now+300000||Math.abs(Math.floor(t.at/86400000)-t.day)>1||
     typeof t.id!=="string"||!/^[a-zA-Z0-9_-]{1,40}$/.test(t.id)||typeof t.ok!=="boolean")continue;
  const key=t.day+"-"+t.id,prior=attempts.get(key);
  if(!prior||t.at<prior.at||(t.at===prior.at&&!t.ok))attempts.set(key,{day:t.day,id:t.id,at:t.at,ok:t.ok});
 }
 const trials=[...attempts.values()].sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id)).slice(0,540);
 let workout=previous?.workout;
 const w=delta?.workout;
 if(Number.isSafeInteger(w?.day)&&Math.abs(w.day-Math.floor(now/86400000))<=1&&
    Array.isArray(w.ids)&&w.ids.length===5&&new Set(w.ids).size===5&&
    w.ids.every(id=>typeof id==="string"&&/^[a-zA-Z0-9_-]{1,40}$/.test(id))&&Array.isArray(w.done)&&
    (!workout||w.day>=workout.day)){
  const same=workout?.day===w.day;
  // If two devices started offline, converge on the earliest session.
  const start=Number.isSafeInteger(w.start)&&w.start>0?w.start:now;
  const priorWins=same&&(workout.start<start||(workout.start===start&&workout.ids.join(" ")<=w.ids.join(" ")));
  const ids=priorWins?workout.ids:w.ids;
  const solved=new Set([...(same?workout.done:[]),...w.done]);
  workout={day:w.day,start:priorWins?workout.start:start,ids,done:ids.filter(id=>solved.has(id)),focus:priorWins?workout.focus:coachThemes254.has(w.focus)?w.focus:null};
 }
 const ordered=[...games.values()].sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id));
 // Preserve the daily model's 20-game window. Older summaries support two
 // calendar months and the preceding goal baselines, without retaining board data.
 const weeks257=ordered.slice(20,500).filter(g=>g.at>=(today-100)*86400000);
 return {games:ordered.slice(0,20),weeks257,workout,trials};
}

// Device-local outbox. A separate storage key per write avoids cross-tab array overwrites.
// Only the server-confirmed owner can consume the queue. Never enqueue a token.
export function linkDevices(owner,send,active,store=localStorage,acknowledge=()=>{}){
 const prefix='gm246:'+owner+':',out=prefix+'out:',cursor=prefix+'cursor';
 const practice='gm-practice78:'+owner,imports='gm-import97:'+owner,archive='gm84:'+owner+':puzzles99',plan='gm-lessons243:'+owner;
 const drills='gm-review-practice:'+owner,library='gm-library65:'+owner;
 const read=(k,d)=>JSON.parse(store.getItem(k)||'null')??d;
 const write=(k,d)=>store.setItem(k,JSON.stringify(d));
 const memory=new Map(),watchers=new Map();
 let running,reading,again=false,warning='';
 const validRow=r=>r&&typeof r.pgn==='string'&&r.pgn&&Number.isFinite(r.stamp);
 const keys=()=>{const all=new Set(memory.keys());for(let i=0;i<store.length;i++){
  const k=store.key(i);if(k?.startsWith(out))all.add(k);
 }return [...all]};
 function put(op,data,key=crypto.randomUUID()){
  const id=out+key;
  const value={op,args:{owner,key,data},time:Date.now()};
  try{write(id,value)}catch{memory.set(id,value);warning='Device storage full. Keep this page open until sync finishes.'}
  return id;
 }
 function pending(id){
  try{return memory.get(id)||read(id,null)}catch{warning='A queued item is unreadable. Other records will still sync.';return null}
 }
 function status(){
  try{return warning||(keys().length?'Changes waiting to sync.':'')}catch{return 'Storage is unavailable.'}
 }
 function flush(){
  if(running){again=true;return running}
  running=Promise.resolve().then(async()=>{
   do{
    again=false;
    const entries=keys().map(id=>[id,pending(id)]).filter(([,x])=>x).sort((a,b)=>a[1].time-b[1].time);
    for(const [id,x] of entries){
     if(!active()||!navigator.onLine||window.inMatch)return;
     try{
      if(x.args?.owner!==owner||id!==out+x.args.key)continue;
      const r=await send(x.op,x.args);
      if(!active()||r?.ack!==x.args.key)continue;
      store.removeItem(id);memory.delete(id);
      const observer=watchers.get(id);
      if(observer)observer.confirmed=true;
      acknowledge(x.args.key);
      if(!memory.size)warning='';
     }catch{if(!navigator.onLine)return}
    }
   }while(again);
  }).finally(()=>{running=null});
  return running;
 }
 async function submit(op,data,key){
  if(!active())return false;
  const id=put(op,data,key);
  const watcher={confirmed:false};
  watchers.set(id,watcher);
  try{
   await flush();
   // Absence from storage alone is not proof of a commit. Another tab may
   // have consumed the queue or cleared storage while this tab was waiting.
   if(!watcher.confirmed&&!pending(id)&&active()&&navigator.onLine&&!window.inMatch){
    const eventKey=id.slice(out.length);
    const reply=await send(op,{owner,key:eventKey,data});
    watcher.confirmed=active()&&reply?.ack===eventKey;
   }
   return watcher.confirmed;
  }finally{if(watchers.get(id)===watcher)watchers.delete(id)}
 }
 function restore(kind,b){
  if(kind==='plan'&&b?.coach254){
   const k='gm84:'+owner+':coach254',prior=read(k,null);
   const next=mergeCoach254(prior,b.coach254);
   if(JSON.stringify(prior)!==JSON.stringify(next)){
    write(k,next);
    window.dispatchEvent(new CustomEvent('coachRestored254',{detail:owner}));
   }
   return;
  }
  if(kind==='library'&&b.done&&typeof b.done==='object'){
   const data=read(library,{own:[],notes:{},done:{},last:{},compact:true});
   for(const [k,v] of Object.entries(b.done))if(v===true&&k.includes(':'))data.done[k]=true;
   write(library,data);
  }
  if(kind==='drill'&&typeof b.row?.fen==='string'&&Number.isFinite(b.due)){
   const rows=read(drills,[]),prior=rows.find(r=>r.row?.fen===b.row.fen);
   if(!prior||(b.updated||0)>(prior.updated||0)){
    write(drills,[b,...rows.filter(r=>r!==prior)].sort((a,b)=>(b.updated||0)-(a.updated||0)).slice(0,80));
   }
  }
  if(kind==='game'&&validRow(b)){
   const k=b.type==='practice'?practice:imports;
   const rows=read(k,[]);
   if(rows.some(r=>r.pgn===b.pgn&&r.side===b.side&&(k===imports||r.stamp===b.stamp)))return;
   const {type,...row}=b;
   write(k,[row,...rows].sort((x,y)=>y.stamp-x.stamp).slice(0,20));
  }
  if(kind==='puzzle'&&typeof b.fen==='string'&&Array.isArray(b.moves)&&Number.isFinite(b.time)){
   const state=read(archive,{}),rows=state.entries||[];
   const pos=r=>r.fen.split(' ').slice(0,4).join(' ');
   const old=rows.find(r=>pos(r)===pos(b));
   if(old&&old.time>=b.time)return;
   state.entries=[b,...rows.filter(r=>pos(r)!==pos(b))].sort((a,b)=>b.time-a.time).slice(0,50);
   write(archive,state);
  }
  if(kind==='plan'&&Array.isArray(b.cards)&&Array.isArray(b.history)&&b.progress){
   const state=read(plan,{cards:[],history:[],progress:{}});
   for(const [k,v] of Object.entries(b.progress)){
    if(!/^[a-z-]+$|^game:/.test(k)||!Number.isFinite(v?.due))continue;
    const old=state.progress[k];
    if(!old||(v.updated||0)>(old.updated||0)||(!old.updated&&!v.updated&&v.due>old.due))state.progress[k]=v;
   }
   for(const c of b.cards)if(typeof c?.slug==='string'&&!state.cards.some(x=>x.slug===c.slug))state.cards.push(c);
   for(const r of b.history)if(r?.day&&!state.history.some(x=>x.day===r.day))state.history.push(r);
   if(b.summary&&(!state.summary||(b.summaryAt||0)>(state.summaryAt||0))){
    state.summary=b.summary;state.summaryAt=b.summaryAt||0;
   }
   if(Number.isSafeInteger(b.levelAt)&&b.levelAt>(state.levelAt||0)&&[0,200,600,1000,1400,1800,2200].includes(b.level)){
    state.level=b.level;state.levelAt=b.levelAt;
   }
   state.history=state.history.sort((x,y)=>x.day-y.day).slice(-90);
   write(plan,state);
  }
 }
 // A prefetched first page is only usable at its original owner and cursor.
 function preparePoll(){
  if(reading||!active()||!navigator.onLine||window.inMatch||document.hidden)return null;
  const after=read(cursor,0);
  if(!Number.isSafeInteger(after)||after<0)return null;
  return {after,accept:rows=>pull({after,rows})};
 }
 function pull(first=null){
  if(reading)return reading;
  reading=(async()=>{
   while(active()&&navigator.onLine&&!window.inMatch&&!document.hidden){
    const after=read(cursor,0);
    const cached=first;
    first=null;
    if(cached&&after!==cached.after)return;
    const r=cached||await send('pull',{owner,after});
    if(!active()||window.inMatch||document.hidden||!navigator.onLine||!Array.isArray(r?.rows)||!r.rows.length)return;
    if(after!==read(cursor,0))continue;
    let last=after;
    for(const row of r.rows){
     if(!Number.isSafeInteger(row.seq)||row.seq<=last)throw Error('Out of order');
     restore(row.kind,row.body);last=row.seq;
    }
    write(cursor,last);
    if(typeof CustomEvent==='function')window.dispatchEvent?.(new CustomEvent('archiveLive286',{
      detail:{owner,changed:[...new Set(r.rows.map(row=>row.kind))]}
    }));
    if(r.rows.length<16)return;
   }
  })().finally(()=>{reading=null});
  return reading;
 }
 function seed(){
  if(store.getItem(prefix+'seeded'))return;
  for(const [k,type] of [[practice,'practice'],[imports,'import']])
   for(const row of read(k,[]).filter(validRow))put('game',{...row,type});
  for(const row of read(archive,{}).entries||[])put('puzzle',row,'legacy:'+crypto.randomUUID());
  for(const row of read(drills,[]))if(row?.row?.fen)put('drill',row);
  const done=read(library,null)?.done;
  if(done&&Object.keys(done).length)put('library',{done});
  const s=read(plan,null);if(s)put('plan',s);
  if(!memory.size)write(prefix+'seeded',true);
 }
 async function sync(){
  if(!active()||window.inMatch)return;
  try{seed();await flush();await pull();if(!memory.size)warning=''}catch{warning='Sync interrupted. Retrying automatically.'}
 }
 return {submit,sync,status,flush,pull,preparePoll};
}
