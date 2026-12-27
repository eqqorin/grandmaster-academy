import { test, expect, home, solve, practice, press, hero } from './site';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

test('P0 @public two independent boards, mate by tap or click, consent defaults off',async({page},info)=>{
  const touch=!!info.project.use.hasTouch;
  const engine:string[]=[];
  page.on('request',r=>{if(/stockfish|\.wasm\b/i.test(r.url()))engine.push('engine resource')});
  page.on('worker',w=>{if(/stockfish|sf19/.test(w.url()))engine.push('worker')});
  const writes:string[]=[];
  page.on('request',r=>{if(/\/first_mates\b|\/auth\/v1\/signup/.test(r.url()) && r.method()==='POST')writes.push('write')});
  await home(page);
  await expect(practice(page,'f1')).toHaveAttribute('aria-label',/white bishop/i);
  await solve(page,touch);
  await expect(practice(page,'f1')).toHaveAttribute('aria-label',/white bishop/i);
  await press(page.locator('#gm-help'),touch);
  await expect(page.locator('#gm-feedback')).toContainText(/bishop.*f7/i);
  await press(practice(page,'c4'),touch);
  await expect(page.locator('#gm-turn')).toContainText(/Bc4.*Correct/);
  await expect(hero(page,'f7')).toHaveAttribute('aria-label',/white queen/i);
  await press(page.locator('#resetMate'),touch);
  await expect(hero(page,'h5')).toHaveAttribute('aria-label',/white queen/i);
  await expect(practice(page,'c4')).toHaveAttribute('aria-label',/white bishop/i);
  expect(engine).toEqual([]);
  expect(writes).toEqual([]);
});

test('P1 @public trusted drag to f7 without scrolling', async({page,browserName},info)=>{
  const touch=!!info.project.use.hasTouch;
  test.skip(touch && browserName!=='chromium','Use a physical iPhone for drag. Playwright WebKit supports taps.');
  await home(page);
  await solve(page,touch,true);
});

for (const width of [360,375,390]) test(`P1 @public promotion choices and cancel at ${width}px`,async({page},info)=>{
  test.skip(!info.project.use.hasTouch,'Mobile matrix');
  await page.setViewportSize({width,height:740});
  await page.emulateMedia({reducedMotion:'reduce'});
  await home(page);
  await page.locator('[data-lesson="2"]').tap();
  await expect(page.locator('#gm-puzzleTitle')).toContainText('Which promotion wins');
  const menu=page.locator('#gm-promote');
  for (const name of ['Cancel','Queen','Bishop','Knight','Rook']) {
    await practice(page,'c7').tap();
    await practice(page,'c8').tap();
    await expect(menu).toBeVisible();
    await expect(page.locator('#gm-board')).toHaveJSProperty('inert',true);
    const buttons=menu.getByRole('button');
    await expect(buttons).toHaveText(['Queen','Rook','Bishop','Knight','Cancel']);
    const issues=await buttons.evaluateAll(nodes=>nodes.filter(el=>{
      const r=el.getBoundingClientRect();
      return r.left < -0.5 || r.top < -0.5 || r.right>innerWidth+0.5 || r.bottom>innerHeight+0.5 ||
        !el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }).map(el=>el.textContent));
    expect(issues,'Clipped or covered controls before any auto-scroll').toEqual([]);
    await menu.getByRole('button',{name,exact:true}).tap();
    await expect(menu).toBeHidden();
    await expect(page.locator('#gm-board')).toHaveJSProperty('inert',false);
    if (name==='Rook') {
      await expect(page.locator('#gm-turn')).toContainText('c8=R');
      await expect(practice(page,'c8')).toHaveAttribute('aria-label',/white rook/i);
    } else {
      await expect(practice(page,'c7')).toHaveAttribute('aria-label',/white pawn/i);
      await expect(practice(page,'c8')).toHaveAttribute('aria-label',/empty/i);
      if(name!=='Cancel')await expect(page.locator('#gm-feedback')).toContainText(name==='Queen'?/Stalemate/:/cannot give mate/);
    }
    await expect(hero(page,'h5')).toHaveAttribute('aria-label',/white queen/i);
  }
});

test('P1 @public landing vitals and board geometry',async({page},info)=>{
  const lib=readFileSync(resolve('node_modules/web-vitals/dist/web-vitals.iife.js'),'utf8');
  await page.addInitScript({content:lib+`
    ;window.gmVitals={LCP:null,INP:null,CLS:null};
    for (const key of Object.keys(window.gmVitals))
      webVitals['on'+key](m=>window.gmVitals[key]=m.value,{reportAllChanges:true});
  `});
  // Hold only the hero script so a true pre-initialization measurement is possible.
  let release!:()=>void;
  const ready=new Promise<void>(r=>{release=r});
  await page.route('**/landing86.js*',async r=>{await ready;await r.fallback()});
  await page.goto('/',{waitUntil:'commit'});
  const board=page.locator('#mateBoard');
  let before;
  try {
    await expect(board).toHaveAttribute('aria-busy','true');
    await expect(board).toBeVisible();
    before=await board.boundingBox();
  } finally { release(); }
  await expect(page.locator('#mateBoard[data-ground233]')).toBeVisible();
  await page.evaluate(()=>document.fonts.ready.then(()=>true));
  const after=await board.boundingBox();
  if (!before||!after) throw Error('Missing board geometry');
  await solve(page,!!info.project.use.hasTouch);
  // Provisional lab snapshot only. Missing entries remain null.
  await page.evaluate(()=>new Promise<void>(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
  const vitals=await page.evaluate(()=> (window as any).gmVitals as Record<string,number|null>);
  await info.attach('landing-lab-sample.json',{contentType:'application/json',
    body:JSON.stringify({before,after,vitals,scriptDelayed:true},null,2)});
  expect(Math.abs(after.width-after.height)).toBeLessThanOrEqual(2);
  expect(Math.abs(before.height-after.height),'Reserved height delta in CSS pixels').toBeLessThanOrEqual(2);
  expect(Math.abs(before.y-after.y),'Board top delta in CSS pixels').toBeLessThanOrEqual(2);
  if(vitals.CLS!==null)expect(vitals.CLS).toBeLessThanOrEqual(0.1);
  if(vitals.INP!==null)expect(vitals.INP).toBeLessThan(100);
  for(const key of ['LCP','INP','CLS']) if(vitals[key]===null)
    info.annotations.push({type:'UNRUN',description:key+' missing or unsupported in this lab sample'});
});
