import {el} from './state84.js?v=84';
import {access,signedIn} from './account.js?v=220';
import {project,publishable} from './config.js?v=warm1';
import {mountCampaigns} from './campaigns265.mjs';
import {mountLeague} from './league265.mjs';
import {mountRetention,mountResults} from './retention265.mjs';

const owner=window.academyLocalProfile;
const online=()=>owner&&owner!=='guest'&&window.academyLocalProfile===owner&&signedIn()&&!window.inMatch;
function connection(area,current){
 return async(op,args={})=>{
  const valid=()=>online()&&current();
  if(!valid())throw Error('Account unavailable');
  const jwt=await access();
  if(!jwt||!valid())throw Error('Check sign-in');
  const res=await fetch(project+'/rest/v1/rpc/academy_'+area+'265',{
   method:'POST',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(14000),
   headers:{apikey:publishable,Authorization:'Bearer '+jwt,'Content-Type':'application/json'},
   body:JSON.stringify({op,args:{...args,owner}})
  });
  if(!res.ok||!valid())throw Error('Check session');
  const data=await res.json();
  if(!valid())throw Error('Account changed');
  return data;
 };
}
let cleanups=[],active;
function teardown(){
 for(const dispose of cleanups)dispose?.();
 cleanups=[];active=null;
}
function openRoute(id){
 if(id===active&&online())return;
 teardown();
 if(!online()||!['coach','account'].includes(id))return;
 const root=el(id);
 if(!root?.isConnected)return;
 active=id;
 const current=()=>active===id&&root.isConnected&&online();
 const options=area=>({rpc:connection(area,current),current});
 const mail=el(id==='coach'?'coachMail265':'accountMail265');
 if(mail)cleanups.push(mountCampaigns(mail,options('campaigns')));
 if(id==='account')return;
 cleanups.push(mountLeague(el('weeklyFive265'),options('league')));
 cleanups.push(mountRetention(el('studyTest265'),{
  ...options('retention'),
  openReview(){if(current())window.page('importGame')},
  openPractice(){
   if(!current())return;
   const b=el('start84');
   b.scrollIntoView({block:'center'});
   if(!b.disabled)b.click();
  }
 }));
}
window.addEventListener('visit',e=>openRoute(e.detail));
window.addEventListener('academyReady',()=>openRoute(window.academyViews?.current));
for(const name of ['identityChanged','liveStart'])window.addEventListener(name,teardown);
window.addEventListener('studyLink265',({detail})=>{
 if(!online()||!['coach','due','weekly','family','league','emails'].includes(detail))return;
 window.page('coach');
 openRoute('coach');
 if(!el('coach')?.isConnected)return;
 if(detail==='family'){
  el('support351').open=true;
  el('coach').querySelector('[data-learning244]')?.click();
  return;
 }
 const key={weekly:'summary257',league:'weeklyFive265',emails:'coachMail265',due:'apply264',coach:'plan84'}[detail];
 const target=el(key);
 if(!target)return;
 const panel=target.matches('details')?target:target.querySelector('details');
 if(!['due','coach'].includes(detail)&&panel)panel.open=true;
 const reveal=()=>{
  if(!online()||!target.isConnected)return;
  const parent=target.closest('.coachGroup351');
  if(parent)parent.open=true;
  target.scrollIntoView({block:'start'});
 };
 if(detail==='due'&&target.hidden){
  const wait=new MutationObserver(()=>{if(!target.hidden){wait.disconnect();reveal()}});
  wait.observe(target,{attributes:true,attributeFilter:['hidden']});
  setTimeout(()=>wait.disconnect(),15000);
 }else reveal();
});

function add(root,tag,copy,style){
 const e=document.createElement(tag);
 if(copy!=null)e.textContent=copy;
 if(style)e.className=style;
 root.append(e);
 return e;
}
function adminRequests(parent,current){
 const shell=add(parent,'details',null,'usageCard115 reviewAdults265');
 add(shell,'summary','Adult eligibility · Requests and approvals');
 const panel=add(shell,'div');
 const valid=()=>shell.open&&shell.isConnected&&current()&&online()&&!document.hidden;
 const rpc=connection('eligibility',valid);
 let seq=0,timer;
 function reset(){seq++;clearTimeout(timer);panel.replaceChildren()}
 function button(where,label,fn){
  const b=add(where,'button',label);b.type='button';b.onclick=()=>{if(valid())fn()};return b;
 }
 async function refresh(op='read',args={}){
  reset();
  if(!valid())return;
  const id=seq;
  const note=add(panel,'p','Verifying access…');note.setAttribute('role','status');
  try{
   const data=await rpc(op,args);
   if(!valid()||id!==seq||!Array.isArray(data.rows))return;
   note.textContent='Study email delivery is '+(data.delivery?'enabled.':'paused.')+' This review covers study emails and rankings only.';
   add(panel,'p','Confirm age 18+ only from an established, verified relationship. A player’s claim alone is insufficient. Never collect identity documents here. Approval expires after one year.');
   if(!data.rows.length)add(panel,'p','No pending requests or active staff approvals.');
   for(const row of data.rows){
    const entry=add(panel,'section',null,'decision265');
    add(entry,'strong',row.handle);
    add(entry,'p',row.state==='pending'?'Requested '+row.requested:'Approved through '+row.until_day);
    const decide=(op,title,extra={})=>{
     if(!confirm(title+' for '+row.handle+'?'))return;
     refresh(op,{token:row.token,...extra});
    };
    if(row.state==='pending'){
     const label=add(entry,'label'),check=add(label,'input');check.type='checkbox';
     label.append(' I have independently verified that this account holder is 18 or older.');
     const approve=button(entry,'Approve for one year',()=>{if(check.checked)decide('approve','Approve adult eligibility',{confirmed:true})});
     approve.disabled=true;check.onchange=()=>{approve.disabled=!check.checked};
     button(entry,'Decline',()=>decide('decline','Decline this request'));
    }else button(entry,'Revoke',()=>decide('revoke','Revoke staff approval and stop study emails'));
   }
   timer=setTimeout(()=>{shell.open=false;reset()},90000);
  }catch{
   if(!valid()||id!==seq)return;
   note.textContent='Requests unavailable. Verify your admin account with MFA and refresh.';
  }
  if(valid()&&id===seq)button(panel,'Refresh requests',()=>refresh());
 }
 shell.ontoggle=()=>shell.open?refresh():reset();
 const dismiss=()=>{if(document.hidden){shell.open=false;reset()}};
 document.addEventListener('visibilitychange',dismiss);
 return ()=>{reset();document.removeEventListener('visibilitychange',dismiss);shell.remove()};
}
export function mountStudiesAdmin(parent,current){
 if(!current()||!online())return;
 const valid=()=>parent.isConnected&&current()&&online();
 const stats=add(parent,'section',null,'usageCard115');
 const clear=mountResults(stats,{rpc:connection('retention',valid),current:valid});
 const dispose=adminRequests(parent,valid);
 const observer=new MutationObserver(()=>{if(!valid()){observer.disconnect();clear?.();dispose()}});
 observer.observe(document.body,{childList:true,subtree:true});
}
