import {linkDevices} from './devices246.js';
import {extract} from './study243.mjs';
import * as account330 from './account.js?v=220';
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
  for(const [name,value] of [['Lessons',s.lessons+' / '+lessons.length],['Timed score',s.puzzles],['Last study',s.last||'No activity']]){
    const pair=add(grid,'div');add(pair,'dt',name);add(pair,'dd',value);
  }
  add(root,'small','Lesson quizzes and total score from completed timed runs. Last study includes only those activities. Dates use UTC.');
}
function controls(root){return add(root,'div',null,'actions')}
let dialog,content,status,tab,sequence=0,timeout;

// A signal contains no student data. Re-read permissions on every notification.
let stopDesk;
function watchDesk255(show,unavailable,state){
 let socket,heartbeat,retry,debounce,closed=false,busy=false,again=false,revision=0,ref=0,live=false;
 function refresh(invalidate=false){
  if(closed)return;
  if(invalidate){revision++;unavailable()}
  clearTimeout(debounce);
  debounce=setTimeout(read,140);
 }
 async function read(){
  if(closed)return;
  if(busy){again=true;return}
  busy=true;
  const ticket=revision;
  try{
   const rows=await request('read',{},'desk255');
   if(!closed&&ticket===revision){
    show(rows);
    state(live?'Live · Connected':'Checking every 30 seconds');
   }
  }catch{
   if(!closed){unavailable();state('Unable to verify access · Retrying')}
  }finally{
   busy=false;
   if(again&&!closed){again=false;refresh()}
  }
 }
 function lost(){
  if(closed)return;
  live=false;clearInterval(heartbeat);clearTimeout(retry);
  if(socket){socket.onclose=null;socket.close();socket=null}
  state('Reconnecting…');refresh(true);
  retry=setTimeout(connect,6500);
 }
 async function connect(){
  try{
   const token=await access();
   if(closed)return;
   if(!token||!signedIn()||window.inMatch)throw Error();
   const ws=socket=new WebSocket(project.replace(/^https:/,'wss:')+'/realtime/v1/websocket?apikey='+encodeURIComponent(publishable)+'&vsn=1.0.0');
   const topic='realtime:coach255';
   const send=(event,payload,channel=topic)=>ws.send(JSON.stringify({topic:channel,event,payload,ref:String(++ref)}));
   let last=Date.now();
   ws.onopen=()=>{
    if(ws!==socket||closed)return;
    send('phx_join',{access_token:token,config:{broadcast:{ack:false,self:false},presence:{key:'',enabled:false},postgres_changes:[
     {event:'INSERT',schema:'public',table:'coach_signal255'},
     {event:'UPDATE',schema:'public',table:'coach_signal255'}
    ]}});
   };
   heartbeat=setInterval(()=>{
    if(Date.now()-last>50000||ws.readyState!==1)return lost();
    send('heartbeat',{},'phoenix');
   },20000);
   ws.onmessage=e=>{
    if(closed||ws!==socket)return;
    let m;try{m=JSON.parse(e.data)}catch{return}
    last=Date.now();
    if(m.event==='phx_error'||m.event==='phx_close'||m.payload?.status==='error')return lost();
    if(m.event==='system'&&m.payload?.extension==='postgres_changes'&&m.payload.status==='ok'){
     live=true;refresh();
    }
    if(m.event==='postgres_changes')refresh(true);
   };
   ws.onclose=lost;
  }catch{lost()}
 }
 const tick=setInterval(()=>refresh(),30000);
 const offline=()=>{refresh(true);state('Offline · Waiting for connection')};
 window.addEventListener('offline',offline);
 connect();refresh();
 return ()=>{
  closed=true;clearTimeout(debounce);clearInterval(tick);clearTimeout(retry);clearInterval(heartbeat);
  window.removeEventListener('offline',offline);
  if(socket){socket.onclose=null;socket.close()}
 };
}
function desk255(){
 const top=controls(content),badge=add(top,'small','Connecting…');
 badge.setAttribute('role','status');
 const filter=button(top,'Needs review',()=>{only=!only;render()});
 const count=add(content,'small'),list=add(content,'div');
 let only=false,rows=[],previous='';
 function render(){
  filter.setAttribute('aria-pressed',String(only));
  const today=new Date().toISOString().slice(0,10);
  const due=r=>r.tasks?.some(t=>!t.done&&t.due<=today);
  const recent=r=>r.review&&Date.parse(r.review)>Date.now()-7*86400000;
  const flagged=r=>Boolean(due(r)||recent(r));
  const n=rows.filter(flagged).length;
  count.textContent=rows.length+' connected · '+n+' with a lesson due or review saved in the last 7 days';
  list.replaceChildren();
  for(const r of rows.filter(x=>!only||flagged(x)).sort((a,b)=>Number(flagged(b))-Number(flagged(a))||String(b.last||'').localeCompare(String(a.last||'')))){
   linkCard({...r,kind:'coach',active:true,owner:true},false,list);
   const card=list.lastElementChild,box=document.createElement('section');
   card.querySelector('small').after(box);
   if(due(r))add(box,'strong','Assignment due');
   if(r.review)add(box,'small','Latest review saved · '+new Date(r.review).toLocaleString());
   if(r.attempts){
    add(box,'strong',r.correct+' / '+r.attempts+' correct · Recent recorded puzzles');
    const meter=add(box,'progress');meter.max=r.attempts;meter.value=r.correct;
    meter.style.width='100%';meter.setAttribute('aria-label','Recent puzzle accuracy');
    if(r.topic)add(box,'small','Practice theme · '+r.topic);
   }else add(box,'small','No recorded puzzle attempts yet.');
   const rating=r.rating;
   add(box,'p','Discuss after play · '+(rating==null||rating<1000?'What was under attack? Which piece needed protection?':rating<1600?'Which two moves did you consider? What was the strongest reply to each?':'Where did your evaluation change? Test your line against the most forcing reply.'));
  }
  if(only&&!n)add(list,'p','No students need review right now.');
 }
 stopDesk=watchDesk255(data=>{
  const next=JSON.stringify(data);
  if(next===previous)return;
  rows=data;previous=next;render();
 },()=>{previous='';rows=[];count.textContent='';list.replaceChildren()},label=>{badge.textContent=label});
}

function close(){
  stopDesk?.();stopDesk=null;
  sequence++;clearTimeout(timeout);
  if(dialog?.open)dialog.close();
  dialog?.remove();dialog=content=status=null;
}
function reset(){
  stopDesk?.();stopDesk=null;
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
function linkCard(l,admin=false,root=content){
  const card=add(root,'article');
  add(card,'h3',admin?l.adult+' → '+l.student:l.mine?l.adult:l.student);
  add(card,'small',l.kind+' · '+(l.active?'Connected':'Expires '+new Date(l.expires).toLocaleString()));
  if(!l.active&&!admin){
    add(card,'p',l.kind==='parent'?'Parents see learning totals, last study day and files you choose to share.':
      'The coach can see live learning totals, recent puzzle accuracy, practice theme and saved review time, assign lessons and see completion of their own assignments and exchange selected files.');
    if(l.accepted)add(card,'p','Waiting for the other person to accept.');
    else button(card,'Accept invitation',()=>load('accept',{id:l.id},'Invitation accepted.'),'primary');
  }
  if(!admin&&l.summary)metric(card,l.summary);
  const tasks=new Map();
  if(!admin&&l.active&&l.kind==='coach'){
    for(const t of l.tasks||[]){
      const c=lessonFor(t.lesson);if(!c)continue;
      const row=add(card,'section',null,'task244');
      tasks.set(t.id,row);
      add(row,'strong',c.title);add(row,'small',t.done?'Completed':'Due '+t.due);
      if(l.mine)button(row,t.done?'Practice again':'Start lesson',()=>practice(c),'primary');
      else if(!t.done){
        const edit=add(row,'details');add(edit,'summary','Edit assignment');assignment(edit,l,t);
      }
    }
    if(l.owner)assignment(card,l);
    else if(!l.tasks?.length)add(card,'p','No lessons assigned yet.');
  }
  if(!admin&&l.active&&(l.mine||l.owner)){
    const host=add(card,'div',null,'family263');
    const current=()=>host.isConnected&&signedIn()&&!window.inMatch&&window.academyLocalProfile===owner;
    import('./family263.mjs').then(({mount})=>{
      if(current())mount(host,l,{add,button,lessonFor,tasks,current,
        rpc:(op,args={})=>request(op,{...args,id:l.id,owner},'family263')});
    }).catch(()=>{if(current())add(host,'small','Reconnect to open sharing settings and progress details.')});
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
const collections={
 lessons:['Lessons',50,'pdf mp4 png jpg jpeg webp txt pgn json'],
 puzzles:['Puzzles',5,'json txt pgn png webp'],
 'student-uploads':['Student uploads',10,'txt pgn png jpg jpeg webp'],
 'coach-materials':['Coach materials',25,'pdf txt pgn png jpg jpeg webp']
};
const types={pdf:'application/pdf',mp4:'video/mp4',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',txt:'text/plain',pgn:'application/x-chess-pgn',json:'application/json'};
async function validFile285(file,ext){
 const bytes=new Uint8Array(await file.slice(0,4096).arrayBuffer());
 const starts=(signature,offset=0)=>signature.every((n,i)=>bytes[offset+i]===n);
 switch(ext){
  case 'png':return starts([137,80,78,71,13,10,26,10]);
  case 'jpg':case 'jpeg':return starts([255,216,255]);
  case 'webp':return starts([82,73,70,70])&&starts([87,69,66,80],8);
  case 'pdf':return starts([37,80,68,70,45]);
  case 'mp4':return starts([102,116,121,112],4);
  case 'json':case 'txt':case 'pgn':{
   if(bytes.includes(0)||starts([77,90])||starts([37,80,68,70]))return false;
   const text=new TextDecoder().decode(bytes);
   if(/^\s*<(?:!doctype|html|script|svg)\b/i.test(text))return false;
   if(ext==='json' && file.size<=1048576){
    try{JSON.parse(await file.text())}catch{return false}
   }
   return true;
  }
  default:return false;
 }
}
function files(d){
 const user=window.academyLocalProfile;
 const current=()=>signedIn()&&window.academyLocalProfile===user&&tab==='files'&&!!dialog?.open&&!window.inMatch;
 const nav=controls(content),panel=add(content,'section',null,'files247');
 const choices=[];
 for(const [key,[label]] of Object.entries(collections)){
   const b=button(nav,label,()=>show(key));choices.push([key,b]);
 }
 let serial=0;
 async function show(bucket,cursors=[''],message=''){
   const id=++serial,live=()=>id===serial&&current()&&panel.isConnected;
   for(const [key,b] of choices)b.setAttribute('aria-pressed',String(key===bucket));
   panel.replaceChildren();expire();
   const [label,max,extensions]=collections[bucket];
   const library=['lessons','puzzles'].includes(bucket);
   const coach=bucket==='coach-materials';
   const writer=library?d.staff&&d.strong:!coach||d.strong&&d.roles.some(r=>r.mine&&r.approved&&r.kind==='coach');
   const links=d.links.filter(l=>l.active&&(l.mine||l.owner));
   const destinations=library?[['drafts','Draft · Staff only'],['published','Publish to all members']]:
    [['private','Private · Only me'],...links.filter(l=>coach?l.owner&&l.kind==='coach':l.mine).map(l=>[l.id,coach?'Student · '+l.student:l.kind+' · '+l.adult])];
   add(panel,'h3',label);
   const notice=add(panel,'p',message||'Loading files…');notice.setAttribute('role','status');
   async function send(path,method,body,mime){
     const token=await access();
     if(!token||!live())throw Error();
     const res=await fetch(project+path,{method,body,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(90000),
      headers:{apikey:publishable,Authorization:'Bearer '+token,...(mime?{'Content-Type':mime}:{}),...(path.startsWith('/storage/')?{'Cache-Control':'no-store'}:{})}});
     if(!res.ok||!live())throw Error();
     return res;
   }
   const base='/storage/v1/object/'+bucket;
   let busy=false;
   function action(root,title,run,css){
    return button(root,title,async()=>{
     if(busy||!live())return;
     busy=true;expire();notice.textContent=title+'…';
     try{await run()}catch{if(live())notice.textContent='Could not confirm this action. Refresh to check your files and access before retrying.'}
     finally{busy=false}
    },css);
   }
   if(writer){
    const card=add(panel,'article');
    const dest=add(add(card,'label','Destination'),'select');
    for(const [key,name] of destinations)add(dest,'option',name).value=key;
    const file=input(card,'Choose a file · Up to '+max+' MiB','file');
    file.accept=extensions.split(' ').map(e=>'.'+e).join(',');
    add(card,'small',extensions.toUpperCase()+' · Use chess materials only. Leave out personal details and IDs. Recipients can keep downloads.');
    action(card,'Upload',async()=>{
     const f=file.files[0],ext=f?.name.split('.').pop().toLowerCase();
     if(!f||!f.size||f.size>max*1048576||!extensions.split(' ').includes(ext)){
      notice.textContent='Choose a nonempty file of an allowed type within the size limit.';return;
     }
     if(!await validFile285(f,ext)){notice.textContent='The file contents do not match the selected format.';return}
     if(!live()||file.files[0]!==f)return;
     const target=dest.value;
     if(!['private','drafts'].includes(target)&&!confirm('Share '+f.name+' with '+dest.selectedOptions[0].textContent+'?')){notice.textContent='Upload cancelled.';return}
     const stem=f.name.replace(/\.[^.]*$/,'').replace(/[^a-zA-Z0-9_-]+/g,'-').slice(0,60)||'chess';
     const name=stem+'-'+crypto.randomUUID().slice(0,12).replace('-','')+'.'+ext;
     const path=(library?'':user+'/')+target+'/'+name;
     await send(base+'/'+path,'POST',f.size<=1048576?await f.arrayBuffer():f,types[ext]);
     if(live())show(bucket,[''],'Uploaded '+name);
    },'primary');
   }else if(library&&!d.strong)button(panel,'Staff · Verify to publish',verify);
   const list=add(panel,'div');
   const refresh=()=>show(bucket,cursors);
   try{
    const rows=await (await send('/rest/v1/rpc/academy_files247','POST',JSON.stringify({bucket,after_name:cursors.at(-1)}),'application/json')).json();
    if(!live())return;
    if(!message&&notice.textContent==='Loading files…')notice.textContent=rows.length?'': 'No files here yet.';
    for(const row of rows.slice(0,20)){
     const path=row.path,parts=path.split('/'),name=parts.at(-1),scope=parts.at(-2);
     const l=links.find(x=>x.id===scope);
     const who=library?scope:scope==='private'?'Only me':l?(row.mine?'Shared with ':'From ')+(l.mine?l.adult:l.student):'Disconnected';
     const card=add(list,'article');
     add(card,'strong',name);add(card,'small',who+' · '+Math.ceil(row.bytes/1024)+' KB · '+new Date(row.added).toLocaleDateString());
     const bar=controls(card);
     action(bar,'Download',async()=>{
      const data=await (await send(base+'/'+path+'?request='+crypto.randomUUID(),'GET')).blob();
      if(!live())return;
      const ext=name.split('.').pop().toLowerCase();
      if(!data.size||data.size>max*1048576||!extensions.split(' ').includes(ext)||
        !await validFile285(data,ext)){
       notice.textContent='Could not verify this file. Ask the uploader to check the format.';return;
      }
      if(!live())return;
      const a=add(card,'a');a.href=URL.createObjectURL(data);a.download=name;a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);notice.textContent='Download started.';
     });
     if(library?writer:row.mine)action(bar,'Delete',async()=>{
      if(!confirm('Permanently delete '+name+' for everyone?')){notice.textContent='';return}
      const deleted=await (await send(base,'DELETE',JSON.stringify({prefixes:[path]}),'application/json')).json();
      if(!deleted.some(x=>x.name===path))throw Error();
      if(live())show(bucket,cursors,'Deleted '+name);
     });
    }
    const bar=controls(list);
    if(cursors.length>1)button(bar,'Previous files',()=>show(bucket,cursors.slice(0,-1)));
    if(rows.length>20)button(bar,'Next files',()=>show(bucket,[...cursors,rows[19].path]));
   }catch{if(live())notice.textContent='File list unavailable. Check your connection and refresh.'}
   if(live())button(panel,'Reload files',refresh);
 }
 show('lessons');
}

function draw(d){
  expire();
  const nav=controls(content);
  const tabs={student:'Student',parent:'Parent',coach:'Coach',files:'Files'};
  if(d.staff)tabs.manage='Manage access';
  if(!Object.hasOwn(tabs,tab))tab='student';
  for(const [key,label] of Object.entries(tabs)){
    const b=button(nav,label,()=>{tab=key;load()});
    b.setAttribute('aria-pressed',String(key===tab));
  }
  add(content,'h2',tab==='student'?'My learning':tab==='files'?'Academy files':tab==='manage'?tabs.manage:tabs[tab]+' dashboard');
  if(tab==='files')files(d);
  else if(tab==='manage')manage(d);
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
      if(tab==='coach')desk255();
      rows.filter(l=>tab!=='coach'||!l.active).forEach(l=>linkCard(l));
    }
  }
  const foot=controls(content);button(foot,'Refresh',()=>load());
  add(foot,'small',d.name+' · 100% free');
}
document.addEventListener('click',e=>{if(e.target.closest('[data-learning244]'))open()});
window.addEventListener('lessonSolved244',e=>save(lessonFor(e.detail.slug),e.detail.actions));
for(const event of ['visit','pagehide','identityChanged'])window.addEventListener(event,close);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&tab!=='files'&&!content?.dataset.practice247&&!dialog?.querySelector('[autocomplete="one-time-code"]'))close()});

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
let recordSnapshot286,reading286=false;
const recordKey286=(d,activity)=>JSON.stringify([d,activity,localStorage.getItem('gm84:'+owner+':modeHistory279')]);
async function refreshRecords286(){
 if(!recordSnapshot286||reading286||!dialog?.open||content.dataset.practice247||
   dialog.getAttribute('aria-label')!=='My records'||content.querySelector('details[open],textarea,input,select')||
   window.inMatch||document.hidden||!navigator.onLine||!signedIn()||owner!==window.academyLocalProfile)return;
 const ticket=sequence;
 reading286=true;
 try{
  const [d,a]=await Promise.all([request('read',{},'records245'),send246('recent',{owner})]);
  if(ticket!==sequence||!dialog?.open||window.inMatch||document.hidden||!signedIn()||
    owner!==window.academyLocalProfile||content.querySelector('details[open],textarea,input,select')||
    recordSnapshot286===recordKey286(d,a))return;
  const top=dialog.scrollTop;
  await records('read',{},'Synced across devices',[d,a]);
  if(dialog?.open)dialog.scrollTop=top;
 }catch{/* Keep the last confirmed records visible. */}
 finally{reading286=false}
}
async function records(op='read',args={},message='',snapshot286=null){
 recordSnapshot286=null;
 reset();const ticket=sequence;
 if(!navigator.onLine&&op==='read')return offlinePractice(ticket);
 status.textContent='Loading your records…';
 try{
  if(devices&&!snapshot286)await devices.sync();
  if(ticket!==sequence)return;
  const [d,activity]=snapshot286||await Promise.all([request(op,args,'records245'),devices?send246('recent',{owner}).catch(()=>null):null]);
  if(ticket!==sequence)return;
  status.textContent=[message,devices?.status()].filter(Boolean).join(' ');
  recordSnapshot286=recordKey286(d,activity);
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
  try{
   const history=JSON.parse(localStorage.getItem('gm84:'+owner+':modeHistory279')||'[]');
   if(history.length){
    const modes={three:'Three-check',hill:'King of the Hill',vision:'Vision Trainer',survival:'Survival',3:'Tactics Trial · 3 minutes',5:'Tactics Trial · 5 minutes'};
    const block=add(content,'details');
    add(block,'summary','Recent unrated practice · '+history.length);
    for(const item of history)add(block,'p',new Date(item.at).toLocaleString()+' · '+modes[item.mode]+' · '+item.detail);
   }
  }catch{/* Other records remain accessible if local storage is unavailable. */}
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
   const card=add(content,'article');add(card,'small',new Date(n.created_at).toLocaleDateString());const note=add(card,'p',n.advice);note.style.whiteSpace='pre-line';note.style.overflowWrap='anywhere';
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
export async function progress263(op,args={}){
 if(!owner||owner==='guest'||!signedIn()||window.inMatch||window.academyLocalProfile!==owner)throw Error('Sign in again.');
 const data=await request(op,{...args,owner},'progress263');
 if(!signedIn()||window.inMatch||window.academyLocalProfile!==owner)throw Error('Account changed.');
 return data;
}
async function send246(op,args){
 const confirmed=receipt=>{
  if(op==='review'&&receipt?.ack===args.key&&signedIn()&&owner===window.academyLocalProfile)
   window.dispatchEvent(new CustomEvent('savedDecision264',{detail:{key:args.key,data:args.data,receipt}}));
  return receipt;
 };
 // The existing outbox remains usable on older deployments and during Edge outages.
 if(op==='review'&&args.data?.feedback?.version===1&&args.data.result){
  try{
   const token=await access();
   if(!token||!signedIn()||window.inMatch||window.academyLocalProfile!==owner)throw Error();
   const response=await fetch(project+'/functions/v1/pgn-feedback',{
    method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000),
    headers:{apikey:publishable,Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify(args)
   });
   if(response.ok){const receipt=await response.json();if(receipt?.ack===args.key)return confirmed(receipt);throw Error()}
   if(response.status!==404&&response.status<500)throw new RangeError('Review rejected');
  }catch(e){if(e instanceof RangeError)throw e}
  if(!signedIn()||window.inMatch||window.academyLocalProfile!==owner)throw Error();
 }
 return confirmed(await request(op,args,'sync246'));
}
const devices=owner&&owner!=='guest'?linkDevices(owner,send246,()=>signedIn()&&window.academyLocalProfile===owner,localStorage,confirmLesson):null;
if(devices){
 let lastBatch330=-Infinity;
 // Old cached modules keep their original independent fallback checks.
 if(devices.preparePoll&&typeof account330.registerArchivePoll330==='function'){
  account330.registerArchivePoll330(owner,()=>{
   const ticket=devices.preparePoll();
   if(!ticket)return null;
   const started=performance.now();
   return {after:ticket.after,accept:async rows=>{
    await ticket.accept(rows);
    lastBatch330=started;
   }};
  });
 }
 const resume=()=>{
  if(document.hidden||window.inMatch||!signedIn())return;
  for(const [id,entry] of confirmations)if(!entry.feedback.isConnected)confirmations.delete(id);
  if(navigator.onLine&&offlineTicket&&offlineTicket===sequence&&dialog?.open)return records();
  devices.sync();
 };
 window.addEventListener('archive246',({detail})=>{
   if(detail.owner===owner)devices.submit(detail.op,detail.data,detail.key).catch(()=>{});
 });
 window.addEventListener('completed246',async({detail:{rows,side,depth,elo,result,engine,cached}})=>{
   if(!signedIn()||!rows?.length||window.inMatch)return;
   try{
    const game=new Chess(rows[0].fen);
    const moves=rows.map(r=>({uci:r.played,san:play(game,r.played).san}));
    const data={moves,pgn:game.pgn(),side:side==='w'?'white':'black',summary:extract(rows,side,depth).summary};
    if(engine&&rows.every(r=>r.bestU)){
     try{
      const {lesson253,profile}=await import('./report239.js');
      const {index}=profile(window.academyHome84?.rating,elo);
      const feedback=lesson253(rows,side,index,depth);
      if(feedback){
       data.feedback=feedback;
       data.engine='Stockfish 19 '+engine;
       data.start=rows[0].fen;
       // Cached reviews must sync directly, including on a device without the Edge service.
       if(!cached&&['1-0','0-1','1/2-1/2'].includes(result))data.result=result;
       data.summary=[rows.filter(r=>r.side===side).length+' moves reviewed · '+feedback.range+' · '+feedback.skill,feedback.summary,...feedback.moments.map(m=>m.number+m.san+' · '+m.question+' '+m.lesson),'Practice · '+feedback.drill].join('\n');
      }
     }catch{/* Retain the standard engine note if the optional module is offline. */}
    }
    if(signedIn()&&!window.inMatch&&window.academyLocalProfile===owner){
     const key=crypto.randomUUID();
     window.dispatchEvent(new CustomEvent('reviewKey264',{detail:{key,data,result,rows,side}}));
     devices.submit('review',data,key).catch(()=>{});
    }
   }catch{}
 });
 for(const event of ['online','focus','pageshow','syncReady99'])window.addEventListener(event,resume);
 window.addEventListener('visit',e=>{if(e.detail==='home')resume()});
 document.addEventListener('visibilitychange',resume);
 setInterval(()=>{
   if(document.hidden||window.inMatch||!navigator.onLine||!signedIn()||owner!==window.academyLocalProfile)return;
   if(performance.now()-lastBatch330>=5000)void devices.pull().catch(()=>{});
   void refreshRecords286();
 },5000);
 setInterval(resume,45000);
 resume();
}
