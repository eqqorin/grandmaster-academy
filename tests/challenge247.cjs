const fs=require('node:fs'),assert=require('node:assert/strict');
module.exports=async browser=>{
 const ctx=await browser.newContext({viewport:{width:375,height:812},hasTouch:true});
 const page=await ctx.newPage();
 page.setDefaultTimeout(8000);
 const errors=[],moves=[];
 page.on('pageerror',e=>errors.push(e.message));
 let state={ticket:'original',seq:0,id:'test',fen:'6k1/8/8/3q4/8/8/3R4/6K1 w - - 0 1',path:[],ordinal:1,done:false,difficulty:900,rating:900};
 await page.route('**/*',async route=>{
  const req=route.request(),p=new URL(req.url()).pathname.slice(1);
  const js=body=>route.fulfill({contentType:'application/javascript',body});
  if(p==='puzzle/')return route.fulfill({contentType:'text/html',body:fs.readFileSync('puzzle/index.html','utf8').replace(/<script[^>]*><\/script>/g,'').replace('<body class="gm-public page201 puzzle201" hidden>',`<body class="gm-public page201 puzzle201"><script src="fixture247.js"></script><script type="module" src="puzzle.js"></script>`)});
  if(p==='puzzle/fixture247.js')return js("window.academyLocalProfile=\"player\";sessionStorage.setItem(\"gm-auth-tab-v1\",JSON.stringify({user:{id:\"player\"},access_token:\"fixture\"}));window.academyBoardTheme={read:()=>({})};window.academyPiece=()=>document.createElement('span');");
  if(p==='config.js')return js('export const project="https://fixture.invalid",publishable="fixture"');
  if(p==='signals125.js')return js('export const usage125=()=>()=>{}');
  if(p==='previous97.js')return js('');
  if(['puzzle/puzzle.js','puzzle/guest90.js','puzzle/bank.js','assets/chess.mjs'].includes(p))return js(fs.readFileSync(p));
  if(p.endsWith('academy_challenge')){
   const x=req.postDataJSON();
   if(x.action==='move'){
    moves.push(x);
    if(x.revision===state.seq){
     state={...state,seq:1,attempts:1,verdict:'miss'};
     return route.abort('failed');
    }
    return route.fulfill({json:{...state,verdict:'refresh'}});
   }
   return route.fulfill({json:state});
  }
  return route.fulfill({contentType:'text/css',body:''});
 });
 try{
  await page.goto('https://fixture.invalid/puzzle/');
  const play=async()=>{
   await page.locator('[data-square="d2"]').click();
   await page.locator('[data-square="d3"]').click();
   await page.getByText(/Move d2d3 waiting to sync/).waitFor();
  };
  await page.locator('[data-square="d2"]').waitFor();
  await ctx.setOffline(true);await page.waitForFunction(()=>!navigator.onLine);
  await play();assert.equal(moves.length,0);
  await ctx.setOffline(false);
  await page.getByText('Position updated from your account.').waitFor();
  assert.equal(moves.length,2);assert.deepEqual(moves[0],moves[1]);
  assert.equal(state.attempts,1);
  await ctx.setOffline(true);await page.waitForFunction(()=>!navigator.onLine);
  await play();
  state={...state,seq:2};
  await ctx.setOffline(false);
  await page.reload();
  await page.locator('[data-square="d2"]').waitFor();
  assert.equal(await page.evaluate(()=>localStorage.getItem('gm247:challenge:player')),null);
  assert.equal(state.attempts,1);assert.deepEqual(errors,[]);
  console.log('PASS Daily Puzzle offline move, dropped response, replay and superseded position');
 }finally{await ctx.close()}
};
