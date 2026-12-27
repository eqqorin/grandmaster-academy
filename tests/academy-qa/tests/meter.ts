import { expect, type Page, type TestInfo, type Worker } from 'playwright/test';

export async function measureReview(page:Page,info:TestInfo,member:boolean) {
  const button=page.locator(member?'#reviewStart':'#analyze');
  const output=page.locator(member?'#reviewStatus':'#evaluation');
  const complete=member?/Review complete · Stockfish 19 Lite · 7 moves analyzed · Depth 8$/:/· Lite · Depth 12$/;
  await expect(button).toBeEnabled();
  await button.scrollIntoViewIfNeeded();
  await page.evaluate(async ({member,pattern})=>{
    const raf=()=>new Promise<number>(r=>requestAnimationFrame(r));
    const deltas:number[]=[];
    let prev=await raf();
    for (let i=0;i<30;i++){const now=await raf();deltas.push(now-prev);prev=now;}
    const base=deltas.sort((a,b)=>a-b)[15];
    if (document.hidden || !base || base>40) throw Error('Inconclusive idle frame cadence');
    const ticks:number[]=[];
    const tasks:{startTime:number,duration:number}[]=[];
    const collect=(entries:PerformanceEntry[])=>entries.forEach(({startTime,duration})=>{
      if(duration>50)tasks.push({startTime,duration});
    });
    const supported=!!window.PerformanceObserver?.supportedEntryTypes?.includes('longtask');
    const obs=supported?new PerformanceObserver(list=>collect(list.getEntries())):null;
    obs?.observe({type:'longtask'});
    let hidden=false, handle=0;
    const visibility=()=>{hidden ||=document.hidden};
    document.addEventListener('visibilitychange',visibility);
    const trigger=document.querySelector(member?'#reviewStart':'#analyze')!;
    const result=document.querySelector(member?'#reviewStatus':'#evaluation')!;
    const stages:{atMs:number,phase:string}[]=[];
    let start=-1, finish=-1;
    const final=new RegExp(pattern);
    const changes=new MutationObserver(()=>{
      if(start<0||finish>=0)return;
      const label=result.textContent||'';
      const now=performance.now();
      const phase=final.test(label)?'complete':label.match(/Move [0-9]+ of [0-9]+/)?.[0]||
        (/Loading/.test(label)?'loading':/Analyzing/.test(label)?'search':'setup');
      if(phase!==stages.at(-1)?.phase)stages.push({atMs:now-start,phase});
      if(phase==='complete')finish=now;
    });
    changes.observe(result,{subtree:true,childList:true,characterData:true});
    function loop(){ ticks.push(performance.now());handle=requestAnimationFrame(loop); }
    trigger.addEventListener('click',()=>{start=performance.now();loop()},{capture:true,once:true});
    (window as any).endMeter=async()=>{
      await raf();await raf();
      changes.disconnect();cancelAnimationFrame(handle);document.removeEventListener('visibilitychange',visibility);
      if(obs){collect(obs.takeRecords());obs.disconnect();}
      // Include the first paint opportunity following the final status, excluding assertion polling.
      const end=finish<0?performance.now():(ticks.find(t=>t>finish)??performance.now());
      const active=ticks.filter(t=>t<=end);
      const gaps=active.slice(1).map((t,i)=>t-active[i]);
      const lost=gaps.reduce((sum,gap)=>sum+Math.max(0,Math.round(gap/base)-1),0);
      const over=tasks.filter(t=>t.startTime+t.duration>start&&t.startTime<end);
      return {durationMs:end-start,completionMs:finish<0?null:finish-start,stages,hidden,baselineMs:base,observedIntervals:gaps.length,
        estimatedMissed:lost, missedShare:lost/(lost+gaps.length), longestGapMs:Math.max(...gaps),
        gapsOver50:gaps.filter(g=>g>50).length,longTasks:supported?over:null,
        blockingMs:supported?over.reduce((s,t)=>s+t.duration-50,0):null};
    };
  },{member,pattern:complete.source});
  let started=0, peak=0;
  const live=new Set<Worker>();
  const onWorker=(worker:Worker)=>{
    if(!worker.url().includes('/assets/sf19/stockfish-19-lite-single.js'))return;
    started++;live.add(worker);peak=Math.max(peak,live.size);
    worker.on('close',()=>live.delete(worker));
  };
  page.on('worker',onWorker);
  let done=false;
  try {
    if(info.project.use.hasTouch) await button.tap(); else await button.click();
    await expect(output).toHaveText(complete,{timeout:65_000});
    done=true;
  } finally {
    const sample=await page.evaluate(()=>(window as any).endMeter());
    page.off('worker',onWorker);
    const body=JSON.stringify({...sample,started,peak,done,kind:info.title.includes('@module')?'isolated-review':member?'member-review':'demo-position'},null,2);
    await info.attach('engine.json',{contentType:'application/json',body});
    if(done){
      expect(sample.completionMs,'Missing click-to-result observation').toBeGreaterThan(0);
      expect(sample.hidden,'Foreground window required').toBe(false);
      expect(sample.observedIntervals,'Inconclusive frame count').toBeGreaterThanOrEqual(5);
      expect(started,'No fresh Stockfish Lite worker. Check for a cached analysis.').toBeGreaterThan(0);
      expect(peak,'Overlapping Lite workers').toBe(1);
      await expect.poll(()=>live.size,{timeout:5000,message:'Worker left running'}).toBe(0);
      if(sample.longTasks===null)info.annotations.push({type:'UNRUN',description:'Long Tasks API unsupported. Use native timeline.'});
      else expect.soft(sample.longTasks,'Main-thread tasks over 50 ms').toHaveLength(0);
      expect.soft(sample.missedShare,'Estimated missed rAF fraction').toBeLessThan(0.05);
      expect.soft(sample.longestGapMs,'Largest rAF gap').toBeLessThan(100);
    }
  }
}
