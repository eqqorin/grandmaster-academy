// Real public puzzle, no player or backend access. Exercise a board repaint
// and a navigation so a handle cannot be tied to a single set of squares.
const assert=require("node:assert/strict");
module.exports=async function resize123(browser,baseURL,width){
  const origin=new URL(baseURL).origin;
  assert.match(origin,/^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
  const ctx=await browser.newContext({viewport:{width,height:844},hasTouch:width<700,serviceWorkers:"block"});
  try{
    await ctx.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    const page=await ctx.newPage(), errors=[];
    page.setDefaultTimeout(6500);
    page.on("pageerror",e=>errors.push(e.message));
    await page.goto(baseURL+"puzzle/index.html",{waitUntil:"domcontentloaded"});
    const board=page.locator("#board"),grip=page.getByRole("slider",{name:"Board size"});
    const size=async()=>Math.round((await board.boundingBox()).width);
    const fit=async()=>{
      assert.equal(await board.locator(":scope > button").count(),64);
      const b=await board.boundingBox(),h=await grip.boundingBox();
      assert.ok(Math.abs(b.width-b.height)<1);
      assert.ok(Math.abs(b.x+b.width-h.x-h.width)<2 && h.y>=b.y+b.height-1);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    };
    await grip.waitFor();
    await fit();
    const initial=await size(),g=await grip.boundingBox();
    const before=await board.innerText();
    const x=g.x+g.width/2,y=g.y+g.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x-54,y-54,{steps:5});
    await page.mouse.up();
    const small=await size();
    assert.ok(small<initial-25);
    await fit();
    assert.equal(await board.innerText(),before);
    await page.reload({waitUntil:"domcontentloaded"});
    await grip.waitFor();
    assert.equal(await size(),small);
    await grip.press("ArrowRight");
    assert.equal(await size(),small+8);
    await grip.press("End");
    assert.ok(await size()>=initial-1);
    await grip.press("Home");
    assert.ok(await size()<initial);
    await page.getByRole("button",{name:"Reset board size"}).click();
    assert.equal(await size(),initial);
    assert.equal(await page.evaluate(()=>localStorage.getItem("gm-board-size123")),null);
    await board.locator("button").first().click();
    await fit();
    assert.equal(await grip.count(),1);
    assert.deepEqual(errors,[]);
    console.log("Board size, grip alignment, keyboard, persistence and reset passed",width);
  }finally{await ctx.close()}
};
