// One sample per signed-in document, from initial navigation through first hide.
// A compact viewport is a layout classification, not a device identifier.
const build=327;
const limits={lcp:2500,inp:200,cls:100,ttfb:800};
const names={phone:'Mobile layout',wide:'Desktop layout'};
export function captureVitals(allowed,send,library){
  if(!allowed()||document.hidden)return;
  let active=true,values={};
  const layout=matchMedia('(max-width: 760px)').matches?'phone':'wide';
  const discard=()=>{active=false;values={}};
  function collect({name,value}){
    if(!active||!allowed()||!Number.isFinite(value)||value<0)return;
    const key=name.toLowerCase();
    if(!Object.hasOwn(limits,key))return;
    values[key]=key==='cls'?Math.min(5000,Math.round(value*1000)):Math.min(60000,Math.round(value));
  }
  for(const method of ['onLCP','onINP','onCLS','onTTFB']){
    try{library[method](collect,{reportAllChanges:true})}catch{/* Unsupported browser. */}
  }
  function flush(){
    if(!active)return;
    if(!allowed()||window.inMatch||!navigator.onLine)return discard();
    active=false;
    if(Object.keys(values).length)send('sample',{layout,build,values}).catch(()=>{});
  }
  // The web-vitals capture listeners run first, including final CLS and INP.
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()});
  window.addEventListener('pagehide',flush,{once:true});
  window.addEventListener('identityChanged',discard,{once:true});
  window.addEventListener('storage',()=>{if(!allowed())discard()});
  window.addEventListener('stopVitals282',discard,{once:true});
}
function formatted(metric,value){
  if(value==null)return 'Collecting';
  return metric==='cls'?(value/1000).toFixed(3):value.toLocaleString()+' ms';
}
export function mountVitals(panel,send,add){
  const box=add(panel,'details','health123');
  add(box,'summary','','Real-user performance · 7, 28 or 90 days');
  const line=add(box,'div','healthLine123');
  const select=add(line,'select');
  select.setAttribute('aria-label','Performance reporting period');
  for(const n of [7,28,90])add(select,'option','',n+' days').value=n;
  select.value='28';
  const cohort=add(line,'select');
  cohort.setAttribute('aria-label','Release filter');
  add(cohort,'option','','All releases').value='';
  add(cohort,'option','','Current · v'+build).value=String(build);
  const refresh=add(line,'button','','Refresh metrics');
  const status=add(box,'p');status.setAttribute('role','status');
  const body=add(box,'div');
  add(box,'p','','75th percentile through the first time a page is hidden. Each metric needs 10 samples. Mobile means up to 760 CSS pixels wide. Counts exclude staff, opt-outs and unsupported browser metrics. Values are rounded up to the next measurement bucket.');
  add(box,'p','','LCP measures the main paint, INP measures interaction delay, CLS tracks layout shifts and TTFB measures the first byte. Lower is better. The 7- and 28-day views compare the preceding period.');
  async function load(){
    if(!box.open||refresh.disabled||window.inMatch)return;
    refresh.disabled=select.disabled=cohort.disabled=true;
    body.replaceChildren();status.textContent='Loading performance…';
    try{
      const days=Number(select.value),data=await send('report',cohort.value?{days,build}:{days});
      if(!box.isConnected||!box.open)return;
      if(!Array.isArray(data?.rows))throw Error();
      status.textContent=data.rows.length?'Through '+data.asOf+' UTC':'Waiting for eligible visits. No samples yet.';
      for(const [layout,title] of Object.entries(names)){
        add(body,'h3','',title);
        const list=add(body,'div','signals123');
        for(const [metric,goal] of Object.entries(limits)){
          const rows=data.rows.filter(r=>r.layout===layout&&r.metric===metric);
          const row=rows.find(r=>r.current_period),prev=rows.find(r=>!r.current_period);
          const item=add(list,'div'),left=add(item,'div'),right=add(item,'div');
          add(left,'b','',metric.toUpperCase()+' · '+(row?.samples||0)+' samples');
          add(left,'small','','Target ≤ '+formatted(metric,goal));
          add(right,'b','',formatted(metric,row?.p75));
          if(row?.p75!=null)add(right,'small','',row.p75<=goal?'Within target':'Above target');
          if(prev?.p75!=null)add(right,'small','','Previous '+formatted(metric,prev.p75));
        }
      }
    }catch{body.replaceChildren();status.textContent='Metrics unavailable. Verify admin MFA and retry.'}
    finally{refresh.disabled=select.disabled=cohort.disabled=false}
  }
  box.ontoggle=cohort.onchange=select.onchange=refresh.onclick=load;
}
