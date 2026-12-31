// Real local Crownforge WASM, fixture account, isolated speech and AI services.
const {chromium}=require('playwright');
const check=require('./workspace140.cjs');
const assert=require('node:assert/strict');

const game='[White "Private Player"]\n[Black "Black"]\n\n1. f3 {[%clk 0:01:00]} e5 {[%clk 0:01:01]} 2. g4 {[%clk 0:00:25]} Qh4# 0-1';
async function run(browser,width) {
  const {page,context,errors}=await check(browser,width,false,{live:true,practice:new Map(),timeout:80000});
  try {
    page.setDefaultTimeout(20000);
    const coach=page.locator('.cf-coach'), editor=page.locator('.cf-editor');
    const click=(parent,name)=>parent.getByRole('button',{name,exact:true}).click();
    const tab=name=>click(page.locator('.tabs288'),name);
    let requests=0;
    await page.route('**/functions/v1/ai-chess-coach',async route=>{
      ++requests;
      const body=route.request().postDataJSON();
      const [p]=body.points;
      assert.equal(body.mode,'game_review');
      assert.deepEqual(Object.keys(p).sort(),['fen','playedMove']);
      assert.equal(p.playedMove,'g2g4');
      const bestMove=await page.evaluate(()=>window.testRows[2].bestU);
      return route.fulfill({json:{points:[{playedMove:p.playedMove,bestMove,takeaway:'Compare the queen check.'}]}});
    });
    await page.evaluate(pgn=>{
      window.page('settings');
      window.utterances=[];
      const voices=['Mira','Tom'].map(name=>({lang:'en-US',name,voiceURI:name,localService:true}));
      Object.defineProperty(window.speechSynthesis,'getVoices',{value:()=>voices});
      Object.defineProperty(window.speechSynthesis,'speak',{value:s=>window.utterances.push(s)});
      Object.defineProperty(window.speechSynthesis,'cancel',{value:()=>{}});
      window.SpeechSynthesisUtterance=class {constructor(text){this.text=text}};
      window.addEventListener('review66',e=>{window.testRows=e.detail});
      window.academyReview(pgn,'w');
    },game);
    await coach.waitFor({timeout:90000});
    await page.waitForFunction(()=>document.getElementById('cf-review-style')?.sheet);
    await page.locator('#reviewPosition').filter({hasText:'g4'}).waitFor();
    assert.equal(await page.locator('#reviewBoard .sq').count(),64);
    assert.ok(await coach.locator('.cf-face').evaluate(node=>getComputedStyle(node).backgroundImage.includes('portraits.webp')));
    assert.match(await coach.innerText(),/Atlas/);
    assert.equal(requests,0);
    const timeline=page.locator('.cf-chart');
    if(width===390){
      await click(timeline,'Review with Atlas');
      assert.equal(await coach.evaluate(el=>el===document.activeElement),true);
    }
    const slider=timeline.locator('input');
    const choose=label=>timeline.locator('select').selectOption({label});
    await choose('Clocks');
    assert.match(await timeline.innerText(),/0:00:25/);
    await slider.press('Home');
    await page.locator('#reviewPosition').filter({hasText:'f3'}).waitFor();
    assert.match(await timeline.innerText(),/0:01:00/);
    await choose('Move loss');
    await choose('Material');
    assert.match(await timeline.innerText(),/0 pts/);
    await choose('Evaluation');
    await tab('Stats');
    assert.match(await page.locator('.cf-stats').innerText(),/At or below 30s/);
    await page.locator('.cf-jump').filter({hasText:'g4'}).first().click();
    await coach.waitFor();
    assert.match(await coach.innerText(),/Qh4#/);
    await click(coach,'Threats');
    assert.match(await coach.locator('.cf-output').innerText(),/Qh4#/);
    await click(coach,'What if?');
    const legal=coach.getByLabel('Try a legal move');
    await legal.waitFor();
    assert.equal(await legal.inputValue(),'g2g4');
    assert.equal(await coach.locator('.cf-choices button').count(),3);
    assert.match(await coach.locator('.cf-response').innerText(),/−M1/);
    await legal.selectOption('e2e4');
    assert.match(await coach.locator('.cf-response').innerText(),/e4/);
    await coach.locator('.cf-choices button').first().click();
    assert.match(await coach.locator('.cf-response').innerText(),/#1 of/);
    await click(coach,'Ask AI');
    await coach.getByText('Compare the queen check.').waitFor();
    assert.equal(requests,1);
    await click(coach,'Customize');
    await click(editor,'Ember');
    await click(editor,'Create');
    await editor.getByLabel('Avatar name').fill('Sky');
    await editor.getByLabel('Hairstyle').selectOption({label:'Curls'});
    await editor.getByLabel('Accessory').selectOption({label:'Crown'});
    await editor.getByLabel('English voice').selectOption('Tom');
    if(width===390){
      await page.setViewportSize({width:320,height:640});
      assert.ok(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      await page.setViewportSize({width,height:875});
    }
    await click(editor,'Preview voice');
    assert.equal(await page.evaluate(()=>window.utterances.at(-1).voice.name),'Tom');
    assert.ok(await editor.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await click(editor,'Use coach');
    assert.match(await coach.innerText(),/Sky[\s\S]*Playful challenger/);
    await click(coach,'Listen');
    const speech=await page.evaluate(()=>window.utterances.at(-1));
    assert.equal(speech.voice.name,'Tom');
    assert.doesNotMatch(speech.text,/Private Player|Sky/);
    assert.match(speech.text,/queen H 4, checkmate/);
    await click(coach,'Stop');
    await click(coach,'Ask AI');
    await click(coach,'Ask AI');
    assert.equal(requests,1);
    assert.match(await coach.locator('.cf-output').innerText(),/Compare the queen check/);
    await coach.locator('.cf-line button').first().click();
    assert.match(await page.locator('#reviewPosition').innerText(),/Engine line/);
    await page.locator('#played70').click();
    await tab('Moves');
    await tab('Overview');
    await page.evaluate(()=>window.academyReview('1. e4 e5 *','w'));
    await page.locator('#reviewStatus').filter({hasText:/2 moves analyzed/}).waitFor({timeout:90000});
    await coach.waitFor();
    assert.match(await coach.innerText(),/Sky/);
    assert.equal(await page.locator('.cf-coach').count(),1);
    assert.equal(await timeline.locator('option[value="3"]').isDisabled(),true);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await click(coach,'Customize');
    assert.equal(await editor.count(),1);
    await page.evaluate(()=>window.dispatchEvent(new Event('liveStart')));
    assert.equal(await editor.isVisible(),false);
    assert.deepEqual(errors,[]);
    console.log('PASS Crownforge review, stats, all roots, custom avatar, speech and AI',width);
  } catch(e) {
    console.error((await page.locator('body').innerText()).slice(-1300));throw e;
  } finally {await context.close()}
}
(async()=>{
  const browser=await chromium.launch(process.env.CHROME_BIN?{executablePath:process.env.CHROME_BIN}:{});
  try{for(const width of [390,1380])await run(browser,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
