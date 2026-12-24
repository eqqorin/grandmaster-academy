import {enabled,preference} from './signals125.js?v=125';

const titles={review:'First game review',practice:'Practice intention'};
// Two prespecified D7 comparisons, two-sided familywise alpha .05.
// Normal planning approximation at worst-case variance, 80% power,
// 10 percentage points. Round up to 480 mature learners per arm.
export const minimum=480, z=2.24140273;
function bounds(y,n){
 const p=y/n,d=1+z*z/n;
 const center=(p+z*z/(2*n))/d;
 const margin=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n))/d;
 return [Math.max(0,center-margin),Math.min(1,center+margin)];
}
// Newcombe independent-proportion difference from two Wilson bounds.
export function compare(arms,day){
 const pairs=[arms?.A,arms?.B].map(a=>[a?.['y'+day],a?.['n'+day]]);
 if(pairs.some(([y,n])=>!Number.isInteger(n)||n<10||!Number.isInteger(y)||y<0||y>n))return null;
 const [[a,n],[b,m]]=pairs,pa=a/n,pb=b/m,d=pb-pa;
 const [la,ha]=bounds(a,n),[lb,hb]=bounds(b,m);
 return {pairs,d,low:d-Math.hypot(pb-lb,ha-pa),high:d+Math.hypot(hb-pb,pa-la)};
}
export function conclusion(run){
 if(run.phase==='stopped')return 'Stopped early. Results are descriptive only.';
 if(run.phase==='expired')return 'Source window expired before a final snapshot. Results unavailable.';
 if(run.phase!=='final')return 'Monitoring only. Wait for the fixed end date and full D7 follow-up.';
 const c=compare(run.arms,7);
 if(!c||c.pairs.some(([,n])=>n<minimum))return 'Inconclusive. Fewer than 480 mature learners in at least one arm.';
 const [[,a],[,b]]=c.pairs;
 if((a-b)**2/(a+b)>10.83)return 'Check assignment balance before interpreting results.';
 if(run.arms.A.withdrawals||run.arms.B.withdrawals)return 'Some observation ended at opt-out. Review missing outcomes before acting.';
 if(c.low>0)return 'Higher observed D7 return with the prompt. Review before deciding on rollout.';
 if(c.high<0)return 'Lower observed D7 return with the prompt. Keep the current experience.';
 return 'Inconclusive. The interval includes zero.';
}

function make(root,tag,text,cls){
 const e=root.ownerDocument.createElement(tag);
 if(text!=null)e.textContent=text;
 if(cls)e.className=cls;
 root.append(e);return e;
}
function action(root,label,fn){
 const b=make(root,'button',label);b.type='button';b.onclick=fn;return b;
}

export function mountRetention(root,{rpc,current,openReview,openPractice}){
 let ended=false,seq=0;
 const valid=()=>!ended&&root.isConnected&&current();
 root.classList.add('retention265');
 async function render(op='assign'){
  const ticket=++seq;
  if(!valid())return;
  root.replaceChildren();
  const allowed=enabled();
  let state={state:'disabled'};
  if(!allowed)op='leave';
  if(allowed||op==='leave'){
   try{state=await rpc(op,{analytics:allowed});}
   catch{state={state:'error'}}
  }
  if(!valid()||ticket!==seq)return;
  if(state.state==='inactive')return;
  if(enabled()&&state.state==='active'&&state.show===true&&Object.hasOwn(titles,state.test)){
   const review=state.test==='review';
   const cue=make(root,'div',null,'cue265');
   make(cue,'strong',review?'Find one turning point':'Give today’s set one goal');
   make(cue,'p',review?
    'Open a finished game. Before checking the engine, pick one move you would play differently.':
    'Before each move, name your opponent’s strongest reply. Check whether you saw it after the puzzle.');
   const open=review?openReview:openPractice;
   if(open)action(cue,review?'Review a game':'Start practice',()=>{if(valid()&&enabled())open()});
  }
  const prefs=make(root,'details');
  make(prefs,'summary','Coach study preferences');
  const copy=make(prefs,'p');
  copy.setAttribute('role','status');
  if((allowed&&op!=='assign')||state.state==='error')prefs.open=true;
  if(state.state==='off'){
   copy.textContent='You’re opted out of these coaching studies. Your training stays available.';
   if(enabled()&&!state.ended)action(prefs,'Allow participation',()=>render('resume'));
   return;
  }
  copy.textContent=state.state==='error'?'We could not confirm your preference. Please retry while connected.':
   !enabled()?'Analytics are disabled on this device. You can also opt out for this account.':
   'We compare optional practice prompts using recorded return visits on days 1 and 7. Leaving ends future observation for these studies. Your access stays the same.';
  action(prefs,'Opt out of coach studies',()=>render('leave'));
 }
 const changed=e=>{if(!e.key||e.key===preference)render()};
 window.addEventListener('storage',changed);
 window.addEventListener('analyticsChanged265',changed);
 render();
 return ()=>{ended=true;window.removeEventListener('storage',changed);window.removeEventListener('analyticsChanged265',changed);root.replaceChildren()};
}

const points=x=>(x>0?'+':'')+(100*x).toFixed(1);
export function mountResults(root,{rpc,current}){
 let ended=false,seq=0;
 const valid=()=>!ended&&root.isConnected&&current();
 root.classList.add('retention265','results265');
 async function refresh(op='stats',args={}){
  const ticket=++seq;
  if(!valid())return;
  root.replaceChildren();
  const status=make(root,'p','Checking admin access…');status.setAttribute('role','status');
  let data;
  try{
   data=await rpc(op,args);
   if(!Array.isArray(data?.runs))throw Error();
  }catch{
   if(!valid()||ticket!==seq)return;
   status.textContent='Study status unavailable. Verify your account and refresh before retrying.';
   action(root,'Refresh studies',()=>refresh());return;
  }
  if(!valid()||ticket!==seq)return;
  status.remove();
  make(root,'h3','Coaching studies');
  make(root,'p','Each eligible signed-in learner enters one 50/50 test. A keeps the usual coach. B adds a prompt on the assignment day. Admins and beta applicants are excluded.');
  make(root,'small','Return means a recorded game, review, lesson or drill on the exact UTC day after assignment. All mature assignments count, including nonreturns. At least 10 per arm are required to show a metric.');
  for(const run of data.runs){
   if(!Object.hasOwn(titles,run.test))continue;
   const section=make(root,'section',null,'test265');
   make(section,'h4',titles[run.test]+' · '+run.phase);
   make(section,'p',run.test==='review'?'No saved review yet. Pick one move before engine analysis.':'Prior review. Predict a reply before each practice move.');
   make(section,'small','Intake '+run.opened.slice(0,10)+' to '+(run.stopped||run.closes).slice(0,10)+' · D7 follow-up complete '+run.unlock+' UTC');
   if(run.arms?.A?.assigned!=null)make(section,'p','Assigned · A '+run.arms.A.assigned+' / B '+run.arms.B.assigned);
   for(const day of [1,7]){
    const data=compare(run.arms,day),row=make(section,'div',null,'metric265');
    make(row,'strong',day===7?'Day 7 · Primary':'Day 1 · Diagnostic');
    if(!data){make(row,'small','Waiting for enough complete observations.');continue}
    for(const [i,[y,n]] of data.pairs.entries())make(row,'span',(i?'B':'A')+' · '+y+' / '+n+' ('+(100*y/n).toFixed(1)+'%)');
    make(row,'small','B minus A · '+points(data.d)+' points. 97.5% interval '+points(data.low)+' to '+points(data.high)+' points.');
   }
   make(section,'p',conclusion(run));
   if(run.phase==='open'){
    const stop=action(section,'Stop '+titles[run.test].toLowerCase()+' study',()=>{
     if(!valid()||!confirm('End this study now? No more learners will enter. The results will be descriptive only.'))return;
     stop.disabled=true;refresh('stop',{test:run.test});
    });
   }
  }
  make(root,'small','D7 target · detect 10 percentage points with 80% power and 480 mature assignments per arm. Two 97.5% Newcombe intervals account for the two primary comparisons. Interim views and D1 are descriptive only. No automatic rollout.');
  action(root,'Refresh studies',()=>refresh());
 }
 refresh();
 return ()=>{ended=true;root.replaceChildren()};
}
