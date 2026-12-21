// Guest data comes from the normal Stockfish review workflow on localhost.
const assert=require("node:assert/strict");
module.exports=async function(browser,baseURL,width){
  const ctx=await browser.newContext({viewport:{width,height:width<600?844:900},
    locale:"en-US",reducedMotion:"reduce",serviceWorkers:"block"});
  const origin=new URL(baseURL).origin;
  await ctx.route("**/*",r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
  const page=await ctx.newPage(),errors=[];
  page.setDefaultTimeout(10000);
  page.on("pageerror",e=>errors.push(e.stack||e.message));
  const find=s=>page.locator(s);
  const go=async id=>{
    await page.goto(baseURL+"?go="+id,{waitUntil:"domcontentloaded"});
    await find("#"+id).waitFor({state:"visible"});
  };
  const waitText=(s,word,timeout=10000)=>page.waitForFunction(([s,word])=>
    document.querySelector(s)?.textContent.includes(word),[s,word],{timeout});
  const review=async (pgn,side)=>{
    await go("gameReview");
    await find("#reviewPGN").fill(pgn);
    await find("#trainingSide").selectOption(side);
    await find("#depth").selectOption("8");
    await find("#reviewStart").click();
    await waitText("#reviewStatus","Review complete",45000);
    await find("#gameReview .head70 [data-go=journal84]").click();
    await find("#journal84 .head70 [data-go=coach]").click();
  };
  const move=async (from,to)=>{
    for(const square of [from,to])await find('#aboard [data-square="'+square+'"]').click();
  };
  const fits=async screen=>assert.ok(await page.evaluate(()=>
    document.documentElement.scrollWidth<=innerWidth+2),screen+" overflows at "+width);
  try{
    await go("coach");
    await waitText("#ghost99","0 reviewed games");
    const option=find("#amode option[value=ghost99]");
    // Inspect the option itself. The parent select remains usable for other opponents.
    const locked=()=>option.evaluate(el=>el.disabled && el.matches(":disabled"));
    assert.equal(await option.count(),1);
    assert.ok(await locked());
    await review('[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0',"w");
    await waitText("#ghost99","1 reviewed game");
    assert.ok(await locked());
    assert.equal(await find("#ghostPlay99").count(),0);
    await review('[Result "1/2-1/2"]\n\n1. d4 d5 2. c4 e6 3. Nc3 Nf6 4. Nf3 Be7 1/2-1/2',"b");
    await waitText("#ghost99","2 reviewed games");
    assert.match(await find("#ghost99").innerText(),/8 of your moves/);
    assert.ok(await option.evaluate(el=>!el.disabled && el.matches(":enabled")));
    await fits("Ghost Opponent coach");
    await find("#ghostSide99").selectOption("b");
    await find("#ghostPlay99").click();
    await waitText("#ghostHint99","Replayed");
    assert.equal(await find("#amode").inputValue(),"ghost99");
    assert.equal(await find("#aside").inputValue(),"b");
    assert.match(await find("#ahistory").textContent(),/1\. e4/);
    await move("e7","e5");
    await waitText("#ghostHint99","Qh5");
    assert.match(await find("#ghostHint99").innerText(),/Replayed/);
    await move("g8","f6");
    await waitText("#ghostHint99","Estimated");
    await fits("Ghost Opponent practice");
    await find("#aside").selectOption("w");
    await move("d2","d4");
    await waitText("#ghostHint99","Replayed");
    assert.match(await find("#ahistory").textContent(),/d4!* d5/);
    await find("#amode").selectOption("free");
    assert.ok(await find("#ghostHint99").isHidden());
    assert.deepEqual(errors,[]);
    console.log("Guest Ghost Opponent review, unlock and both colors passed",width);
  }catch(error){
    const status=await page.evaluate(()=>["ghost99","reviewStatus","astatus","ghostHint99","ahistory"]
      .map(id=>[id,document.getElementById(id)?.textContent?.slice(0,360)])).catch(()=>[]);
    throw Error("Ghost Opponent at "+width+"px. "+JSON.stringify({status,errors})+"\n"+error.stack,{cause:error});
  }finally{await ctx.close()}
};
