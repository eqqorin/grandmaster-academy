// Exercise the bundled Crownforge worker as a guest. No synthetic engine output.
const assert=require("node:assert/strict");

module.exports=async function lines123(browser,baseURL,width){
  const {Chess}=await import("../assets/chess.mjs");
  const {origin}=new URL(baseURL);
  assert.match(origin,/^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/);
  const ctx=await browser.newContext({viewport:{width,height:870},hasTouch:width<721,
    locale:"en-US",reducedMotion:"reduce",serviceWorkers:"block"});
  try{
    await ctx.route("**/*",route=>{
      const req=route.request();
      return new URL(req.url()).origin===origin&&["GET","HEAD"].includes(req.method())?
        route.continue():route.abort();
    });
    if(ctx.routeWebSocket)await ctx.routeWebSocket(/.*/,socket=>socket.close());
    const page=await ctx.newPage(),errors=[];
    const find=s=>page.locator(s);
    page.setDefaultTimeout(8500);
    page.on("pageerror",e=>errors.push(e.message));
    const go=id=>page.goto(baseURL+"?go="+id,{waitUntil:"domcontentloaded"});
    const ten=Array.from({length:10},(_,i)=>String(i+1));
    async function choices(id){
      await find(id).waitFor({state:id==="#pv84"?"attached":"visible"});
      assert.deepEqual(await find(id+" option").evaluateAll(nodes=>nodes.map(n=>n.value)),ten,id);
    }
    async function lines(selector,position){
      const count=Math.min(10,position.moves().length);
      await page.waitForFunction(({selector,count})=>document.querySelectorAll(selector).length===count,
        {selector,count},{timeout:35000});
      const rows=await find(selector).evaluateAll(nodes=>nodes.map(n=>({
        uci:n.dataset.move, text:(n.querySelector("span")||n).textContent,
      })));
      const first=rows.map(({uci,text},i)=>{
        const game=new Chess(position.fen());
        const line=text.trim().replace(/^\d+\s*·\s*/,"").split(/\s+/);
        const move=game.move(line[0]);
        if(selector.includes("engineLine"))assert.equal(uci,move.lan,"Button "+(i+1)+" must play its displayed move");
        for(const san of line.slice(1))game.move(san);
        return move.lan;
      });
      assert.equal(new Set(first).size,count,"Repeated move in "+JSON.stringify(rows));
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),
        selector+" overflows the viewport");
    }
    await go("analysisBoard");
    await choices("#analysisLines123");
    await choices("#pv84");
    await find("#analysisLines123").selectOption("10");
    assert.equal(await find("#pv84").inputValue(),"10");
    await lines("#insight66 .engineLine123",new Chess());
    const mate=new Chess("rnbQ4/ppp4k/7p/5pp1/2B5/5N2/PPPN1PPP/R3K2R w KQ - 1 18");
    await find("#fen66").fill(mate.fen());
    await find("#load66").click();
    await lines("#insight66 .engineLine123",mate);
    const top=find("#insight66 .engineLine123").first();
    assert.equal(await top.locator("strong").innerText(),"White mates in 1");
    assert.equal(await top.locator("span").innerText(),"Qg8#");
    assert.match(await find("#insight66 small").innerText(),/^Depth 1 · 10 lines/);
    await top.click();
    assert.equal(await find("#turn66").innerText(),"Checkmate");
    assert.ok(new Chess(await find("#fen66").inputValue()).isCheckmate());
    // Test exact distances in quiet positions and follow a tactical mate
    // through every reply. The deeper line can replace the initial evaluation.
    async function checkMate(fen,distance,side="White"){
      const game=new Chess(fen);
      const expected=side+" mates in "+distance;
      await top.locator("strong").filter({hasText:expected}).waitFor({timeout:20000});
      assert.equal(await top.locator("strong").innerText(),expected);
      const san=(await top.locator("span").innerText()).split(/\s+/);
      assert.equal(san.length,2*distance-(game.turn()===side[0].toLowerCase()?1:0));
      for(const move of san)game.move(move,{strict:true});
      assert.ok(game.isCheckmate());
      assert.equal(game.turn(),side==="White"?"b":"w");
    }
    for(const [fen,distance,side] of [
      ["7k/8/5K2/8/8/8/8/5Q2 w - - 0 1",2],
      ["7k/8/8/5K2/8/8/8/5Q2 w - - 0 1",3],
      ["7k/8/8/8/5K2/8/8/5Q2 w - - 0 1",4],
      ["7k/8/8/8/8/5K2/8/5Q2 w - - 0 1",5],
      ["7k/8/8/8/8/5K2/P7/5Q2 w - - 0 1",5],
      ["r7/8/8/5k2/8/8/8/7K b - - 0 1",5,"Black"],
      ["7k/8/8/8/8/8/5K2/6Q1 b - - 1 1",5],
    ]){
      await find("#fen66").fill(fen);
      await find("#load66").click();
      await checkMate(fen,distance,side);
      await lines("#insight66 .engineLine123",new Chess(fen));
    }
    await find("#analysisLines123").selectOption("1");
    await find("#fen66").fill("5rk1/6pp/8/4Q1N1/8/8/8/6K1 w - - 0 1");
    await find("#load66").click();
    for(const distance of [5,4,4,3,3,2,2,1,1]){
      await checkMate(await find("#fen66").inputValue(),distance);
      await top.click();
    }
    assert.equal(await find("#turn66").innerText(),"Checkmate");
    assert.match(await find("#insight66").innerText(),/White wins/);
    await find("#analysisLines123").selectOption("10");
    const constrained=new Chess("7k/8/5K2/8/8/8/8/R7 b - - 0 1");
    await find("#fen66").fill(constrained.fen());
    await find("#load66").click();
    await lines("#insight66 .engineLine123",constrained);
    await go("gameReview");
    await choices("#reviewLines123");
    await find("#reviewLines123").selectOption("10");
    assert.equal(await find("#pv84").inputValue(),"10");
    await find("#reviewPGN").fill("1. e4 *");
    await find("#depth").selectOption("8");
    await find("#reviewStart").click();
    await find("#reviewStatus").filter({hasText:"Review complete"}).waitFor({timeout:35000});
    await find("#alts84 summary").waitFor();
    if(!await find("#alts84").evaluate(el=>el.open))await find("#alts84 summary").click();
    await lines("#alts84 > div > p",new Chess());
    assert.deepEqual(errors,[]);
    console.log("Crownforge showed mates in 1–5, ten distinct lines on the board and in review, and two in the constrained position",width);
  }finally{await ctx.close();}
};
