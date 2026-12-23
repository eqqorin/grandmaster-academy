// Screenshots and browser checks use a fake signed-in profile, no production calls.
const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.wasm':'application/wasm','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.json':'application/json'};
async function preview(browser,width,height,mode,label){
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<721,serviceWorkers:'block',deviceScaleFactor:1});
  const page=await context.newPage();
  const user={id:'00000000-0000-4100-8100-000000000184',email:'preview@example.invalid',email_confirmed_at:new Date().toISOString()};
  await page.addInitScript(({user,mode})=>{
    sessionStorage.setItem('gm-auth-tab-v1',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Date.now()/1000+3600,user}));
    localStorage.setItem('gm84:'+user.id+':intro','false');localStorage.setItem('gm-ui-mode',mode);
  },{user,mode});
  await page.routeWebSocket(/.*/,ws=>ws.close());
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url()),p=url.pathname;
    if(url.host==='academy.test'){
      const file=path.resolve('.'+(p==='/'?'/index.html':p));
      if(file.startsWith(process.cwd()+'/')&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file,contentType:types[path.extname(file)]||'text/plain'});
      return route.fulfill({status:404});
    }
    let json=[];
    if(p==='/auth/v1/user')json=user;
    if(p.endsWith('academy_membership'))json={verified:true,handle:'Academy Player'};
    if(p.endsWith('academy_game_log'))json={games:[],more:false};
    return route.fulfill({json,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, GET, OPTIONS, PATCH'}});
  });
  const fit=async name=>{
    const [visible,total]=await page.evaluate(()=>[innerWidth,document.documentElement.scrollWidth]);
    assert(total<=visible+2,'horizontal overflow: '+name+' '+total+' > '+visible);
  };
  const snap=async name=>page.screenshot({path:'artifacts/'+label+'-'+name+'.png',animations:'disabled'});
  try{
    await page.goto('https://academy.test/');
    await page.locator('body.member94 #home:not(.hidden) #start78').waitFor({timeout:20000});
    await page.evaluate(()=>document.fonts.ready);
    await page.waitForTimeout(700);
    await fit('home');
    assert.equal(await page.locator('body').evaluate(e=>getComputedStyle(e).backgroundImage),'none');
    assert.equal(await page.locator('.quickEntry79').evaluate(e=>getComputedStyle(e).backgroundImage),'none');
    assert.ok((await page.locator('.quickEntry79 h1').evaluate(e=>getComputedStyle(e).fontFamily)).includes('AcademySans'));
    await snap('home');
    if(width<721){
      const controls=page.locator('nav.royal-bottom button');
      assert.equal(await controls.count(),5);
      for(const b of await controls.all())assert((await b.boundingBox()).height>=44);
      await page.locator('nav.royal-bottom [data-destination=more]').click();
    }else{
      await page.locator('.rail77 [data-icon=more]').click();
    }
    const drawer=page.locator('#tools62[open]');
    await drawer.waitFor();
    assert.equal(await drawer.locator('details[open]').count(),1);
    await snap('menu');
    const search=drawer.getByRole('searchbox');
    await search.fill('Puzzle Rush');
    const rush=drawer.locator('button[data-page=rush]');
    await rush.waitFor({state:'visible'});
    assert.equal(await drawer.locator('details[open]').count(),1);
    await snap('search');
    await rush.click();
    await page.locator('#rush:not(.hidden) #rushStart').waitFor({timeout:15000});
    await fit('puzzle rush');
    await snap('puzzle-rush');
    console.log('PASS professional home, menu, navigation and Rush',width,height,mode);
  }finally{await context.close()}
}
(async()=>{
  fs.mkdirSync('artifacts',{recursive:true});
  const engine=process.env.ENGINE==='webkit'?webkit:chromium;
  const browser=await engine.launch(process.env.ENGINE==='webkit'?{}:{channel:'chrome'});
  try{
    await preview(browser,1440,1000,'dark','desktop-dark');
    await preview(browser,390,844,'dark','mobile-dark');
    await preview(browser,1280,900,'light','desktop-light');
    await preview(browser,320,650,'light','mobile-light-compact');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});
