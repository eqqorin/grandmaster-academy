// Run the real card, chart, opening library, player page and showcase in
// isolation. No user account, database writes or external connections.
const fs=require("node:fs"),path=require("node:path");
const assert=require("node:assert/strict");
module.exports=async function profiles124(browser,url,width){
  const origin=new URL(url).origin;
  assert.match(origin,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
  const ctx=await browser.newContext({viewport:{width,height:900},locale:"en-US",hasTouch:width<600,
    reducedMotion:"reduce",serviceWorkers:"block"});
  try{
    const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8").replace(/<script[\s\S]*?<\/script>/g,"")
      .replace('class="locked81 visit86"','class="member94" data-ui="dark"');
    await ctx.route("**/*",r=>{
      const u=new URL(r.request().url());
      if(u.origin!==origin)return r.abort();
      if(u.pathname==="/")return r.fulfill({contentType:"text/html",body:html});
      if(u.pathname==="/gallery.js")return r.fulfill({contentType:"text/javascript",body:
        "export const rpc=(...args)=>window.fixture124(...args),flag=()=>null,renderBoard=()=>{};"});
      return r.continue();
    });
    const p=await ctx.newPage(),errors=[],get=s=>p.locator(s);
    p.setDefaultTimeout(7000);
    p.on("pageerror",e=>errors.push(e.message));
    await p.goto(url);
    await p.evaluate(async()=>{
      window.academyLocalProfile="owner";
      document.querySelectorAll("body > :not(main),main > :not(#players)").forEach(n=>n.hidden=true);
      document.querySelector("#players").classList.remove("hidden");
      window.page=detail=>window.dispatchEvent(new CustomEvent("visit",{detail}));
      const stamp="2026-01-10T03:10:00Z";
      const moves="e2e4 e7e5 g1f3 b8c6 f1c4".split(" ");
      const match={stamp,moves,rated:true,outcome:"W",result:"1-0",white:true,change:15,reason:"Resignation",
        seconds:600,inc:0,date:"2026-01-10",opponent:"RapidTester"};
      const points=[{rating:806,delta:6,stamp},{rating:821,delta:15,stamp},{rating:810,delta:-11,stamp}];
      window.logs124=0;
      window.fixture124=async(name,args)=>{
        if(name==="academy_card")return {name:args.username,font:"classic",mine:args.username==="TestKnight"};
        if(name==="academy_players")return {handle:args.exact_name,rating:915,joined:"2026-01-01",games:3,wins:2,
          losses:1,draws:0,mates:0,recent:[match,{...match,change:-11,outcome:"L",result:"0-1"},match]};
        if(name==="academy_game_log"){
          window.logs124++;
          if(args.before_id==="cursor")return {more:false,games:[{pool:"Blitz",stamp:"2026-01-08T03:10:00Z",change:-10}]};
          return {games:[{id:"cursor",stamp}],trends:{Rapid:{points,rating:810,games:3},
            Blitz:{rating:750,games:2,points:[{rating:750,stamp:"2026-01-09T03:10:00Z",delta:-16}]}}};
        }
        return null;
      };
      localStorage.setItem("gm84:owner:memory85",JSON.stringify([{source:"test.1",day:1,side:"b",all:{score:84,n:9},
        blunders:1,coach99:{mate:[3,0],capture:[4,2]}}]));
      const {renderShowcase123}=await import("./showcase123.js");
      window.addEventListener("look115",e=>{
        const {area,face}=e.detail;
        face.dataset.frame115="solar";
        renderShowcase123(area,{pins:[{kind:"title",id:"arrival",name:"First Light",label:"First sign-in"}]});
      });
      await import("./players.js");
      window.openAcademyPlayer("TestKnight");
    });
    const grid=get(".profileGrid124"),graph=grid.locator("section").nth(1),slider=get(".plot124 input");
    await grid.getByText(/Favorite/).waitFor();
    assert.match(await graph.innerText(),/Highest\s*821/);
    assert.match(await grid.innerText(),/Italian Game/);
    assert.match(await grid.innerText(),/Strength · Mate in one/);
    assert.match(await grid.innerText(),/Practice · Captures/);
    assert.match(await get(".cabinet124").innerText(),/First Light/);
    assert.equal(await get("#players .portrait82").evaluate(e=>getComputedStyle(e).animationName),"none");
    await slider.press("Home");
    assert.match(await slider.getAttribute("aria-valuetext"),/800 Elo/);
    await slider.press("ArrowRight");
    assert.match(await slider.getAttribute("aria-valuetext"),/806 Elo/);
    await graph.getByRole("button",{name:"Blitz"}).click();
    assert.match(await graph.innerText(),/Recent high\s*766/);
    await graph.getByRole("button",{name:"Show earlier games"}).click();
    await graph.getByText("776",{exact:true}).waitFor();
    assert.match(await graph.innerText(),/Highest\s*776/);
    assert.ok(await grid.evaluate(e=>e.scrollWidth<=e.clientWidth+1),"Profile graph must fit the page");
    await p.evaluate(()=>window.openAcademyPlayer("OtherPlayer"));
    await grid.getByText(/Favorite/).waitFor();
    assert.match(await graph.innerText(),/Net change\s*\+19/);
    assert.doesNotMatch(await grid.innerText(),/Only you|Strength ·|Practice ·|821|Highest/);
    assert.equal(await p.evaluate(()=>window.logs124),3,"Only load private history for the owner");
    assert.deepEqual(errors,[]);
    console.log("Owner trends, keyboard graph, public stats, opening lines and privacy passed",width);
  }finally{await ctx.close();}
};
