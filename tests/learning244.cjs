const assert=require('node:assert/strict'),fs=require('node:fs');
module.exports=async browser=>{
 await require('./devices247.cjs')(browser);
 for(const width of [360,1366]){
  const page=await browser.newPage({viewport:{width,height:800}});
  try{
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   const summary={lessons:4,puzzles:22,last:'2026-12-23'};
   const model={strong:true,staff:false,name:'Tutor',summary,
    roles:['parent','coach'].map(kind=>({mine:true,approved:true,kind})),
    links:['parent','coach'].map(kind=>({id:kind,student:'Learner',owner:true,kind,active:true,summary,tasks:[]}))};
   const ops=[],objects=new Map();
   await page.route('https://test.invalid/**',async route=>{
    const path=new URL(route.request().url()).pathname.slice(1);
    if(!path)return route.fulfill({contentType:'text/html',body:'<link rel="stylesheet" href="/practice243.css"><link rel="stylesheet" href="/learning244.css"><script src="/pieces.js"></script><button data-records245>Records</button><button data-learning244>Open</button><script>window.academyLocalProfile="fixture";window.academyReview=(pgn,side)=>window.review250={pgn,side}</script><script type="module" src="/learning244.js"></script>'});
    if(path==='account.js')return route.fulfill({contentType:'text/javascript',body:'export const access=async()=>"fixture",signedIn=()=>true,beginLearningFactor=async()=>({id:"factor"}),verifyLearningFactor=async()=>{}'});
    if(path==='config.js')return route.fulfill({contentType:'text/javascript',body:'export const project="https://test.invalid",publishable="fixture"'});
    if(path==='rest/v1/rpc/academy_files247'){
      const {bucket}=route.request().postDataJSON();
      return route.fulfill({json:[...objects.keys()].filter(k=>k.startsWith(bucket+'/')).map(k=>({path:k.slice(bucket.length+1),mine:true,bytes:6,added:'2026-12-23'}))});
    }
    if(path.startsWith('storage/v1/object/')){
      const key=path.slice(18),req=route.request();
      if(req.headers().authorization!=='Bearer fixture')return route.fulfill({status:403});
      if(req.method()==='POST'){objects.set(key,req.postData());return route.fulfill({json:{}})}
      if(req.method()==='DELETE'){
        const name=req.postDataJSON().prefixes[0];
        return route.fulfill({json:objects.delete(key+'/'+name)?[{name}]:[]});
      }
      return route.fulfill({body:objects.get(key)});
    }
    if(path.startsWith('rest/')){
     const {op,args}=route.request().postDataJSON();ops.push(op);
     if(path.endsWith('sync246'))return route.fulfill({json:{ack:args.key,rows:[]}});
     if(path.endsWith('records245'))return route.fulfill({json:op==='moves'?['e2e4','e7e5']:{
     progress:{completed_lessons:1,total_lessons:10},games:[{side:'white',result:'1-0',finished_at:'2026-12-23',id:'test'}],solved:2,week:3,weeklyGames:1,topics:args.enabled?[args.topic]:[],due:['first-capture']}});
     if(op==='assign')model.links[1].tasks=[{...args,id:'task'}];
     return route.fulfill({json:model});
    }
    if(!['devices246.js','practice243.css','pieces.js','learning244.css','learning244.js','study243.mjs','practice243.js','assets/chess.mjs'].includes(path))return route.abort();
    return route.fulfill({contentType:path.endsWith('css')?'text/css':'text/javascript',body:fs.readFileSync(path)});
   });
   page.setDefaultTimeout(6000);
   await page.goto('https://test.invalid/');
   const click=name=>page.getByRole('button',{name,exact:true}).click();
   const fit=async()=>assert(await page.locator('dialog').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
   await page.evaluate(()=>{
    const root=document.createElement('div');document.body.append(root);
    window.dispatchEvent(new CustomEvent('review245',{detail:{root,summary:'Engine review',side:'w',
     rows:[{fen:'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',played:'e2e4'}]}}));
   });
   await page.evaluate(()=>window.dispatchEvent(new CustomEvent('completed246',{detail:{side:'w',depth:12,rows:[{side:'w',loss:0,fen:'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',played:'e2e4'}]}})));
   await page.waitForFunction(()=>!Object.keys(localStorage).some(k=>k.includes(':out:')));
   assert(ops.includes('review'));
   await click('Save review to my records');await page.getByText('Review saved').waitFor();assert(ops.includes('review'));
   await click('Records');await click('Show moves');await page.getByText('1. e4 e5').waitFor();await fit();
   await click('Review game');
   const replay=await page.evaluate(()=>window.review250);
   assert.equal(replay.side,'w');assert.match(replay.pgn,/1\. e4 e5/);
   assert.equal(ops.filter(op=>op==='moves').length,1);
   await click('Records');
   await click('Weekly summary · Off');await page.getByText('Last 7 days').waitFor();await fit();
   await click('Review due · Take an undefended queen');await page.locator('[data-cell="d2"]').click();await page.locator('[data-cell="d5"]').click();
   await click('No black piece can recapture');await page.getByText('Lesson recorded.').waitFor();assert(ops.includes('attempt'));
   await click('Back to records');await click('Close');
   model.staff=true;await click('Open');await click('Files');
   for(const name of ['Lessons','Puzzles','Coach materials','Student uploads']){
     await click(name);await page.getByText('No files here yet.').waitFor();await fit();
   await page.locator('input[type=file]').setInputFiles({name:'game.pgn',mimeType:'text/plain',buffer:Buffer.from('1. e4 *')});
   await click('Upload');await page.getByText(/^Uploaded game-/).waitFor();await fit();
   assert.equal([...objects.values()][0],'1. e4 *');
   const download=page.waitForEvent('download');await click('Download');
   const saved=await download;
   assert.match(saved.suggestedFilename(),/^game-.*pgn$/);
   assert.equal(fs.readFileSync(await saved.path(),'utf8'),'1. e4 *');
   page.once('dialog',d=>d.accept());await click('Delete');await page.getByText(/^Deleted game-/).waitFor();
   assert.equal(objects.size,0);
   }
   model.staff=false;
   await click('Parent');await page.getByText('Learner').waitFor();
   assert.equal(await page.locator('select').count(),0);await fit();
   await click('Coach');await page.getByText('Coach dashboard').waitFor();await fit();
   await click('Assign lesson');await page.getByText('Edit assignment').waitFor();assert(ops.includes('assign'));
   await page.getByText('Edit assignment').click();await click('Save changes');
   await page.getByText('Assignment saved.').waitFor();assert(ops.includes('edit'));
   model.links=[{...model.links[1],owner:false,mine:true,adult:'Tutor'}];
   await click('Student');await click('Start lesson');await page.locator('[data-cell="d2"]').waitFor();await fit();
   await page.locator('[data-cell="d2"]').click();await page.locator('[data-cell="d5"]').click();
   await click('No black piece can recapture');await page.getByText('Lesson recorded.').waitFor();assert(ops.includes('solve'));
   await click('Back to assignments');await click('Close');
   assert.equal(await page.locator('dialog').count(),0);
   model.strong=false;model.links=[];
   await click('Open');await click('Parent');await click('Verify account');
   await page.getByLabel('Six-digit code').waitFor();await fit();
   assert.deepEqual(errors,[]);
   console.log('PASS family, coach and student dashboards',width);
  }finally{await page.close()}
 }
};
