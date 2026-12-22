// Caller supplies an isolated local HTTP server and a Playwright browser.
const assert = require("node:assert/strict");

module.exports = async function navigation98(browser, baseURL, width) {
  const mobile = width < 721, base = new URL(baseURL);
  assert.ok(base.protocol === "http:" && ["127.0.0.1","localhost","[::1]"].includes(base.hostname),
    "Navigation tests must run on localhost");
  const ctx = await browser.newContext({
    viewport:{width,height:mobile?844:900}, hasTouch:mobile, reducedMotion:"reduce",
    locale:"en-US", serviceWorkers:"block"
  });
  const failures=[], passed=[], remote=new Set();
  let active="startup";
  try {
    // Only local, read-only requests are allowed. Never contact a live service,
    // send feedback, queue an opponent or write anonymous test records.
    await ctx.route("**/*", route => {
      const req=route.request(), url=new URL(req.url());
      if (url.origin===base.origin && ["GET","HEAD"].includes(req.method())) return route.continue();
      remote.add(url.origin);
      return route.abort();
    });
    if (ctx.routeWebSocket) await ctx.routeWebSocket(/.*/,socket=>socket.close());
    const page=await ctx.newPage();
    page.setDefaultTimeout(3800);
    const loc=s=>page.locator(s);
    const see=(s,timeout=3800)=>loc(s).first().waitFor({state:"visible",timeout});
    const click=s=>loc(s).first().click();
    function fail(message) {
      const issue=active+": "+message;
      if (failures.includes(issue)) return;
      failures.push(issue);
      console.error("NAV FAIL",width,issue);
    }
    page.on("pageerror",err=>fail((err.stack||err.message).slice(0,500)));
    page.on("response",res=>{
      const url=new URL(res.url());
      if (url.origin===base.origin && res.status()>=400) fail(res.status()+" "+url.pathname);
    });
    page.on("dialog",async dialog=>{
      fail("Unexpected dialog: "+dialog.message().slice(0,120));
      await dialog.dismiss();
    });
    async function fits() {
      const issue=await page.evaluate(()=>{
        const vw=document.documentElement.clientWidth, sw=document.documentElement.scrollWidth;
        const dialog=document.querySelector("dialog[open]");
        if(sw<=vw+2 && (!dialog || dialog.scrollWidth<=dialog.clientWidth+2))return "";
        const scope=dialog||document.querySelector("main>section:not(.hidden)")||document.body;
        const offenders=[...scope.querySelectorAll("*")].filter(node=>{
          const r=node.getBoundingClientRect();return r.width>0 && (r.right>vw+2||r.left< -2);
        }).slice(0,5).map(n=>n.localName+(n.id?"#"+n.id:"."+n.getAttribute("class")));
        return "viewport "+vw+"px, document "+sw+"px, "+(dialog?"dialog "+dialog.scrollWidth+"/"+dialog.clientWidth+"px, ":"")+offenders.join(", ");
      });
      if(issue)throw Error("Overflow: "+issue);
    }
    async function run(name,fn) {
      active=name;
      const before=failures.length;
      try {
        await fn();
        await fits();
        if (before===failures.length) {
          passed.push(name);
          console.log("NAV PASS",width,name);
        }
      } catch(err) {
        const visible=await page.evaluate(()=>[...document.querySelectorAll("dialog[open],main>section:not(.hidden)")]
          .map(el=>[el.id,el.innerText.trim().slice(0,135)]).slice(0,3)).catch(()=>[]);
        fail(err.message.slice(0,450)+" | "+JSON.stringify(visible));
        if(await loc("dialog[open]").count())await page.keyboard.press("Escape").catch(()=>{});
      }
    }
    const go=path=>page.goto(new URL(path,base).href,{waitUntil:"domcontentloaded",timeout:15000});
    const main=id=>mobile ? ".royal-bottom [data-destination='"+id+"']" :
      id==="home"?".homeLink77":id==="more"?".rail77 [aria-controls=tools62]":".rail77 [data-route='"+id+"']";
    async function drawer(id) {
      const dest="#nav button[data-page='"+id+"']";
      const title=(await loc(dest).textContent()).trim();
      await click(main("more"));
      await see("#tools62[open] input[type=search]");
      await loc("#tools62 input[type=search]").fill(title);
      await click("#tools62 "+dest);
      await loc("#tools62").waitFor({state:"hidden"});
    }
    async function ready(id,anchor,board) {
      await see("main>#"+id+":not(.hidden)");
      await see("#"+id+" "+anchor,id==="endings"?14000:3800);
      const shown=await loc("main>section:visible").evaluateAll(els=>els.map(e=>e.id));
      assert.deepEqual(shown,[id],"Expected one visible page for "+id);
      if (board) {
        await see(board+">:nth-child(64)");
        assert.equal(await loc(board+">*").count(),64,"Expected 64 squares on "+board);
      }
      await page.waitForFunction(id=>{
        const root=document.getElementById(id);
        return root.innerText.trim().length>5 && !root.querySelector('[aria-busy=true]:not([hidden])') &&
          !/(^|\n)\s*(?:Loading\b|Checking live games|Opening today's positions|Calculating locally)/i.test(root.innerText);
      },id,{timeout:3500});
      assert.doesNotMatch(await loc("#"+id).innerText(),/couldn't load this tool|practice unavailable|could not load the tablebase|puzzle file unavailable|training positions could not load/i);
    }
    async function gated(id,action) {
      await action();
      await see("#access90[open] #passwordLogin");
      await see("#access90 #email");
      await see("#access90 #playerPassword[type=password]");
      assert.match(await loc("#authTitle90").innerText(),/sign in/i);
      assert.equal(await loc("#access90 .betaNotice").isVisible(),false);
      assert.equal(await loc("main>#"+id).isVisible(),false);
      await fits();
      await click("#dismissAccount90");
      await loc("#access90").waitFor({state:"hidden"});
      assert.equal(await loc("main>section:visible").count(),1);
    }
    const primary=async (id,anchor,board)=>{
      await click(main(id));
      await ready(id,anchor,board);
      if(mobile || id!=="home")await see(main(id)+"[aria-current=page]");
    };

    await run("guest dashboard",async()=>{
      await go("?go=home");
      await ready("home","#start78","#puzzle78");
      await see(main("more"));
      assert.equal(await loc(mobile?".royal-bottom [data-destination]:visible":".rail77 button:visible").count(),5);
      assert.match(await loc("#start78").innerText(),/sign in/i);
    });
    await run("Play opens sign-in",()=>gated("online",()=>click(main("online"))));
    await run("Puzzles",()=>primary("lab","#another","#studyBoard"));
    await run("Learn",()=>primary("paths","#syllabus .levels83 button"));
    await run("Home",()=>primary("home","#start78","#puzzle78"));
    for(const id of ["vision","variants"]) {
      await run("Home to "+id,async()=>{
        if(!await loc("#home").isVisible()) await click(main("home"));
        await click("#home [data-go="+id+"]");
        await ready(id,".panel button","#"+id+" .board");
        if(id==="variants") {
          await loc('#variants select[aria-label="Variant"]').selectOption("hill");
          assert.match(await loc("#variants").innerText(),/center square/i);
        }
      });
    }
    if(!mobile)await run("Live Games offline state",async()=>{
      await primary("watch","#watchRefresh");
      assert.match(await loc("#watchStatus").innerText(),/paused|retry|unavailable/i);
    });
    for(const id of ["online","circle","account"]) {
      await run("More to "+id+" requires sign-in",()=>gated(id,()=>drawer(id)));
    }
    // Match real visible content, not just the static page heading. Network-only
    // pages must give the visitor a retry or a useful offline message.
    for(const [id,anchor,board] of [
      ["arena","#amode","#aboard"], ["lab","#puzzleModes97","#studyBoard"],
      ["double97",".dtQuestion","#double97 .dtOption:first-child .dtBoard"],
      ["rush","#rushStart:enabled"],["dailyThree","#side67","#board67"],
      ["guessElo","#guessStage88","#board88"],["captures","select","#captures .board"],
      ["tactics","#tnext","#tboard"],["coach","#start84"],["paths","#syllabus .levels83 button"],
      ["study","#studyChooser #findStudy71"],["creator",".body68 button"],
      ["journal84","#mode84"], ["watch","#watchRefresh"], ["gameReview","#reviewPGN"],
      ["analysisBoard","#flip66","#board66"], ["review",".library button"],
      ["players","#playerContent button"],["importGame","#text66"],["editor","#edit66","#board66"],
      ["scanner","#scanImage66"],["chessClock","#clockStart66:enabled"],
      ["endings",".tbMoves66 button","#board66"],["library","#cards button"],
      ["train","#hint","#board"],["progress","#path97"],["activity66",".panel h3"],
      ["support","#feedbackType"],["settings","#themeChoice","#appearancePreview"]
    ]) {
      await run("More to "+id,async()=>{
        await drawer(id);
        await ready(id,anchor,board);
        if(id==="watch") assert.match(await loc("#watchStatus").innerText(),/paused|retry|unavailable/i);
        if(id==="players") assert.match(await loc("#playersStatus").innerText(),/unavailable|connection/i);
        if(id==="double97") assert.equal(await loc("#double97 .dtBoard > span").count(),128);
        if(id==="analysisBoard"){
          const first=loc("#board66 [data-square]").first();
          const before=await first.getAttribute("data-square");
          await click("#flip66");
          assert.notEqual(await first.getAttribute("data-square"),before);
          await click("#flip66");
          const upload=text=>loc("#analysisFile123").setInputFiles({
            name:"local.pgn",mimeType:"application/x-chess-pgn",buffer:Buffer.from(text)
          });
          await upload("1. e4 e5 2. Nf3 Nc6 *");
          const status=loc("#analysisFile123Status");
          await status.filter({hasText:"Loaded 4 half-moves"}).waitFor();
          const position=await loc("#fen66").inputValue();
          assert.match(position,/2n5/);
          await upload("1. e5 *");
          await status.filter({hasText:/illegal/}).waitFor();
          assert.equal(await loc("#fen66").inputValue(),position);
          await click("#reset66");
          await click("#next66");
          assert.match(await loc("#fen66").inputValue(),/4P3/);
        }
      });
    }
    await run("Board theme on guest preview and puzzle",async()=>{
      if(!await loc("#settings").isVisible())await drawer("settings");
      const color=selector=>loc(selector+" .dark").first().evaluate(s=>getComputedStyle(s).backgroundColor);
      const previous=await color("#appearancePreview");
      await loc("#themeChoice").selectOption("ocean");
      // Wait for the selected theme's final color, including CSS transitions.
      await page.waitForFunction(()=>getComputedStyle(document.querySelector("#appearancePreview .dark")).backgroundColor==="rgb(84, 122, 153)");
      const ocean=await color("#appearancePreview");
      assert.notEqual(ocean,previous);
      await primary("lab","#another","#studyBoard");
      assert.equal(await color("#studyBoard"),ocean);
    });
    for(const [route,id,anchor,board] of [
      ["sprint","lab","#another","#studyBoard"],["youtube","lab","#another","#studyBoard"],
      ["sprint&utm_source=youtube","lab","#another","#studyBoard"],
      ["tactics","lab","#another","#studyBoard"],["starter97","tactics","#tnext","#tboard"],
      ["double97&pair=24","double97",".dtQuestion"],["opening-0-w","train","#hint","#board"]
    ]){
      await run("Deep link "+route,async()=>{
        await go("?go="+route);
        await ready(id,anchor,board);
        if (/^(sprint|youtube)/.test(route)) {
          assert.equal(new URL(page.url()).search,"?go=lab");
          assert.equal(await loc("#yt106,[data-youtube106],#ghost124,#labGhost124").count(),0);
          assert.equal(await loc("#puzzleModes97 > *:visible").count(),5);
          assert.ok(await loc("#raceLaunch99").isVisible());
        }
        if (id==="double97") assert.match(await loc("#double97 .dtSide").innerText(),/Pair 24\b/);
      });
    }
    console.log("NAV SUMMARY",width,"passed",passed.length,"issues",failures.length,"blocked remote origins",remote.size);
    if(failures.length) throw Error("Navigation "+width+"px\n"+failures.join("\n"));
  } finally {
    await ctx.close();
  }
};
