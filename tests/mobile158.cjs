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
  // A phone/landscape viewport may show only a portion of a large board.
  // Explicit keyboard/reader focus must bring the active square into view.
  const access=await browser.newPage({viewport:{width:320,height:400},hasTouch:true,isMobile:true});
  const accessErrors=[];access.on('pageerror',e=>accessErrors.push(e.message));
  await access.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}.board{display:grid;grid-template-columns:repeat(8,40px);width:320px;height:320px}.sq{height:40px;min-width:0}.reader152-output{min-height:20px}#spacer{height:240px}</style><div id="spacer"></div><input id="boardReader152" type="checkbox"><div id="liveBoard" class="board"></div>');
  await access.evaluate(()=>{
    for(let i=0;i<64;i++){const tile=document.createElement('button'),sq='abcdefgh'[i%8]+(8-(i>>3));tile.className='sq';tile.dataset.square=sq;tile.setAttribute('aria-label',sq);tile.textContent=sq;document.getElementById('liveBoard').append(tile)}
    window.scrollTo(0,0);
  });
  await access.addScriptTag({type:'module',content:fs.readFileSync('board-access144.js','utf8')});
  await access.waitForFunction(()=>document.getElementById('liveBoard').hasAttribute('data-keyboard144'));
  await access.locator('#boardReader152').check();
  const control=access.locator('.board-reader152');
  await control.getByText('Accessible board controls').click();
  const square=control.getByLabel('Board square, for example e4');
  await square.fill('a8');await control.getByRole('button',{name:'Focus square'}).click();
  assert.equal(await access.evaluate(()=>document.activeElement.dataset.square),'a8');
  await access.waitForFunction(()=>{const r=document.activeElement.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight});
  await access.locator('[data-square="a8"]').press('Control+End');
  assert.equal(await access.evaluate(()=>document.activeElement.dataset.square),'h1');
  await access.waitForFunction(()=>{const r=document.activeElement.getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight});
  await access.evaluate(()=>document.getElementById('liveBoard').setAttribute('aria-disabled','true'));
  await square.fill('a8');await control.getByRole('button',{name:'Focus square'}).click();
  assert.equal(await access.evaluate(()=>document.activeElement.getAttribute('aria-label')),'Board square, for example e4');
  assert.deepEqual(accessErrors,[]);await access.close();
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
