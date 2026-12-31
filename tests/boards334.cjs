// Run against the checked-out public pages with no account or external requests.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { devices } = require('playwright');

module.exports = async function boards(browser) {
  const mobile = browser.browserType().name() === 'webkit';
  const options = mobile ? devices['iPhone 15'] : {viewport:{width:1440,height:900}};
  // Serve real files on loopback so interception cannot stall the render path.
  const types={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css',
    '.html':'text/html; charset=utf-8','.wasm':'application/wasm','.svg':'image/svg+xml',
    '.woff2':'font/woff2','.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp',
    '.json':'application/json','.webmanifest':'application/manifest+json'};
  const server=require('node:http').createServer((req,res)=>{
    const url=new URL(req.url,'http://127.0.0.1');
    const file=path.resolve('.'+url.pathname+(url.pathname.endsWith('/')?'index.html':''));
    const type=types[path.extname(file)];
    if(req.method!=='GET'||!type||!file.startsWith(process.cwd()+path.sep)||
      !fs.existsSync(file)||!fs.statSync(file).isFile())return res.writeHead(404).end();
    res.setHeader('Content-Type',type);
    fs.createReadStream(file).pipe(res);
  });
  const videoDir=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'board-video-'));
  const ctx=await browser.newContext({...options,serviceWorkers:'block',recordVideo:{dir:videoDir}});
  try {
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const origin='http://127.0.0.1:'+server.address().port;
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1:)/,route=>route.abort());
    await ctx.addInitScript(() => {
      localStorage.setItem('gm-analytics115-off','1');
      const times=[];
      let last, frames=0, gap=0, task=0, cls=0, first, prev, sum=0;
      const types=PerformanceObserver.supportedEntryTypes;
      const observers=[];
      for(const type of ['longtask','layout-shift']){
        if(!types.includes(type))continue;
        const consume=entries=>{
          for(const entry of entries){
            if(type==='longtask'){task=Math.max(task,entry.duration);continue;}
            if(entry.hadRecentInput)continue;
            const t=entry.startTime;
            if(first===undefined||t-first>=5000||t-prev>=1000){first=t;sum=0;}
            prev=t;sum+=entry.value;cls=Math.max(cls,sum);
          }
        };
        const ob=new PerformanceObserver(list=>consume(list.getEntries()));
        ob.observe({type,buffered:true});
        observers.push(()=>consume(ob.takeRecords()));
      }
      requestAnimationFrame(function tick(){
        const t=performance.now();
        if(last!==undefined)gap=Math.max(gap,t-last);
        if(times.length<12)times.push(t);last=t;frames++;requestAnimationFrame(tick);
      });
      window.boardSample=()=>{
        observers.forEach(f=>f());
        return {times,nav:performance.getEntriesByType("navigation").map(n=>[n.domInteractive,n.domContentLoadedEventEnd,n.loadEventEnd]),frames,gap,elapsed:performance.now(),task:types.includes('longtask')?task:null,
          cls:types.includes('layout-shift')?cls:null,hidden:document.hidden};
      };
    });
    const page=await ctx.newPage();
    const limits=[];
    // Measure the runner itself before navigating to either cold app page.
    // No site resources or storage are shared with this empty document.
    const control=await page.evaluate(async()=>{
      const frames=[];
      for(let i=0;i<6;i++)await new Promise(resolve=>requestAnimationFrame(()=>{
        frames.push(performance.now());resolve();
      }));
      return frames;
    });
    console.log('Empty document frame times',JSON.stringify(control));
    page.setDefaultTimeout(15000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const act=async id=>mobile?page.locator(id).tap():page.locator(id).click();
    const sample=async name=>{
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r(true))))));
      const m=await page.evaluate(()=>window.boardSample());
      console.log('Board sample',name,JSON.stringify(m));
      assert.ok(!m.hidden && m.frames>2);
      if(!mobile)assert.ok(m.cls!==null && m.task!==null);
      if(m.cls!==null)assert.ok(m.cls<0.1,name+' CLS '+m.cls);
      if((m.task??m.gap)>250)limits.push(name+' task/frame gap '+(m.task??m.gap));
    };
    await page.goto(origin+'/academy-shell.html');
    const ready='Choose a white piece, then its destination.';
    await page.waitForFunction(text=>document.getElementById('mateStatus')?.innerText.trim()===text,ready);
    assert.equal(await page.locator('#mateBoard [data-at] button').count(),64);
    await page.locator('#gm-board').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await page.locator('#gm-board [data-square="f1"] svg').waitFor();
    await sample('Home');
    const controls=[];
    for(let i=0;i<5;i++){
      for(const [id,text] of [['#hint240','Your bishop on c4 points to f7. Which piece can join the attack with check?'],['#resetMate',ready]]){
        await page.locator(id).evaluate((el,expected)=>{
          window.reaction=undefined;
          el.addEventListener('click',e=>{
            if(!e.isTrusted)return;
            const start=performance.now();
            requestAnimationFrame(function check(){
              const node=document.getElementById('mateStatus');
              if(node.innerText.trim()===expected && node.getClientRects().length && getComputedStyle(node).visibility==='visible')
                window.reaction=performance.now()-start;
              else if(performance.now()-start<2000)requestAnimationFrame(check);
            });
          },{once:true,capture:true});
        },text);
        await act(id);
        await page.waitForFunction(()=>Number.isFinite(window.reaction),null,{timeout:2500});
        controls.push(await page.evaluate(()=>window.reaction));
        if(id==='#resetMate')assert.ok(await page.locator('#mateBoard [data-at="e4"] button').evaluate(el=>el===document.activeElement));
      }
    }
    console.log('Hint/Reset ms',JSON.stringify(controls));
    if(!controls.every(ms=>ms<100))limits.push('Hint/Reset must each take less than 100 ms');
    await page.goto(origin+'/demo/');
    await page.waitForFunction(()=>document.querySelector('#progress')?.textContent==='6 / 7');
    await act('#analyze');
    const mate=()=>page.waitForFunction(()=>/^4\. [QB]xf7# · White mates in 1 · Crownforge · Depth 1$/.test(document.querySelector('#evaluation').innerText));
    await mate();
    await sample('Crownforge');
    await act('#first');
    await page.locator('#depth').selectOption('5');
    // Cancel while the real worker is still busy, before a fast search
    // can finish between two separate automation round trips.
    const activeLabel = await page.locator('#analyze').evaluate(button=>{
      button.click();
      const label=button.textContent;
      button.click();
      return label;
    });
    assert.equal(activeLabel,'Stop analysis');
    assert.equal(await page.locator('#evaluation').innerText(),'Analysis stopped.');
    await act('#key');
    await page.locator('#depth').selectOption('4');
    await act('#analyze');
    await mate();
    assert.deepEqual(errors,[]);
    assert.deepEqual(limits,[]);
    console.log('PASS public boards, controls and Crownforge cancellation recovery');
  } finally {await ctx.close();server.close();fs.rmSync(videoDir,{recursive:true,force:true});}
};
