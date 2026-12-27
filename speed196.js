import {onDashboard} from "./bindings218.js";
// These samples stay in memory and contain no user, game, or position data.
export function measurements(){
  const series=new Map();
  function note(key,value){
    if(!Number.isFinite(value)||value<0)return;
    if(!series.has(key))series.set(key,[]);
    const data=series.get(key);
    if(data.length===120)data.shift();
    data.push(value);
  }
  function stats(key){
    const data=series.get(key)||[],sorted=data.slice().sort((a,b)=>a-b);
    const count=data.length;
    return {count,last:data.at(-1),p95:sorted[Math.ceil(count*.95)-1]};
  }
  return {note,stats,clear:()=>series.clear()};
}
// Use the quickest recent round trips to limit clock jumps from a slow poll.
// Never estimate time from a pushed snapshot or change an authoritative value.
export function clockFilter(){
  let samples=[];
  return (half,reset=false,push=false)=>{
    if(reset)samples=[];
    if(push||!Number.isFinite(half)||half<=0)return 0;
    samples.push(Math.min(half,500));
    if(samples.length>6)samples.shift();
    return Math.min(half,Math.min(...samples)+25,500);
  };
}
export function monitor(){
  const metrics=measurements();
  let animation=0,until=0,start,frames=0,generation=0;
  window.addEventListener('identityChanged',()=>{generation++;metrics.clear()});
  onDashboard(()=>{
  const root=(globalThis.academyViews ?? document).getElementById('metrics196');
  const box=(globalThis.academyViews ?? document).getElementById('server130'),panel=(globalThis.academyViews ?? document).getElementById('adminPanel');
  const list={local:'Move to DOM',frame:'Move to next frame',ack:'Move confirmation',sync:'Server sync',recover:'Recovery',fps:'Frame rate',nav:'Section to frame',reply:'Premove dispatch'};
  const cards=[];
  if(root)for(const [key,label] of Object.entries(list)){
    const item=document.createElement('div'),name=document.createElement('span'),
      number=document.createElement('strong'),sub=document.createElement('small');
    name.textContent=label;
    item.append(name,number,sub);root.append(item);
    cards.push({key,number,sub});
  }
  const targets={ack:100,local:16,recover:2000};
  function draw(){
    for(const {key,number,sub} of cards){
      const {count,last,p95}=metrics.stats(key);
      const target=targets[key];
      number.textContent=count?last.toFixed(1)+(key==='fps'?' fps':' ms'):'—';
      sub.textContent=count?(key==='fps'?'':('P95 '+p95.toFixed(1)+' ms · '))+count+' samples':'No samples yet';
      if(target&&count){
        sub.textContent+=" · Target <"+target+" ms · "+
          (count<20?"Collecting samples":p95<target?"Within target":"Above target");
      }
    }
  }
  let timer;
  function refresh(){
    clearInterval(timer);
    if(panel?.open&&!panel.hidden&&box?.open&&!document.hidden){draw();timer=setInterval(draw,1000)}
  }
  panel?.addEventListener('toggle',refresh);box?.addEventListener('toggle',refresh);
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('identityChanged',draw);
  refresh();
  });
  function frame(t){
    if(document.hidden){animation=0;return}
    if(!frames)start=t;
    frames++;
    if(t<until){animation=requestAnimationFrame(frame);return}
    if(frames>1&&t>start)metrics.note('fps',1000*(frames-1)/(t-start));
    animation=0;
  }
  function moving(){
    if(document.hidden)return;
    until=performance.now()+320;
    if(!animation){frames=0;animation=requestAnimationFrame(frame)}
  }
  function next(key,at){
    const prior=generation;
    requestAnimationFrame(()=>{if(!document.hidden&&prior===generation)metrics.note(key,performance.now()-at)});
  }
  window.addEventListener('visit',()=>next('nav',performance.now()));
  document.addEventListener('pointerdown',e=>{if(e.target.closest?.('.sq'))moving()},{passive:true,capture:true});
  return {note:metrics.note,moving,next};
}
