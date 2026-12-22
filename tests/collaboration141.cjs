// Two isolated browser sessions. All auth, WebSocket and RPC responses are
// local fixtures. No message, study or review is written to a public service.
const {chromium,webkit}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.wasm':'application/wasm','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};
const fen='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',id='00000000-0000-4100-8100-000000000141';
let doc={title:'Test presentation',folder:'Shared',chapters:[{title:'Introduction',fen,root:{kids:[{san:'e4',kids:[{san:'e5',kids:[]}]}]}}]};
let revision=1,mode='editor',cursor=null,revoked=false,rating=null,shared=true;
const sockets=new Set(),errors=[];
function wake(){
  for(const ws of sockets)ws.send(JSON.stringify({topic:'realtime:study141-'+id,event:'broadcast',payload:{event:'refresh',payload:{}}}));
}
const b=(root,name)=>root.getByRole('button',{name,exact:true}).first();
async function session(browser,owner){
  const w=owner?1280:390;
  const ctx=await browser.newContext({viewport:{width:w,height:840},hasTouch:!owner,serviceWorkers:'block'});
  const page=await ctx.newPage();page.setDefaultTimeout(12000);
  page.on('pageerror',e=>{console.log('page error',e.stack);errors.push(e.message)});
  const user={id:'00000000-0000-4100-8100-00000000014'+(owner?1:2),email:'participant@example.invalid',email_confirmed_at:new Date().toISOString()};
  await page.addInitScript(user=>{
    sessionStorage.setItem('gm-auth-tab-v1',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Date.now()/1000+3600,user}));
    localStorage.setItem('gm84:'+user.id+':intro','false');
  },user);
  await page.routeWebSocket(/.*/,ws=>{
    ws.onMessage(raw=>{
      const m=JSON.parse(raw);
      if(!m.topic?.startsWith('realtime:study141-'))return;
      sockets.add(ws);ws.send(JSON.stringify({...m,event:'phx_reply',payload:{status:'ok'}}));
    });
    ws.onClose(()=>sockets.delete(ws));
  });
  function record(){
    return {id,revision,doc,title:doc.title,folder:doc.folder,owner:'Teacher',role:owner?'owner':mode,
      status:shared?'private':'published',members:owner&&shared?[{name:'Student',role:'editor'}]:[],admin:owner};
  }
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname;
    if(url.host==='academy.test'){
      const file=path.resolve('.'+(p==='/'?'/index.html':p));
      if(file.startsWith(process.cwd()+'/')&&fs.existsSync(file)&&fs.statSync(file).isFile())
        return route.fulfill({path:file,contentType:types[path.extname(file)]||'text/plain'});
      return route.fulfill({status:404});
    }
    let json=[];
    if(p==='/auth/v1/user')json=user;
    if(p.endsWith('academy_membership'))json={verified:true,handle:owner?'Teacher':'Student'};
    if(p.endsWith('academy_study140')&&req.method()==='POST'){
      const {action,args}=req.postDataJSON();
      if(action==='info')json={active:false,admin:owner};
      if(action==='list')json=[record()];
      if(action==='get')json=record();
      if(action==='save'){
        if(args.revision!==revision)json={error:'conflict'};
        else{revision++;doc=args.doc;json=record();cursor=null;wake()}
      }
    }
    if(p.endsWith('academy_study141')&&req.method()==='POST'){
      const {action,args}=req.postDataJSON();
      json={ok:true};
      if(action==='sync')json=revoked&&!owner?{error:'access'}:{cursor,record:args.revision===revision?{unchanged:true}:record()};
      if(action==='lead'){cursor={index:args.index,history:args.history};wake()}
      if(action==='end'){cursor=null;wake()}
      if(action==='reviews')json={total:rating?.status==='approved'?1:0,average:rating?.stars,mine:owner?null:rating,
         items:rating?.status==='approved'?[{...rating,handle:'Student'}]:[]};
      if(action==='rate')rating={...args,ticket:'test',status:'pending'};
      if(action==='withdraw')rating=null;
      if(action==='queue')json=rating?.status==='pending'?[{...rating,title:doc.title,handle:'Student'}]:[];
      if(action==='approve')rating.status='approved';
      if(action==='trends')json=rating?.status==='approved'?[{id,title:doc.title,owner:'Teacher',recent:1,average:rating.stars}]:[];
    }
    return route.fulfill({json,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, GET, OPTIONS, PATCH'}});
  });
  await page.goto('https://academy.test/?go=study');
  const hub=page.locator('#hub140'),edit=page.locator('#edit140');
  await b(hub,'+ New study').waitFor();
  if(!owner)await b(hub,'Shared').click();
  await b(hub,'Open').click();await edit.locator('.st-board').waitFor();
  return {ctx,page,edit,hub};
}
(async()=>{
  const browser=process.env.ENGINE==='webkit'?await webkit.launch():await chromium.launch({channel:'chrome'});
  let host,peer;
  try{
    [host,peer]=await Promise.all([session(browser,true),session(browser,false)]);
    await b(host.edit,'Present board').click();await b(peer.edit,'Follow board').click();
    await b(host.edit,'Next →').click();
    await peer.edit.locator('[data-st-square=e4].last').waitFor();
    assert.deepEqual(cursor.history,['e4']);
    assert.equal(sockets.size,2);
    console.log('Board followed');
    await b(peer.edit,'Stop following').click();
    await b(host.edit,'Stop presenting').click();
    await peer.edit.getByLabel('Position notes').fill('Develop both knights.');
    await host.page.waitForFunction(()=>document.querySelector('#edit140 .st-field textarea')?.value==='Develop both knights.');
    assert.equal(doc.chapters[0].root.kids[0].note,'Develop both knights.');
    console.log('Editor change received');
    await b(peer.edit,'‹ Study').click();await b(host.edit,'‹ Study').click();
    shared=false;mode='viewer';revision++;
    await b(peer.hub,'Explore').click();await b(peer.hub,'Open').click();
    await peer.edit.locator('.reviews141 summary').click();
    await peer.edit.getByLabel('Rate this study').selectOption('5');
    await peer.edit.getByLabel('Review text').fill('The king safety chapter helped.');
    await b(peer.edit,'Submit rating').click();await peer.edit.getByText(/Awaiting moderation/).waitFor();
    await b(host.hub,'Moderation').click();await b(host.hub,'Approve review').click();
    await host.hub.getByText('No reviews awaiting approval.').waitFor();
    await b(peer.edit,'Refresh reviews').click();
    await peer.edit.getByText('The king safety chapter helped.',{exact:true}).last().waitFor();
    await b(peer.edit,'‹ Study').click();await peer.hub.locator('.trending141 button').first().click();
    await peer.edit.locator('.reviews141 summary').click();await b(peer.edit,'Withdraw my rating').click();
    await b(peer.edit,'Submit rating').waitFor();assert.equal(rating,null);
    console.log('Moderation, trending and withdrawal passed');
    revoked=true;wake();
    await peer.edit.locator('.st-board').waitFor({state:'detached'});
    await peer.edit.getByText(/no longer available/).waitFor();
    assert.equal(await b(peer.edit,'Make a copy').count(),0);
    assert.equal(await peer.edit.locator('input,textarea').count(),0);
    await b(peer.edit,'‹ Study').click();
    assert.deepEqual(errors,[]);
    console.log('PASS two-session collaboration and review workflow');
  }catch(e){
    for(const s of [host,peer])if(s)console.log('Study excerpt',(await s.page.locator('#study').innerText()).slice(0,950));
    throw e;
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

