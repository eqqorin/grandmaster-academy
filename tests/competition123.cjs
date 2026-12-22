// Real lobby, clock chooser and activity stream. Both HTTP and WebSocket
// traffic are intercepted before navigation to the local site.
const assert=require("node:assert/strict");
module.exports=async function competition123(browser,baseURL,width){
  const origin=new URL(baseURL).origin;
  assert.match(origin,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
  const context=await browser.newContext({viewport:{width,height:844},locale:"en-US",serviceWorkers:"block",reducedMotion:"reduce"});
  const user={id:"11111111-2222-4333-8444-555555555123",email:"match123@example.invalid"};
  const session={user,access_token:"fixture123",refresh_token:"local123",expires_at:Math.floor(Date.now()/1000)+3600};
  const me="TestKnight",requests=[],periods=[],errors=[];
  const rows=[
    {seconds:600,inc:0,rated:false,ttl:120,handle:me,n:1},
    {seconds:600,inc:0,rated:false,ttl:0,handle:"Expired",n:1},
    {seconds:86400,inc:0,rated:true,ttl:120,n:4},
    {seconds:300,inc:0,rated:false,ttl:120,n:2},
    {seconds:600,inc:5,rated:true,ttl:120,handle:"RookCheck",n:1}
  ];
  const board=()=>({name:me,rating:880,history:[],stats:{wins:1,draws:0,games:1},
    leaders:[{handle:me,played:1,points:periods.length+1,rating:880,mine:true}]});
  const headers={"access-control-allow-origin":origin,"access-control-allow-methods":"GET,POST,OPTIONS",
    "access-control-allow-headers":"authorization,apikey,content-type","cache-control":"no-store"};
  let fail=false;
  try{
    await context.addInitScript(({origin,session})=>{
      if(location.origin===origin)sessionStorage.setItem("gm-auth-tab-v1",JSON.stringify(session));
    },{origin,session});
    await context.routeWebSocket("**/*",ws=>ws.close());
    await context.route("**/*",async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin===origin)return route.continue();
      if(!url.hostname.endsWith(".supabase.co"))return route.abort();
      if(req.method()==="OPTIONS")return route.fulfill({status:204,headers});
      const send=(json,status=200)=>route.fulfill({headers,status,json});
      switch(url.pathname.split("/").at(-1)){
        case "user":return send(user);
        case "settings":return send({external:{}});
        case "academy_membership":return send({verified:true,handle:me});
        case "academy_progress":return send([]);
        case "academy_card":return send({name:me,mine:true,font:"classic",bio:"",badge:"",clean:0,revision:1});
        case "academy_flags":return send({[me]:"US"});
        case "academy_region":return send({code:"US"});
        case "academy_room96":return send({items:[],slot:1});
        case "academy-kingdom":return send({online:2,completed:1,active:0});
        case "academy-public":{
          const body=req.postDataJSON();
          if(body.op==="lobby")return send(board());
          if(body.op==="social" && body.task==="activity")return send({queues:rows,people:[],named:true,scope:"hidden"});
          if(body.op==="leaders"){
            periods.push(body.period);
            return fail?send({error:"Temporary outage"},503):send(board());
          }
          if(body.op==="queue"){
            requests.push({seconds:body.seconds,inc:body.inc,rated:body.rated});
            return send({error:"Synthetic search complete"},409);
          }
          return send({items:[],friends:[],alerts:[],messages:[]});
        }
        default:return send({error:"No fixture"},403);
      }
    });
    const page=await context.newPage();
    page.on("pageerror",e=>errors.push(e.message));
    page.setDefaultTimeout(7000);
    await page.clock.install();
    await page.goto(baseURL+"?go=online",{waitUntil:"domcontentloaded"});
    const smart=page.locator("#smart123"),table=page.locator("#leaders");
    await smart.filter({hasText:"RookCheck"}).waitFor();
    assert.match(await smart.innerText(),/10 \+ 5/);
    assert.match(await table.innerText(),/880 Elo/);
    await page.click("#quick79 .Blitz button:last-child");
    await smart.filter({hasText:"2 waiting"}).waitFor();
    assert.match(await smart.innerText(),/Find casual/);
    await page.click("#quick79 .Daily button:nth-child(3)");
    await smart.filter({hasText:"4 waiting"}).waitFor();
    await page.click("#quick79 .Rapid button:first-of-type");
    await smart.filter({hasText:"RookCheck"}).waitFor();
    await page.selectOption("#period","week");
    await table.filter({hasText:"2 pts"}).waitFor();
    await page.clock.fastForward(31000);
    await table.filter({hasText:"3 pts"}).waitFor();
    fail=true;
    await page.selectOption("#period","day");
    await page.locator(".rankBar123").filter({hasText:"Refresh failed"}).waitFor();
    assert.equal(await page.inputValue("#period"),"week");
    assert.match(await table.innerText(),/3 pts/);
    fail=false;
    await page.getByRole("button",{name:"Refresh leaderboard"}).click();
    await table.filter({hasText:"5 pts"}).waitFor();
    assert.deepEqual(periods,["week","week","day","week"]);
    await page.evaluate(()=>{
      Object.defineProperty(document,"hidden",{value:true,configurable:true});
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.clock.fastForward(31000);
    assert.equal(periods.length,4);
    assert.equal(await smart.isVisible(),false);
    await page.evaluate(()=>{
      delete document.hidden;
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await table.filter({hasText:"6 pts"}).waitFor();
    await smart.filter({hasText:"RookCheck"}).waitFor();
    assert.deepEqual(requests,[]);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    // A pool disappearing just before a click must not send the stale mode.
    await page.evaluate(()=>{
      const read=window.visibleSearches85;
      window.visibleSearches85=()=>[];
      document.querySelector("#smart123 button").click();
      window.visibleSearches85=read;
    });
    await smart.filter({hasText:"Start one below"}).waitFor();
    assert.deepEqual(requests,[]);
    await page.evaluate(()=>window.dispatchEvent(new CustomEvent("queueSnapshot",{detail:window.visibleSearches85()})));
    await smart.getByRole("button",{name:/Find rated/}).click();
    await page.locator("#netState").filter({hasText:"Synthetic search complete"}).waitFor();
    assert.deepEqual(requests,[{seconds:600,inc:5,rated:true}]);
    assert.deepEqual(errors,[]);
    console.log("Smart search, stale queue, ranking periods, refresh and recovery passed",width);
  }finally{await context.close()}
};
