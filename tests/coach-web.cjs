// Real browser, local assets, fixture membership. No remote user or paid API calls.
const {chromium}=require('playwright');
const check=require('./workspace140.cjs');
const assert=require('node:assert/strict');
const fen='2q3k1/8/8/3N4/8/8/6PP/6K1 w - - 0 14';
const options=process.env.CHROME_BIN ? {executablePath:process.env.CHROME_BIN} : {channel:'chrome'};
(async()=>{
  const browser=await chromium.launch(options);
  try{
    for(const w of [390,1440]){
      const {page,context,errors}=await check(browser,w,false,{live:true,practice:new Map(),timeout:120000});
      try{
        page.setDefaultTimeout(60000);
        let puzzles=[],solves=0;
        await page.route('**/rest/v1/rpc/save_personal_puzzles',r=>{
          puzzles=r.request().postDataJSON().p_puzzles;
          return r.fulfill({json:puzzles.length});
        });
        await page.route('**/rest/v1/personal_puzzles?*',r=>r.fulfill({json:puzzles.map(p=>({...p,id:'abc',
          next_review_at:'2020-01-01',solved_count:0}))}));
        await page.route('**/rest/v1/rpc/review_personal_puzzle',r=>{
          solves++;
          assert.equal(r.request().postDataJSON().p_move,'d5e7');
          return r.fulfill({json:{correct:true,next_review_at:'2030-01-01'}});
        });
        await page.route('**/functions/v1/ai-chess-coach',r=>{
          const {mode,points,level}=r.request().postDataJSON();
          return r.fulfill({json:mode==='game_review'?{points:points.map(p=>({...p,takeaway:'Compare both checks. Count the defenders.'}))}:
            {level,hint:['Look for a check.','Focus on e7.','Try Ne7+.'][level-1],...(level===3?{pvSan:'14. Ne7+ Kf7 15. Nxc8'}:{})}});
        });
        const stored=page.waitForResponse("**/rest/v1/rpc/save_personal_puzzles",{timeout:60000});
        await page.evaluate(fen=>{
          window.page('gameReview');
          window.dispatchEvent(new CustomEvent('practiceFinished',{detail:{pgn:'[SetUp "1"]\n[FEN "'+fen+'"]\n\n14. g3 *',side:'w'}}));
        },fen);
        await stored;
        assert.equal(puzzles.length,1);assert.equal(puzzles[0].solution_pv[0],'d5e7');
        await page.locator('#gmaReviewDrill').click();
        const drill=page.locator('#gmaDrill');
        await drill.locator('[data-square=d5]').click();
        await drill.locator('[data-square=e7]').click();
        await drill.getByText(/Correct!/).waitFor();
        assert.equal(solves,1);
        await drill.getByText('Close').click();
        await page.evaluate(()=>{window.page('settings');window.academyReview('1. f3 e5 2. g4 Qh4# 0-1','w');});
        await page.locator('.graph288 input').waitFor({timeout:120000});
        await page.locator('.tabs288').getByRole('button',{name:'Moves',exact:true}).click();
        await page.locator('#gmaReviewCoach button').click();
        await page.locator('#gmaReviewCoach').getByText(/Compare both checks/).waitFor();
        assert.match(await page.locator('#gmaReviewCoach').innerText(),/Qh4#/);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
        console.log('PASS member puzzles and full PGN review',w);
        await page.goto('https://academy.test/game-review/');
        for(const sq of ['h5','e2']) await page.locator('#position [data-square='+sq+']').click();
        await page.locator('#sampleCoach button').click();
        await page.locator('#sampleCoach').getByText(/Compare both checks/).waitFor();
        await page.route('**/rest/v1/comeback_challenges?*',r=>r.fulfill({json:[{fen,title:'Practice fork',player_color:'w',survival_probability:25,saves_count:0,attempts_count:0}]}));
        await page.goto('https://academy.test/comeback/?id=aaa00000-0000-4000-8000-000000000001');
        for(let level=1;level<=3;level++){
          await page.locator('#gmaHint').click();
          await page.locator('#gmaHintText').getByText(new RegExp('Hint '+level+' of 3')).waitFor();
          assert.equal((await page.locator('#gmaHintText').textContent()).includes('Ne7+'),level===3);
        }
        await page.locator('#board [data-square=d5]').click();
        await page.locator('#board [data-square=e7]').click();
        assert.equal(await page.locator('#gmaHintText').textContent(),'');
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
        assert.deepEqual(errors,[]);
        console.log('PASS public review and progressive hints',w);
      }catch(e){
        console.error('Visible state',page.url(),(await page.locator('body').innerText()).slice(-1000));
        throw e;
      }finally{await context.close();}
    }
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
