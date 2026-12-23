// Mobile controls and lifecycle: real browsers, synthetic local boards only.
const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs');
const css=fs.readFileSync('resize123.css','utf8');
assert.ok(fs.readFileSync('features123.css','utf8').includes(css));
(async()=>{
 const safari=process.env.ENGINE==='webkit';
 const browser=safari?await webkit.launch():await chromium.launch({headless:true,channel:'chrome'});
 try{
  const page=await browser.newPage({viewport:{width:320,height:640},hasTouch:true,isMobile:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}.board{display:grid;width:100%;max-width:280px;aspect-ratio:1;grid-template-columns:repeat(8,1fr)}.sq{background:#777}</style><main id="host"></main>');
  await page.addStyleTag({content:css});
  await page.evaluate(()=>{
   const original=window.ResizeObserver;
   window.observed158=new Set();
   window.ResizeObserver=class extends original{
    observe(target,...rest){observed158.add(target);return super.observe(target,...rest)}
    unobserve(target){observed158.delete(target);return super.unobserve(target)}
   };
   window.replace158=()=>{
    const b=document.createElement('div');b.className='board';
    for(let i=0;i<64;i++){const s=document.createElement('div');s.className='sq';b.append(s)}
    document.getElementById('host').replaceChildren(b);
   };
   replace158();
  });
  await page.addScriptTag({path:'resize123.js'});
  const grip=page.getByRole('slider',{name:'Board size'});
  await grip.waitFor();
  const dims=await grip.boundingBox();assert.ok(dims.width>=44&&dims.height>=44,JSON.stringify(dims));
  await grip.focus();await grip.press('ArrowLeft');
  const reset=page.getByRole('button',{name:'Reset board size'});
  await reset.waitFor();const target=await reset.boundingBox();assert.ok(target.width>=44&&target.height>=44);
  await reset.click();await page.waitForFunction(()=>!document.documentElement.hasAttribute('data-sized123'));
  for(let i=0;i<12;i++){
   await page.evaluate(()=>replace158());
   await page.waitForFunction(()=>observed158.size===2&&[...observed158].every(el=>el.isConnected));
   await grip.waitFor();
  }
  await page.setViewportSize({width:640,height:320});
  await page.waitForFunction(()=>document.documentElement.scrollWidth<=innerWidth);
  assert.equal(await grip.count(),1);
  await page.evaluate(()=>document.getElementById('host').replaceChildren());
  await page.waitForFunction(()=>observed158.size===0);
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
