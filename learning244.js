import {linkDevices} from './devices246.js';
import {extract} from './study243.mjs';
import {access,signedIn,beginLearningFactor,verifyLearningFactor} from './account.js?v=220';
import {project,publishable} from './config.js?v=warm1';
import {lessons,play} from './study243.mjs';

import {Chess} from './assets/chess.mjs';
const lessonFor=slug=>lessons.find(c=>c.slug===slug);
async function request(op='read',args={},endpoint='learning244'){
  const token=await access();
  if(!token)throw Error('Sign in first.');
  const response=await fetch(project+'/rest/v1/rpc/academy_'+endpoint,{
    method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000),
    headers:{apikey:publishable,Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({op,args})
  });
  if(!response.ok)throw Error('Access unavailable');
  return response.json();
}
function add(root,tag,text,cls){
  const node=document.createElement(tag);
  if(text!=null)node.textContent=text;
  if(cls)node.className=cls;
  root.append(node);
  return node;
}
function button(root,label,fn,cls){
  const b=add(root,'button',label,cls);
  b.type='button';
  b.onclick=()=>{if(!b.disabled&&!window.inMatch)fn()};
  return b;
}
function input(root,label,type='text'){
  const field=add(root,'label',label);
  const box=add(field,'input');
  box.type=type;box.required=true;
  return box;
}
function metric(root,s){
  const grid=add(root,'dl',null,'metrics');
  for(const [name,value] of [['Lessons',s.lessons+' / '+lessons.length],['Puzzles solved',s.puzzles],['Last study',s.last||'No activity']]){
    const pair=add(grid,'div');add(pair,'dt',name);add(pair,'dd',value);
  }
  add(root,'small','Counts lesson quizzes and puzzles from finished timed runs. Dates use UTC.');
}
function controls(root){return add(root,'div',null,'actions')}
let dialog,content,status,tab,sequence=0,timeout;
function close(){
  sequence++;clearTimeout(timeout);
  if(dialog?.open)dialog.close();
  dialog?.remove();dialog=content=status=null;
}
function reset(){
  sequence++;clearTimeout(timeout);
  delete content.dataset.practice247;
  content.replaceChildren();status.textContent='';
  dialog.scrollTop=0;
}
function expire(){
  clearTimeout(timeout);
  timeout=setTimeout(close,120000);
}
async function load(op='read',args={},message=''){
  reset();const ticket=sequence;
  status.textContent='Checking access…';
  try{
    const data=await request(op,args);
    if(ticket!==sequence)return;
    draw(data);status.textContent=message;
  }catch{
    if(ticket!==sequence)return;
    status.textContent=op==='read'?'Unable to load learning access. Check your connection and sign in again.':
      'Change could not be confirmed. Check the student, assignment and permissions, then refresh before retrying.';
    button(content,'Refresh',()=>load());
  }
}
function open(personal=false){
  if(!signedIn()||window.inMatch||dialog)return;
  tab='student';
  dialog=add(document.body,'dialog',null,'learning244');
  dialog.setAttribute('aria-label',personal?'My records':'Family and coaching');
  const top=add(dialog,'header');
  add(top,'strong',personal?'My records · Free':'Family & coaching');
  button(top,'Close',close);
  dialog.oncancel=e=>{e.preventDefault();close()};
  status=add(dialog,'p',null,'notice');status.setAttribute('role','status');
  content=add(dialog,'div',null,'body244');
  dialog.showModal();personal?records():load();
}
async function verify(){
  reset();const ticket=sequence;status.textContent='Checking authenticator…';
  try{
    const factor=await beginLearningFactor();
    if(ticket!==sequence)return;
    status.textContent='';
    add(content,'h2',factor.secret?'Set up your authenticator':'Verify your account');
    if(factor.secret){
      const source=factor.qr;
      if(source){
        const box=add(content,'div',null,'enroll247');
        add(box,'p','On another device, open your authenticator app and scan this QR code.');
        const image=add(box,'img');
        image.alt='Scan with your authenticator to add GM Academy';
        image.onerror=()=>{box.textContent='QR unavailable. Use the manual key below.'};
        image.src=source;
      }else add(content,'p','QR unavailable. Use the manual key below.');
      add(content,'strong','Manual setup key');
      add(content,'p','On this device, add a time-based account in your authenticator and enter the key below. Keep the QR code, key and verification codes private.');
      add(content,'code',factor.secret);
    }
    const code=input(content,'Six-digit code');
    code.autocomplete='one-time-code';code.inputMode='numeric';code.maxLength=6;
    const submit=button(content,'Verify',async()=>{
      if(!/^\d{6}$/.test(code.value)){status.textContent='Enter six digits.';return}
      submit.disabled=true;
      try{
        await verifyLearningFactor(factor.id,code.value);
        if(ticket===sequence)load('read',{},'Authenticator verified.');
      }catch{
        if(ticket===sequence){submit.disabled=false;status.textContent='Verification failed. Use a new code or sign in again.'}
      }
    },'primary');
    code.onkeydown=e=>{if(e.key==='Enter')submit.click()};
    if(!factor.secret)code.focus();button(content,'Back',()=>load());expire();
  }catch{if(ticket===sequence){status.textContent='Authenticator unavailable. Check your connection or contact support.';button(content,'Back',()=>load())}}
}
function assignment(root,l,t){
  const box=add(root,'div',null,'editor');
  const label=add(box,'label','Lesson');
  const select=add(label,'select');
  for(const c of lessons)add(select,'option',c.title).value=c.slug;
  if(t)select.value=t.lesson;
  const due=input(box,'Due date','date');
  due.value=t?.due||new Date(Date.now()+604800000).toISOString().slice(0,10);
  button(box,t?'Save changes':'Assign lesson',()=>{
    if(!due.reportValidity())return;
    load(t?'edit':'assign',{id:l.id,task:t?.id,due:due.value,lesson:select.value},'Assignment saved.');
  },'primary');
}
async function practice(c,personal=false){
  reset();const ticket=sequence;
  if(personal)content.dataset.practice247='true';
  button(content,personal?'Back to records':'Back to assignments',()=>personal?records():load());
  const root=add(content,'div');
  try{
    const {drill}=await import('./practice243.js');
    if(ticket!==sequence)return;
    drill(root,c,(_,actions)=>save(c,actions));
  }catch{if(ticket===sequence)status.textContent='Lesson unavailable. Reconnect and try again.'}
}
const confirmations=new Map();
function confirmLesson(id){
 const entry=confirmations.get(id);
 if(!entry)return;
 confirmations.delete(id);
 entry.feedback.textContent='Lesson recorded.';
 entry.retry?.remove();
}
async function save(c,actions,id=crypto.randomUUID()){
  if(!c||!signedIn())return;
  const feedback=add(actions,'span','Saving lesson…');
  const entry={feedback};
  feedback.setAttribute('role','status');
  confirmations.set(id,entry);
  try{
    if(!await devices.submit('solve',{lesson:c.slug,move:c.uci,answer:c.right},id))throw Error();
    confirmLesson(id);
  }catch{
    if(!confirmations.has(id))return;
    feedback.textContent=devices?.status()||'Lesson did not sync.';
    entry.retry=button(actions,'Retry sync',()=>{feedback.remove();entry.retry.remove();save(c,actions,id)});
  }
}
function linkCard(l,admin=false){
  const card=add(content,'article');
  add(card,'h3',admin?l.adult+' → '+l.student:l.mine?l.adult:l.student);
  add(card,'small',l.kind+' · '+(l.active?'Connected':'Expires '+new Date(l.expires).toLocaleString()));
  if(!l.active&&!admin){
    add(card,'p',l.kind==='parent'?'Only lesson totals, puzzle totals and last study day will be shared.':
      'The coach can view learning totals, assign lessons and see completion of their own assignments.');
    if(l.accepted)add(card,'p','Waiting for the other person to accept.');
    else button(card,'Accept invitation',()=>load('accept',{id:l.id},'Invitation accepted.'),'primary');
  }
  if(!admin&&l.summary)metric(card,l.summary);
  if(!admin&&l.active&&l.kind==='coach'){
    for(const t of l.tasks||[]){
      const c=lessonFor(t.lesson);if(!c)continue;
      const row=add(card,'section',null,'task244');
      add(row,'strong',c.title);add(row,'small',t.done?'Completed':'Due '+t.due);
      if(l.mine)button(row,t.done?'Practice again':'Start lesson',()=>practice(c),'primary');
      else if(!t.done){
        const edit=add(row,'details');add(edit,'summary','Edit assignment');assignment(edit,l,t);
      }
    }
    if(l.owner)assignment(card,l);
    else if(!l.tasks?.length)add(card,'p','No lessons assigned yet.');
  }
  button(card,l.active?'Disconnect':'Cancel invitation',()=>{
    if(confirm('End this connection? Shared access and its assignments will be removed.'))load('unlink',{id:l.id},'Connection removed.');
  },'quiet');
}
function manage(data){
  if(!data.recent){button(content,'Verify to manage access',verify,'primary');return}
  add(content,'p','Check adult eligibility and coach credentials or guardianship separately. Never request ID documents through chat.');
  for(const r of data.roles.filter(r=>!r.mine)){
    const card=add(content,'article');add(card,'h3',r.name+' · '+r.kind);
    const args={kind:r.kind,person:r.person,reviewed:true};
    if(!r.approved){
      button(card,'Approve role',()=>{
        if(confirm('Have you verified this adult and their eligibility for this role?'))load('approve',args,'Role approved.');
      },'primary');
    }else{
      const student=input(card,'Exact student username');student.maxLength=20;
      button(card,'Invite both accounts',()=>{
        if(student.reportValidity()&&confirm('Confirm you verified the relationship and any required guardian permission for '+student.value+'.'))
          load('invite',{...args,student:student.value.trim()},'Both accounts can accept for 24 hours.');
      },'primary');
    }
    button(card,r.approved?'Revoke role':'Decline request',()=>{
      if(confirm('Remove this role and all its connections?'))load('remove',args,'Role removed.');
    },'quiet');
  }
  if(!data.roles.length)add(content,'p','No requests yet.');
  add(content,'h3','Connections');data.links.forEach(l=>linkCard(l,true));
}
function draw(d){
  expire();
  const nav=controls(content);
  const tabs={student:'Student',parent:'Parent',coach:'Coach'};
  if(d.staff)tabs.manage='Manage access';
  if(!Object.hasOwn(tabs,tab))tab='student';
  for(const [key,label] of Object.entries(tabs)){
    const b=button(nav,label,()=>{tab=key;load()});
    b.setAttribute('aria-pressed',String(key===tab));
  }
  add(content,'h2',tab==='student'?'My learning':tab==='manage'?tabs.manage:tabs[tab]+' dashboard');
  if(tab==='manage')manage(d);
  else if(tab==='student'){
    metric(content,d.summary);
    add(content,'h3','Invitations & assignments');
    const rows=d.links.filter(l=>l.mine);
    if(!rows.length)add(content,'p','No invitations yet. Approved connections appear here for your review.');
    rows.forEach(l=>linkCard(l));
    if(!d.strong)button(content,'Set up or verify authenticator',verify);
  }else if(!d.strong){
    add(content,'p','Verify with an authenticator to request or use adult access. Your personal training stays available.');
    button(content,'Verify account',verify,'primary');
  }else{
    const role=d.roles.find(r=>r.mine&&r.kind===tab);
    if(!role){
      add(content,'p','Free for verified adults. An administrator reviews eligibility and each student relationship. Both accounts must agree before progress is shared.');
      button(content,'Request '+tab+' access',()=>load('request',{kind:tab},'Request submitted.'),'primary');
    }else if(!role.approved)add(content,'p','Your request is awaiting administrator review.');
    else{
      const rows=d.links.filter(l=>l.owner&&l.kind===tab);
      if(!rows.length)add(content,'p','No students connected. Contact Academy support with the student username to request a reviewed invitation.');
      rows.forEach(l=>linkCard(l));
    }
  }
  const foot=controls(content);button(foot,'Refresh',()=>load());
  add(foot,'small',d.name+' · 100% free');
}
document.addEventListener('click',e=>{if(e.target.closest('[data-learning244]'))open()});
window.addEventListener('lessonSolved244',e=>save(lessonFor(e.detail.slug),e.detail.actions));
for(const event of ['visit','pagehide','identityChanged'])window.addEventListener(event,close);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!content?.dataset.practice247&&!dialog?.querySelector('[autocomplete="one-time-code"]'))close()});

let offlineTicket=0;
function offlinePractice(ticket){
 if(ticket!==sequence||!signedIn())return;
 offlineTicket=ticket;
 status.textContent=devices?.status()||'Offline · Your cloud records will refresh when you reconnect.';
 add(content,'h2','Practice offline');
 add(content,'p','Keep this tab open. Your moves and completed lessons will sync when you reconnect.');
 for(const c of lessons)button(controls(content),c.title,()=>practice(c,true));
 button(controls(content),'Refresh records',()=>records());
}
async function records(op='read',args={},message=''){
 reset();const ticket=sequence;
 if(!navigator.onLine&&op==='read')return offlinePractice(ticket);
 status.textContent='Loading your records…';
 try{
  if(devices)await devices.sync();
  if(ticket!==sequence)return;
  const [d,activity]=await Promise.all([request(op,args,'records245'),devices?send246('recent',{owner}).catch(()=>null):null]);
  if(ticket!==sequence)return;
  status.textContent=[message,devices?.status()].filter(Boolean).join(' ');
  const topics=d.topics||[];
  const course=d.progress;
  add(content,'h2','Practice plan');
  add(content,'p',course.completed_lessons+' of '+course.total_lessons+' lessons complete · '+d.solved+' correct practice moves tracked');
  const meter=add(content,'progress');
  meter.max=course.total_lessons||1;meter.value=course.completed_lessons;
  meter.setAttribute('aria-label','Course progress');
  const due=(d.due||[]).map(lessonFor).filter(Boolean);
  const daily=lessons[Math.floor(Date.now()/86400000)%lessons.length];
  const recommended=due[0]||daily;
  const start=c=>practice(c,true);
  if(topics.includes('weekly_report')){
   const week=add(content,'article');
   add(week,'strong','Last 7 days');
   add(week,'p',d.weeklyGames+' finished online games · '+d.week+' practice moves');
  }
  if(topics.includes('daily_puzzle'))button(content,'Today’s position · '+daily.title,()=>start(daily));
  const row=controls(content);
  button(row,(due.length?'Review due · ':'Practice · ')+recommended.title,()=>start(recommended),'primary');
  const more=add(content,'details');add(more,'summary','All practice lessons');
  for(const c of lessons)button(controls(more),c.title,()=>start(c));
  if(activity){
   const log=add(content,'details');
   add(log,'summary','Recent puzzle and lesson attempts');
   for(const item of activity.recent||[])add(log,'p',new Date(item.received).toLocaleString()+' · '+(lessonFor(item.title)?.title||item.title||'Puzzle')+' · '+(item.solved==='true'?'Correct':'Tried'));
   if(!activity.recent?.length)add(log,'p','Your next attempts will appear here.');
  }
  add(content,'h2','Recent online games');
  if(!d.games?.length)add(content,'p','Completed online games will appear here.');
  for(const g of d.games||[]){
   const line=add(content,'article');
   add(line,'strong',new Date(g.finished_at).toLocaleDateString()+' · '+g.side+' · '+g.result);
   const buttons=controls(line);
   let loaded=null;
   async function replay(){
    if(loaded)return loaded;
    const moves=await request('moves',{id:g.id},'records245');
    if(!Array.isArray(moves))throw Error();
    const game=new Chess();
    for(const move of moves)if(!play(game,move))throw Error();
    loaded=game;return game;
   }
   if(typeof window.academyReview==='function')button(buttons,'Review game',async()=>{
    try{
     const game=await replay();
     if(ticket!==sequence||window.inMatch||!signedIn())return;
     if(!game.history().length){status.textContent='No moves to review.';return}
     const pgn=game.pgn();
     close();window.academyReview(pgn,g.side==='white'?'w':'b');
    }catch{if(ticket===sequence)status.textContent='Game unavailable. Reconnect and try again.'}
   });
   const toggle=button(buttons,'Show moves',async()=>{
    if(line.querySelector('p')){line.querySelector('p').remove();toggle.textContent='Show moves';return}
    toggle.disabled=true;
    try{
     const game=await replay();
     if(ticket!==sequence)return;
     add(line,'p',game.history().map((s,i)=>(i%2?'':(i/2+1)+'. ')+s).join(' ')||'No moves played.');
     toggle.textContent='Hide moves';
    }catch{if(ticket===sequence)status.textContent='Moves unavailable. Try again.'}
    finally{toggle.disabled=false}
   });
  }
  add(content,'h2','Saved engine reviews');
  if(!d.notes?.length)add(content,'p','Completed game reviews sync here automatically.');
  for(const n of d.notes||[]){
   const card=add(content,'article');add(card,'small',new Date(n.created_at).toLocaleDateString());add(card,'p',n.advice);
  }
  add(content,'h2','Free updates');
  add(content,'p','Choose what appears here when you open your records. No emails or charges.');
  for(const [topic,label] of [['weekly_report','Weekly summary'],['daily_puzzle','Daily practice']]){
   const on=topics.includes(topic);
   const b=button(controls(content),label+(on?' · On':' · Off'),()=>records('preference',{topic,enabled:!on},label+(!on?' enabled.':' disabled.')));
   b.setAttribute('aria-pressed',String(on));
  }
  button(controls(content),'Refresh records',()=>records());
 }catch{
  if(ticket!==sequence)return;
  if(!navigator.onLine&&op==='read')return offlinePractice(ticket);
  status.textContent='Records unavailable. Your existing progress is unchanged.';
  button(content,'Retry',()=>records());
 }
}
document.addEventListener('click',e=>{if(e.target.closest('[data-records245]'))open(true)});
window.addEventListener('move245',e=>{
 if(signedIn()&&lessonFor(e.detail.slug))devices?.submit('attempt',e.detail,e.detail.id).catch(()=>{});
});
window.addEventListener('review245',e=>{
 if(!signedIn())return;
 const {root,rows,side,summary}=e.detail;
 const save=button(root,'Save review to my records',async()=>{
  save.disabled=true;
  try{
   const game=new Chess(rows[0].fen);
   const moves=rows.map(r=>{
    const move=play(game,r.played);
    if(!move)throw Error();
    return {uci:r.played,san:move.san};
   });
   if(!await devices.submit('review',{moves,pgn:game.pgn(),side:side==='w'?'white':'black',summary}))throw Error();
   save.textContent='Review saved';
  }catch{save.disabled=false;save.textContent='Review not saved · Retry'}
 });
});

const owner=window.academyLocalProfile;
const send246=(op,args)=>request(op,args,'sync246');
const devices=owner&&owner!=='guest'?linkDevices(owner,send246,()=>signedIn()&&window.academyLocalProfile===owner,localStorage,confirmLesson):null;
if(devices){
 const resume=()=>{
  if(document.hidden||window.inMatch||!signedIn())return;
  for(const [id,entry] of confirmations)if(!entry.feedback.isConnected)confirmations.delete(id);
  if(navigator.onLine&&offlineTicket&&offlineTicket===sequence&&dialog?.open)return records();
  devices.sync();
 };
 window.addEventListener('archive246',({detail})=>{
   if(detail.owner===owner)devices.submit(detail.op,detail.data,detail.key).catch(()=>{});
 });
 window.addEventListener('completed246',({detail:{rows,side,depth}})=>{
   if(!signedIn()||!rows?.length||window.inMatch)return;
   try{
    const game=new Chess(rows[0].fen);
    const moves=rows.map(r=>({uci:r.played,san:play(game,r.played).san}));
    const {summary}=extract(rows,side,depth);
    devices.submit('review',{moves,pgn:game.pgn(),side:side==='w'?'white':'black',summary}).catch(()=>{});
   }catch{}
 });
 for(const event of ['online','focus','pageshow','syncReady99'])window.addEventListener(event,resume);
 window.addEventListener('visit',e=>{if(e.detail==='home')resume()});
 document.addEventListener('visibilitychange',resume);
 setInterval(resume,45000);
 resume();
}
