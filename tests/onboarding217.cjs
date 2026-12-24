// Synthetic sessions only. Intercept every request, including provider redirects.
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path");
const root="https://academy.test/";
const user={id:"00000000-0000-4100-8100-000000000217",email:"test@example.invalid",email_confirmed_at:new Date().toISOString()};
const session={user,access_token:"fixture",refresh_token:"fixture-refresh",expires_at:Math.floor(Date.now()/1000)+3600};
async function check(browser,width,provider,rating){
  const context=await browser.newContext({viewport:{width,height:844},hasTouch:width<600,serviceWorkers:"block"});
  const events=[];
  const errors=[],writes=[],staffAssets=[];
  let handle=null,challenge,exchange=0;
  context.on("page",p=>p.on("pageerror",e=>errors.push(e.message)));
  context.setDefaultTimeout(12000);
  await context.routeWebSocket(/.*/,ws=>ws.close());
  await context.route("**/*",async route=>{
    const req=route.request(),url=new URL(req.url()),key=url.pathname.split("/").pop();
    if(/^\/(dashboard218|admin116|discord-admin)\.js$/.test(url.pathname))staffAssets.push(url.pathname);
    if(url.origin+"/"===root){
      const file=path.resolve("."+(url.pathname==="/"?"/index.html":url.pathname));
      if(file.startsWith(process.cwd()+"/")&&fs.existsSync(file)&&fs.statSync(file).isFile())
        return route.fulfill({path:file});
      return route.fulfill({status:404});
    }
    const send=json=>route.fulfill({json,headers:{"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"*","Access-Control-Allow-Methods":"POST, GET, OPTIONS, PATCH"}});
    if(req.method()==="OPTIONS")return send({});
    if(key==="academy_landing240")return send({test:{kind:"headline",a:1,b:2,id:1},games:4});
    if(key==="academy_event240"){events.push(req.postDataJSON());return send({})}
    if(key==="academy_sync246")return send({rows:[]});
    if(key==="academy_learning244")return send({name:"NewKnight",strong:req.headers().authorization==="Bearer second-factor",roles:[],links:[],summary:{lessons:0,puzzles:0}});
    if(key==="factors")return send({id:"test-factor",totp:{secret:"test-key",qr_code:'<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="32" height="32"/></svg>'}});
    if(key==="challenge")return send({id:"test-challenge"});
    if(key==="verify"){
      assert.deepEqual(req.postDataJSON(),{challenge_id:"test-challenge",code:"123456"});
      return send({...session,access_token:"second-factor"});
    }
    if(key==="settings")return send({external:{google:true,apple:true}});
    if(key==="signup"){
      const data=req.postDataJSON();
      assert.equal(data.code_challenge_method,"s256");
      assert.equal(data.email,user.email);
      challenge=data.code_challenge;
      return send({user,session:null});
    }
    if(key==="authorize"){
      assert.equal(url.searchParams.get("provider"),provider);
      challenge=url.searchParams.get("code_challenge");
      return route.fulfill({contentType:"text/html",body:'<a href="'+root+'?code=fixture">Return</a>'});
    }
    if(key==="token"){
      assert.equal(url.searchParams.get("grant_type"),"pkce");
      assert.equal(req.postDataJSON().auth_code,"fixture");
      assert.ok(req.postDataJSON().code_verifier&&challenge);
      exchange++;
      return send(session);
    }
    if(["user","academy_membership","academy_first_profile"].includes(key))
      assert.equal(req.headers().authorization,"Bearer fixture");
    if(key==="user")return send(user);
    if(key==="academy_membership")return send({verified:true,handle});
    if(key==="academy_first_profile"){
      const args=req.postDataJSON();
      writes.push(args);
      if(args.player_name==="Taken")return send(false);
      if(provider==="google"&&writes.length===2)return route.abort("failed");
      handle=args.player_name;
      if(provider==="apple")return route.abort("failed"); // committed, response lost
      return send(true);
    }
    if(key==="academy_admin_summary")return send(null);
    return send([]);
  });
  let p=await context.newPage();
  try{
    if(provider==="email"){
      await p.goto(root);
      await p.waitForFunction(()=>document.querySelector("#figures240")?.textContent.includes("completed games"));
      const board=await p.locator("#mateBoard").boundingBox();
      console.log("First screen",width,board);
      assert(board.width>=225&&board.y+board.height<=844);
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await p.click("#hint240");
      await p.click('#mateBoard [data-at="h5"] button');
      await p.click('#mateBoard [data-at="f7"] button');
      await p.waitForSelector("#invite230 a");
      assert.match(await p.innerText("#mateStatus"),/bishop/);
      await p.click("#invite230 a");
      assert(events.some(e=>e.step==="view"));
    }else await p.goto(root+"?join=1");
    await p.fill("#years131","18");
    await p.click("#ageGate131 button");
    if(provider==="email"){
      await p.fill("#email",user.email);
      await p.fill("#playerPassword","test-only-example-217");
      await p.click("#registerPlayer");
      await p.locator("#cloudInfo").filter({hasText:"confirmation email"}).waitFor();
      p=await context.newPage();
      await p.goto(root+"?code=fixture");
    }else{
      await p.click("#"+provider);
      await p.getByText("Return",{exact:true}).click();
    }
    await p.waitForSelector("#welcome81[open]");
    assert.equal(exchange,1);
    assert.ok(!p.url().includes("code="));
    assert.equal(writes.length,0);
    assert.ok(await p.locator("#welcome81").evaluate(n=>n.scrollWidth<=n.clientWidth+1));
    await p.fill("#name81","Taken");
    await p.check('[name=skill][value="'+rating+'"]');
    await p.click("#profile81 [type=submit]");
    assert.equal(writes.length,0);
    await p.check("[name=age13]");
    await p.click("#profile81 [type=submit]");
    await p.locator("#setupStatus81").filter({hasText:"unavailable"}).waitFor();
    await p.fill("#name81","NewKnight");
    await p.click("#profile81 [type=submit]");
    if(provider==="google"){
      await p.locator("#setupStatus81").filter({hasText:"connection"}).waitFor();
      assert.equal(await p.inputValue("#name81"),"NewKnight");
      await p.click("#profile81 [type=submit]");
    }
    const home="body.member94:not(.locked81) #home:not(.hidden)";
    await p.waitForSelector(home);
    assert.equal(p.url(),root);
    assert.deepEqual(writes[1],{player_name:"NewKnight",starting_rating:rating,age_13_plus:true});
    await p.reload();
    await p.waitForSelector(home);
    assert.equal(writes.length,provider==="google"?3:2);
    assert.equal(exchange,1);
    const checked=p.waitForResponse(r=>r.url().endsWith("/academy_admin_summary")&&r.request().method()==="POST");
    await p.evaluate(()=>dispatchEvent(new CustomEvent("visit",{detail:"account"})));
    await (await checked).finished();
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
    assert.equal(await p.locator("#adminPanel,#ticketInbox,#admin115,#fair126,#broadcast118,#managePin112").count(),0);
    assert.deepEqual(staffAssets,[]);
    if(provider==="email"){
      for(const step of ["puzzle","hint","solved","signup","submitted","verified","onboarded"])assert(events.some(e=>e.step===step),step);
      assert.equal(new Set(events.map(e=>e.v)).size,1);
    }
    if(provider==="email"){
      await p.evaluate(()=>window.academyViews.mount('account'));
      await p.locator('#account [data-learning244]').click();
      const family=p.locator('dialog.learning244');
      await family.getByRole('button',{name:'Parent',exact:true}).click();
      await family.getByText('Verify account',{exact:true}).click();
      await family.getByText('test-key').waitFor();
      const qr=family.getByRole('img',{name:/Scan with your authenticator/});
      await qr.evaluate(image=>image.decode());
      assert.ok(await qr.evaluate(image=>image.src.startsWith('data:image/svg+xml')&&image.naturalWidth>0&&image.width<=image.closest('dialog').clientWidth));
      await family.getByLabel('Six-digit code').fill('123456');
      await family.getByRole('button',{name:'Verify',exact:true}).click();
      await family.getByText('Request parent access').waitFor();
      assert.equal(await qr.count(),0);
      assert.equal(await family.getByText('test-key').count(),0);
      await family.getByRole('button',{name:'Close'}).click();
    }
    assert.deepEqual(errors,[]);
    console.log("PASS",provider,width,rating);
  }catch(e){
    console.error(p.url(),errors,writes,(await p.locator("body").innerText()).slice(0,280));
    throw e;
  }finally{await context.close()}
}
module.exports=async function onboarding(browser){
  for(const width of [390,1440]){
    await check(browser,width,"email",width===390?400:800);
    await check(browser,width,"google",1200);
    await check(browser,width,"apple",1600);
  }
};
