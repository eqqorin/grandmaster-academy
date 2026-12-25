// Exercise two isolated browser stores against one account, with a real offline context.
const fs=require('node:fs'),assert=require('node:assert/strict');
module.exports=async browser=>{
 await require('./challenge247.cjs')(browser);
 const events=new Map(),lessons=new Set(),errors=[];
 let dropped=false;
 const make=async width=>{
  const ctx=await browser.newContext({viewport:{width,height:820},hasTouch:width<600});
  const page=await ctx.newPage();page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',async route=>{
   const req=route.request(),path=new URL(req.url()).pathname.slice(1);
   if(!path)return route.fulfill({contentType:'text/html',body:'<meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/practice243.css"><link rel="stylesheet" href="/learning244.css"><script src="/pieces.js"></script><button data-records245>Records</button><script>window.academyLocalProfile="same-player"</script><script type="module" src="/learning244.js"></script>'});
   if(path==='account.js')return route.fulfill({contentType:'text/javascript',body:'export const access=async()=>"fake",signedIn=()=>true,beginLearningFactor=async()=>{},verifyLearningFactor=async()=>{}'});
   if(path==='config.js')return route.fulfill({contentType:'text/javascript',body:'export const project="https://fixture.invalid",publishable="fake"'});
   if(path.startsWith('rest/')){
    const {op,args}=req.postDataJSON();
    if(path.endsWith('records245'))return route.fulfill({json:{progress:{completed_lessons:lessons.size,total_lessons:10},solved:[...events.values()].filter(x=>x==='attempt').length}});
    assert.equal(args.owner,'same-player');
    if(op==='pull'||op==='recent')return route.fulfill({json:{rows:[],recent:[]}});
    events.set(args.key,op);
    if(op==='solve')lessons.add(args.data.lesson);
    if(width===360&&op==='solve'&&!dropped){dropped=true;return route.abort('failed')}
    return route.fulfill({json:{ack:args.key}});
   }
   if(!['devices246.js','practice243.css','pieces.js','learning244.css','learning244.js','study243.mjs','practice243.js','board-motion.js','assets/chess.mjs'].includes(path))return route.abort();
   return route.fulfill({contentType:path.endsWith('css')?'text/css':'text/javascript',body:fs.readFileSync(path)});
  });
  await page.goto('https://fixture.invalid/');
  const click=name=>page.getByRole('button',{name,exact:true}).click();
  const text=name=>page.getByText(name,{exact:true});
  await click('Records');await text('All practice lessons').click();
  await click(width===360?'Take an undefended queen':'Castle into safety');
  await page.locator('[data-cell="d2"]').waitFor();
  return {ctx,page,click,text};
 };
 const [phone,pc]=await Promise.all([make(360),make(1366)]);
 try{
  await phone.page.evaluate(()=>{
   Object.defineProperty(document,'hidden',{configurable:true,value:true});
   document.dispatchEvent(new Event('visibilitychange'));
   delete document.hidden;
   document.dispatchEvent(new Event('visibilitychange'));
  });
  await phone.ctx.setOffline(true);
  await phone.page.waitForFunction(()=>!navigator.onLine);
  const solve=async(t,from,to,answer)=>{
   for(const sq of [from,to])await t.page.locator('[data-cell="'+sq+'"]').click();
   await t.click(answer);
  };
  await Promise.all([solve(phone,'d2','d5','No black piece can recapture'),solve(pc,'e1','g1','The king would cross an attacked square')]);
  await phone.text('Changes waiting to sync.').waitFor();
  await pc.text('Lesson recorded.').waitFor();
  assert.equal(events.size,2);assert.deepEqual([...lessons],['castle']);
  await phone.ctx.setOffline(false);
  await phone.page.waitForFunction(()=>navigator.onLine);
  await phone.page.waitForFunction(()=>Object.keys(localStorage).filter(k=>k.includes(':out:')).length===1);
  await phone.page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await phone.text('Lesson recorded.').waitFor();
  assert(dropped);assert.equal(events.size,4);assert.equal(lessons.size,2);
  for(const t of [phone,pc]){
   await t.click('Back to records');
   await t.text('2 of 10 lessons complete · 2 correct practice moves tracked').waitFor();
   assert.equal(await t.page.evaluate(()=>Object.keys(localStorage).filter(k=>k.includes(':out:')).length),0);
  }
  await phone.ctx.setOffline(true);await phone.page.waitForFunction(()=>!navigator.onLine);
  await phone.click('Refresh records');await phone.text('Practice offline').waitFor();
  await phone.ctx.setOffline(false);
  await phone.text('2 of 10 lessons complete · 2 correct practice moves tracked').waitFor();
  assert.deepEqual(errors,[]);
  console.log('PASS simultaneous same-account practice, background switch, offline, lost response and recovery');
 }finally{await Promise.all([phone.ctx.close(),pc.ctx.close()])}
};
