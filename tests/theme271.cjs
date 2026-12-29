// Inspect the rendered UI with fixture data only. Never sample board or avatar artwork.
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');

function sample(selector) {
  const root = document.querySelector(selector);
  if (!root || !root.getClientRects().length) return {missing:selector};
  const seen = new Set(), drift = [];
  const tag = e => e.id ? '#'+e.id : e.localName+(e.classList.length ? '.'+e.classList[0] : '');
  const record = (e,reason) => {
    if (seen.has(reason) || seen.size >= 18) return;
    seen.add(reason);
    drift.push(tag(e.parentElement)+'>'+tag(e)+' '+reason);
  };
  const legacy = color => {
    const [r,g,b] = color.match(/[\d.]+/g)?.map(Number) || [];
    return b>r+5 && b>=g && b<255 && Math.max(r,g,b)-Math.min(r,g,b)>6;
  };
  for (const e of [root,...root.querySelectorAll('div,section,aside,article,h1,h2,h3,h4,button,a,input,select,label,textarea,p,span,small,b,strong,summary,header,nav,details')]) {
    if (e.closest('svg,[hidden],.sq,.board,[data-square],[data-cell],.mini234,cg-board,.avatar78,[role=img]') || !e.getClientRects().length) continue;
    const c = getComputedStyle(e);
    if (c.visibility==='hidden') continue;
    if (legacy(c.backgroundColor)) record(e,'bg '+c.backgroundColor);
    if (![...e.childNodes].some(n=>n.nodeType===3 && n.textContent.trim()) && !e.matches('input,textarea,select')) continue;
    if (legacy(c.color)) record(e,'text '+c.color);
    if (!/GM268|mono/i.test(c.fontFamily)) record(e,'font '+c.fontFamily.split(',')[0]);
  }
  const title = [...root.querySelectorAll('h1,h2,h3,#title233')].find(e=>e.getClientRects().length);
  const bar = document.querySelector('body>header,.rd-top,.academy-install-bar');
  return {bg:getComputedStyle(root).backgroundColor, title:title && getComputedStyle(title).fontFamily.split(',')[0],
    bar:bar?.getClientRects().length ? getComputedStyle(bar).backgroundColor : null,
    width:document.documentElement.scrollWidth-innerWidth, drift};
}

async function inspect(page,selector,label) {
  const row=await page.evaluate(sample,selector);
  const {width}=page.viewportSize();
  if (row.drift?.length || row.missing || row.width>2 || row.title && !/GM268Serif/.test(row.title)) {
    console.log('THEME271',width,label,JSON.stringify(row));
  }
  assert.ok(!row.missing,label+' visible '+selector);
  return row;
}

async function directory(page,w,member) {
  const files=execFileSync('git',['ls-files','-z','*index.html'],{encoding:'utf8'}).split('\0')
    .filter(f=>f.endsWith('/index.html') && !['beta/index.html','puzzle/index.html'].includes(f));
  const state=member?'member':'public';
  const faults=[];
  for (const file of files) {
    const label = state+' '+file;
    const response=await page.goto('https://academy.test/'+file);
    assert.ok(response.ok(),label);
    await page.locator('body.gm-public').waitFor({state:'visible'});
    await require('./footer270.cjs')(page,label);
    // Article styles used to add padding to every span, filling the menu glyph
    // and shrinking the Academy wordmark even on pages without any overflow.
    const header=await page.evaluate(()=>{
      const brand=document.querySelector('header .headerrow .brand');
      if(!brand)return null;
      const wordmark=brand.querySelector('span');
      const stroke=document.querySelector('header .navToggle291 span');
      return {
        logo:brand.querySelector('img').getAttribute('src'),
        links:Array.from(document.querySelectorAll('header #nav > a:not(.join)'),a=>[a.textContent.trim(),a.getAttribute('href')]),
        learn:document.querySelector('header .more summary')?.textContent.trim(),
        brand:getComputedStyle(brand).fontSize,
        text:getComputedStyle(wordmark).fontSize,
        line:stroke.getBoundingClientRect().height,
        shadow:getComputedStyle(stroke).boxShadow
      };
    });
    if(!['demo/index.html','reviewer/index.html'].includes(file)){
      assert.ok(header,label+' Academy navigation');
      assert.equal(header.logo,'/quick/knight.svg',label+' Quick Play mark');
      assert.deepEqual(header.links,[['Play','/#play'],['Puzzles','/puzzle/'],['Game Review','/game-review/']],label+' Quick Play navigation');
      assert.equal(header.learn,'Learn',label+' Learn menu');
      assert.equal(header.text,header.brand,label+' header lettering');
      assert.ok(parseFloat(header.text)>=20,label+' header size');
      if(w<=1050){
        assert.equal(header.line,2,label+' mobile menu line thickness');
        assert.notEqual(header.shadow,'none',label+' mobile menu outer lines');
      }
    }
    if (['about/index.html','study-room/index.html','privacy/index.html','programs/index.html','beginner-chess-lessons/index.html'].includes(file)) {
      const menu=page.locator('header #nav');
      const toggle=page.locator(w<=1050?'header .navToggle291':'header .more summary');
      assert.equal(await menu.count(),1,label+' shared navigation');
      await toggle.click();
      assert.ok(await page.locator('header .sign').isVisible(),label+' sign in placement');
      assert.ok(await page.locator('header .join').isVisible(),label+' account creation');
      if(w<=650)assert.ok(await menu.locator('.join').isVisible(),label+' mobile account creation');
      const join=page.locator('header .join');
      assert.ok((await join.boundingBox()).height>=44,label+' Join tap area');
      assert.deepEqual(await join.evaluate(el=>[getComputedStyle(el).backgroundColor,getComputedStyle(el).color]),
        ['rgb(16, 88, 68)','rgb(255, 255, 255)'],label+' Join colors');
      for(const path of ['about','learning-approach','coaches','features','blog','contact']){
        assert.equal(await page.locator('header a[href="/'+path+'/"]').count(),1,label+' unique '+path);
      }
      const contact=menu.locator('a[href="/contact/"]');
      await contact.waitFor({state:'visible'});
      const box=await contact.boundingBox();
      assert.ok(box && box.x>=-1 && box.x+box.width<=w+1,label+' contact fits menu at '+w);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),label+' open menu width');
      await toggle.click();
    }
    if (file==='blog/index.html') {
      const filters=page.locator('button[data-filter]');
      assert.ok(await filters.count()>=7,label+' article sections');
      for(const button of await filters.all()){
        await button.click();
        const id=await button.getAttribute('data-filter');
        assert.equal(await button.getAttribute('aria-pressed'),'true',label+' filter '+id);
        const visible=await page.locator('[data-post]:visible').evaluateAll(posts=>posts.map(post=>post.dataset.post));
        assert.ok(visible.length && visible.every(value=>id==='0'||value===id),label+' articles '+id);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),label+' article width '+id);
      }
    }
    const row=await inspect(page,'body',label);
    if(row.width>2 || row.bar!=='rgb(250, 250, 246)' || !/GM268Serif/.test(row.title)) faults.push([file,row]);
  }
  console.log('DIRECTORY271',w,state,files.length,'exceptions',JSON.stringify(faults.slice(0,8)));
  assert.ok(files.length>=59,'All standalone content pages included');
  assert.deepEqual(faults,[]);
}

// Exercise the real menu affordances as well as the independently mounted routes.
async function menus(page,w,routes) {
  const open=async id=>{
    const item=page.locator((w<=720?'.royal-bottom':'.rail77')+' [data-destination="'+id+'"]');
    if(w<=720)await item.tap();else await item.click();
    const group=page.locator('#tools62[open] #nav [data-group][open]');
    await group.waitFor();
    const menu=await inspect(page,'#tools62','menu '+id);
    assert.ok(menu.width<=2,'Menu fits '+id);
    const items=await group.locator('[data-page]').evaluateAll(nodes=>nodes.map(n=>n.dataset.page));
    assert.ok(items.length,'Empty '+id+' menu');
    return items;
  };
  const actions=['friend','stockfish','guided','custom','dailyPuzzle','leaders221'];
  const contents=new Map();
  for(const name of ['online','study','lab','analysisBoard']){
    for(const id of await open(name)){
      assert.ok(routes.includes(id)||actions.includes(id),'Test missing for destination '+id);
      contents.set(id,name);
    }
    await page.locator('#tools62 [aria-label="Close menu"]').click();
  }
  const visit=async id=>{
    await open(contents.get(id));
    const choice=page.locator('#tools62 [data-group][open] [data-page="'+id+'"]');
    if(w<=720)await choice.tap();
    else await choice.click();
    await page.locator('#tools62[open]').waitFor({state:'detached'});
  };
  // Exercise the actual entry points as well as the direct route sweep.
  const mounted=async id=>{
    // A fitted mobile board intentionally replaces the navigation. Check
    // that the actual board is present, then use the player's exit control.
    const full=page.getByRole('button',{name:'Full page',exact:true});
    if(await full.isVisible()){
      const section=page.locator('main > section#'+id);
      const board=section.locator('[data-fit203] .board:visible').first();
      console.log('FIT325',id,await section.evaluate(root=>[...root.querySelectorAll('.board,[data-fit203]')].map(b=>[b.id,b.className,b.dataset.fit203,b.clientWidth,b.clientHeight])));
      await board.waitFor({state:'visible'});
      assert.equal(await board.locator('[data-square]').count(),64,id+' fitted squares');
      assert.ok(await board.evaluate(b=>b.clientWidth>100 && b.clientHeight>100));
      if(w<=720)await full.tap();else await full.click();
      await page.getByRole('button',{name:'Fit board',exact:true}).waitFor();
      await page.locator('.royal-bottom').waitFor({state:'visible'});
      if(id==='variants'||id==='vision'){
        const fit=page.getByRole('button',{name:'Fit board',exact:true});
        await fit.tap();
        await board.waitFor({state:'visible'});
        assert.equal(await board.locator('[data-square]').count(),64);
        await full.tap();
        await fit.waitFor({state:'visible'});
        await page.locator('.royal-bottom').waitFor({state:'visible'});
      }
      console.log('FULLPAGE325',w,id);
    }
    await page.locator('main > section#'+id).waitFor({state:'visible',timeout:4500});
    assert.deepEqual(await page.locator('main > section').evaluateAll(ns=>ns.map(n=>n.id)),[id]);
    assert.equal(await page.locator('#tools62[open]').count(),0);
  };
  const selected=async wanted=>{
    const active=await page.locator('button[data-route][aria-current="page"]').evaluateAll(ns=>ns.map(n=>n.dataset.route));
    assert.deepEqual(active,wanted?[wanted]:[]);
  };
  for(const [selector,id] of [['#progress227','progress'],['#myAccount78','account'],['#friendsTab266','circle'],['.homeLink77','home']]){
    const button=page.locator(selector);
    if(w<=720)await button.tap();else await button.click();
    await mounted(id);
    await selected(id==='home'?null:id);
    assert.equal(await button.getAttribute('aria-current'),'page');
  }
  const visited=[],failures=[];
  for(const [id,group] of contents){
    if(actions.includes(id))continue;
    try{
      await visit(id);
      console.log('DEST325',w,id,await page.locator('main > section').evaluateAll(ns=>ns.map(n=>n.id)));
      await mounted(id);
      await selected(id==='circle'?'circle':group);
      visited.push(id);
    }catch(error){
      failures.push([id,error.message.slice(0,350)]);
      console.error('MENU FAILURE',w,id,error.message.slice(0,350));
      await page.keyboard.press('Escape');
      await page.evaluate(()=>window.page('home'));
    }
  }
  assert.deepEqual(failures,[]);
  assert.equal(visited.length,32);
  await open(contents.get('activity66'));
  assert.deepEqual(await page.locator('#tools62 [data-page][aria-current="page"]').evaluateAll(ns=>ns.map(n=>n.dataset.page)),['activity66']);
  await page.keyboard.press('Escape');
  await page.locator('#tools62[open]').waitFor({state:'detached'});
  console.log('PASS signed-in header, all 32 menu routes and current location',w);
  for(const [id,selector] of [['friend','#alternatives214[open]'],['leaders221','#results214[open]'],['custom','#custom119[open]'],['guided','#arena'],['stockfish','#arena']]){
    await page.evaluate(()=>window.page('home'));
    await visit(id);
    await page.locator(selector).waitFor();
    await inspect(page,selector,'shortcut '+id);
    if(id==='custom')await page.locator('#closeCustom119').click();
  }
  await page.evaluate(()=>window.page('home'));
  console.log('MENUS271',w,contents.size,[...contents.keys()].join(','));
  return async ()=>{
    await open(contents.get('dailyPuzzle'));
    await page.locator('#tools62 [data-group][open] [data-page=dailyPuzzle]').click();
    await page.locator('body.puzzle201').waitFor();
    await inspect(page,'body','Daily Puzzle');
    await require('./footer270.cjs')(page,'Daily Puzzle');
  };
}

module.exports={inspect,directory,menus};
