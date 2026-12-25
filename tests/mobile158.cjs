// Mobile controls and lifecycle: real browsers, synthetic local boards only.
const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs');
(async()=>{
 const {compact}=await import('../styles122.mjs');
 const css=compact(fs.readFileSync('resize123.css','utf8'));
 assert.ok(css.length>0 && fs.readFileSync('features123.css','utf8').includes(css));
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
  for(const width of [360,1366]){
    const view=await browser.newPage({viewport:{width,height:800},hasTouch:width<500,reducedMotion:'no-preference'});
    const errors=[];
    view.on('pageerror',e=>errors.push(e.message));
    await view.setContent(`<style>
      body{margin:0}.board{display:grid;width:min(100%,640px);grid-template:repeat(8,1fr)/repeat(8,1fr)}
      button{position:relative;padding:0;border:0}svg{width:90%;height:90%;position:absolute;inset:0;pointer-events:none}
      </style><div id="readerBoard" class="board"></div>`);
    await view.addStyleTag({path:'move-guides225.css'});
    await view.evaluate(()=>{
      const board=document.getElementById('readerBoard');
      const fields={};
      window.submits=0;
      for(let i=0;i<64;i++){
        const tile=document.createElement('button');
        tile.dataset.square='abcdefgh'[i%8]+(8-(i>>3));
        fields[tile.dataset.square]=tile;
        board.append(tile);
      }
      for(const [sq,id] of Object.entries({e1:0,e2:5,d3:11,c4:6})){
        fields[sq].innerHTML='<svg data-slot="'+id+'"><circle r="10"/></svg>';
      }
      fields.e2.onclick=()=>{
        fields.e2.classList.add('selected');
        fields.d3.classList.add('legal');
      };
      fields.d3.onclick=()=>{
        if(!fields.d3.matches('.legal'))return;
        window.submits++;
        fields.d3.replaceChildren(fields.e2.firstChild);
        fields.e2.className=fields.d3.className='last';
      };
      window.effects=[];
      const animate=Element.prototype.animate;
      Element.prototype.animate=function(frames,timing){
        window.effects.push(frames);
        return animate.call(this,frames,timing);
      };
    });
    await view.addScriptTag({type:'module',path:'board-motion.js'});
    await view.waitForSelector('[data-board-motion]');
    const box=await view.locator('.board').boundingBox();
    assert.ok(Math.abs(box.width-box.height)<1);
    const point=async sq=>{
      const r=await view.locator('[data-square="'+sq+'"]').boundingBox();
      return [r.x+r.width/2,r.y+r.height/2];
    };
    const drag=async to=>{
      await view.mouse.move(...await point('e2'));
      await view.mouse.down();
      await view.mouse.move(...await point(to),{steps:6});
      await view.mouse.up();
    };
    await drag('e5');
    assert.equal(await view.evaluate(()=>window.submits),0);
    await drag('d3');
    await view.waitForSelector('[data-square="c4"][data-king-check]');
    assert.equal(await view.evaluate(()=>window.submits),1);
    assert.ok(await view.evaluate(()=>window.effects.some(frames=>frames.at(-1).opacity===0)));
    await view.emulateMedia({reducedMotion:'reduce'});
    await view.evaluate(()=>{
      window.effects=[];
      const at=s=>document.querySelector('[data-square="'+s+'"]');
      at('d4').append(at('d3').firstChild);
    });
    await view.waitForFunction(()=>!document.querySelector('[data-king-check]'));
    assert.equal(await view.evaluate(()=>window.effects.length),0);
    assert.deepEqual(errors,[]);
    console.log('PASS board motion, illegal return, single capture, check, reduced motion',width);
    await view.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
