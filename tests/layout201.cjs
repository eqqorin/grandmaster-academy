const assert=require('node:assert/strict');
const fs=require('node:fs');
const {inspect:theme,directory}=require('./theme271.cjs');
const routes=[...new Set([...fs.readFileSync('member220.html','utf8').matchAll(/data-page="([^"]+)"/g)].map(m=>m[1]).concat(['rush','retryGames','explorer','vision','variants','career','course','catalog','catalogtrain','book','road','second97']))];

function inspect(id){
  const root=id?document.getElementById(id):document.body;
  const visible=e=>e.getClientRects().length>0&&e.getBoundingClientRect().width>0;
  const tag=e=>e.id||e.tagName+'.'+String(e.className).split(' ')[0];
  const color=s=>s.replace(/rgb\((\d+), (\d+), (\d+)\)/,(_,r,g,b)=>[r,g,b].map(x=>(+x).toString(16).padStart(2,'0')).join(''));
  const bg=e=>e?color(getComputedStyle(e).backgroundColor):'-';
  const first=sel=>[...root.querySelectorAll(sel)].find(visible);
  const title=first('h1,h2,h3'),panel=first('.panel,.panel141,.block78,article');
  const overflow=document.documentElement.scrollWidth-innerWidth;
  const bounds=root.getBoundingClientRect();
  const bad=[],contrast=new Set();
  const lum=s=>s.match(/[\d.]+/g).slice(0,3).reduce((a,v,i)=>a+[.2126,.7152,.0722][i]*(v/255<=.04045?v/3294.6:((v/255+.055)/1.055)**2.4),.05);
  for(const e of root.querySelectorAll('h1,h2,h3,h4,p,small,summary,button,a,select,label,span,b,strong,input,textarea,.board,.panel')){
    if(e.closest('.board,.sq,svg,[hidden],.skip:not(:focus)')||!visible(e))continue;
    const r=e.getBoundingClientRect();
    if((r.left< -2||r.right>innerWidth+2)&&bad.length<5){
      let parent=e.parentElement;
      while(parent&&getComputedStyle(parent).overflowX==='visible')parent=parent.parentElement;
      if(!parent||parent===document.body||parent===document.documentElement)bad.push(tag(e));
    }
    if(contrast.size>=6||e.disabled||!e.textContent.trim()||!Array.from(e.childNodes).some(n=>n.nodeType===3&&n.textContent.trim()))continue;
    const c=getComputedStyle(e);
    let parent=e;
    while(parent&&getComputedStyle(parent).backgroundColor==='rgba(0, 0, 0, 0)'&&getComputedStyle(parent).backgroundImage==='none')parent=parent.parentElement;
    if(!parent)continue;
    const layer=getComputedStyle(parent);
    if(layer.backgroundImage!=='none'||!layer.backgroundColor.startsWith('rgb(')||!c.color.startsWith('rgb('))continue;
    const ratio=lum(c.color)/lum(layer.backgroundColor);
    if(Math.max(ratio,1/ratio)<3)contrast.add(tag(e)+'@'+color(c.color)+'/'+bg(parent));
  }
  return {id,visible:visible(root),overflow,bad,contrast:[...contrast],surface:bg(document.body)+'/'+bg(panel),heading:title?getComputedStyle(title).fontSize+' '+color(getComputedStyle(title).color):'-',x:Math.round(bounds.left),w:Math.round(bounds.width)};
}
module.exports=async(page,w,fit,errors,role)=>{
  const results=[];
  fs.mkdirSync('test-artifacts',{recursive:true});
  for(const mode of ['dark','light']){
    await page.evaluate(mode=>document.body.dataset.ui=mode,mode);
    for(const id of routes){
      await page.evaluate(id=>window.page(id),id);
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
      assert.deepEqual(await page.locator("main > section").evaluateAll(nodes=>nodes.map(n=>n.id)),[id]);
      assert.equal(await page.locator("h1").count(),1,id+" heading");
      assert.equal(await page.locator("#adminPanel").count(),0,id+" regular user");
      const row=await page.evaluate(inspect,id);
      const tab=await theme(page,'#'+id,mode+' '+id);
      assert.equal(tab.bar,'rgb(250, 250, 246)',id+' Academy header');
      assert.equal(row.surface.split('/')[0],mode==='light'||id==='home'?'fafaf6':'10241e',id+' workspace palette');
      results.push(row);
      console.log('UI201',w,mode,JSON.stringify(row));
      if((w===390||w===1440)&&row.visible){
        await page.evaluate(()=>window.scrollTo(0,0));
        await page.screenshot({path:'test-artifacts/'+w+'-'+mode+'-'+id+'.jpg',quality:65,animations:'disabled'});
      }
    }
  }
  await require('./controls202.cjs')(page,fit,role);
  const full=[320,390,1280,1440].includes(w);
  if(full){
    const daily=await require('./theme271.cjs').menus(page,w,routes);
    await daily();
  }
  for(const mode of ['dark','light']){
    await page.emulateMedia({colorScheme:mode});
    await page.evaluate(mode=>localStorage.setItem('gm-ui-mode',mode),mode);
    for(const path of ['about','demo','privacy','terms','puzzle']){
      await page.goto('https://academy.test/'+path+'/index.html');
      await page.locator('body.page201').waitFor({state:'visible'});
      const row=await page.evaluate(inspect,'');
      row.id=path;
      results.push(row);
      console.log('UI201',w,mode,JSON.stringify(row));
      assert.equal(row.surface.split('/')[0],mode==='light'?'fafaf6':'10241e');
    }
  }
  if(full)await directory(page,w,true);
  await page.evaluate(()=>{window.name='guest201';sessionStorage.clear();localStorage.clear()});
  if(full)await directory(page,w,false);
  // The lesson preview and its two switchable account themes live in the Academy shell.
  await page.goto('https://academy.test/academy-shell.html');
  await page.locator('#login86').waitFor();
  for(const mode of ['dark','light']){
    if(await page.evaluate(()=>document.body.dataset.publicTheme)!==mode)await page.locator('#theme90').click();
    for(const id of ['landing86','access90']){
      if(id==='access90')await page.locator('#login86').click();
      await page.locator('#'+id).waitFor({state:'visible'});
      const row=await page.evaluate(inspect,id);
      results.push(row);
      console.log('UI201',w,mode,JSON.stringify(row));
      await theme(page,'#'+id,mode+' '+id);
      if(id==='access90')await page.locator('#dismissAccount90').click();
    }
  }
  await page.goto('https://academy.test/puzzle/');
  await page.locator('#board [data-square]').first().waitFor();
  assert.equal(await page.locator('#board [data-square]').count(),64);
  await fit('Signed-out Daily Puzzle');
  await theme(page,'body','Guest Daily Puzzle');
  await require('./footer270.cjs')(page,'Guest Daily Puzzle');
  await page.goto('https://academy.test/reviewer/index.html');
  await page.locator('#gate134 a[href="demo/"]').waitFor();
  assert.equal(await page.locator('#gate134 a[href="demo/"]').evaluate(a=>a.href),'https://academy.test/demo/');
  await fit('Reviewer gate');
  await page.goto('https://academy.test/beta/index.html',{waitUntil:'commit'});
  await page.locator('#access90[open]').waitFor();
  await fit('Beta signup redirect');
  await theme(page,'#access90','beta signup');
  const issues=results.filter(x=>x.overflow>2||!x.visible||x.bad.length||x.contrast.length);
  console.log('RESULT201',w,results.length,'issues',issues.map(x=>x.id),'errors',errors);
  assert.deepEqual(errors,[]);
  assert.deepEqual(issues,[]);
};
