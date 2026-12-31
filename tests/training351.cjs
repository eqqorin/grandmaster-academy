const assert=require('node:assert/strict');
const fs=require('node:fs');

module.exports=async function training(page,fit){
  const online=fs.readFileSync('online.js','utf8');
  assert.doesNotMatch(online,/lichess/i);
  assert.match(online,/Play Stockfish/);
  assert.equal(fs.existsSync('lichess.mjs'),false);
  const redirect=fs.readFileSync('lichess.html','utf8');
  assert.match(redirect,/content="0;url=\/"/);
  assert.doesNotMatch(redirect,/<script|lichess\.org/i);
  assert(await page.evaluate(()=>!academyViews.getElementById('lichessLobby')&&!academyViews.getElementById('lichessSettings')&&!!academyViews.getElementById('casual')));
  const saved=await page.evaluate(()=>{
    const prefix='gm84:'+academyLocalProfile+':';
    return ['session','coach254','seed254'].map(key=>[prefix+key,localStorage.getItem(prefix+key)]);
  });
  const {drills264}=await import('../drills264.mjs');
  const ids=['knightFork','preventMate'].flatMap((topic,i)=>drills264.filter(row=>row[4]===topic).slice(0,i?2:3).map(row=>row[0]));
  assert.equal(new Set(ids).size,5);
  const restore=(count,age=0)=>page.evaluate(({count,age,ids})=>{
    const owner=academyLocalProfile,prefix='gm84:'+owner+':',d=new Date();
    const day=Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000-age;
    const workout={day,start:Date.now(),ids,focus:'Knight fork',done:[...ids.slice(0,count),ids[0],'unrelated']};
    localStorage.setItem(prefix+'coach254',JSON.stringify({games:[],workout}));
    localStorage.setItem(prefix+'session',JSON.stringify({key:'daily254-'+day,started:true,ids,topic:workout.focus,done:[ids[1]]}));
    window.dispatchEvent(new CustomEvent('coachRestored254',{detail:owner}));
  },{count,age,ids});
  try{
    for(const [width,height] of [[390,844],[1440,900]]){
      await page.setViewportSize({width,height});
      const tools=page.locator('#clubTools351'),toggle=page.locator('#clubToggle351');
      assert(await tools.isHidden());
      assert(await toggle.evaluate(button=>{
        const row=button.parentElement;
        const controls=[...row.querySelectorAll(':scope > button')].filter(b=>b.getClientRects().length);
        return controls.length===3&&controls.every(b=>Math.abs(b.offsetTop-button.offsetTop)<3&&b.offsetHeight>=44);
      }),'Club shortcuts fit one row at '+width);
      await toggle.click();
      await tools.locator('#openSocials138').waitFor();
      assert.equal(await tools.locator('button').count(),4);
      await fit('Club tools '+width);
      await toggle.click();
      await restore(1);
      const resume=page.locator('#continue264');
      await resume.filter({hasText:'Resume · 2/5'}).waitFor();
      assert.equal(await page.locator('#homeFocus84').textContent(),'Knight fork');
      assert.equal(await page.locator('#homeDaily351').evaluate(el=>el.value),2);
      await fit('Resume at home '+width);
      await resume.click();
      await page.locator('#start84:enabled').filter({hasText:'Resume training'}).waitFor();
      assert.equal(await page.locator('#goalTitle84').textContent(),'Knight fork');
      assert.equal(await page.locator('#dailyMeter254').evaluate(el=>el.value),2);
      const goals=page.locator('#trainingDetails351 > summary');
      assert(await page.locator('#goals259').isHidden());
      await fit('Coach today '+width);
      await goals.click();
      await page.locator('#goals259').waitFor();
      await fit('Coach details '+width);
      await goals.click();
      await page.evaluate(()=>window.dispatchEvent(new CustomEvent('studyLink265',{detail:'weekly'})));
      await page.locator('#reports351[open] #summary257[open] > summary').waitFor();
      await page.evaluate(()=>page('home'));
      await restore(5);
      await resume.filter({hasText:'5/5 puzzles solved'}).waitFor();
      await restore(5,1);
      await page.waitForFunction(()=>document.getElementById('homeDaily351')?.hidden);
      assert.doesNotMatch(await resume.innerText(),/5\/5|Resume/);
    }
  }finally{
    await page.evaluate(rows=>{
      for(const [key,value] of rows)if(value===null)localStorage.removeItem(key);else localStorage.setItem(key,value);
      window.dispatchEvent(new CustomEvent('coachRestored254',{detail:academyLocalProfile}));
    },saved);
  }
  console.log('PASS signed-in training, scoped progress, day rollover, club links and retired external lobby on phone and desktop');
};
