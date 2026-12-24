// Run the existing isolated player and teaching fixtures on the unchanged release.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {chromium}=require('playwright');
process.env.LAYOUT201='1';
const width=Number(process.env.WIDTH), mobile=width<800, height=mobile?844:900,scene=process.env.SCENE;
const opts={viewport:{width,height},hasTouch:mobile,serviceWorkers:'block',reducedMotion:'reduce',colorScheme:'light'};
const origin='https://academy.test',records=[],failed=[],pictures=new Map();
const dataFile=p=>fs.readFileSync(p,'utf8');
const list=[...new Set([...dataFile('member220.html').matchAll(/data-page="([^"]+)"/g)].map(m=>m[1]).concat(['rush','retryGames','explorer','vision','variants','career','course','catalog','catalogtrain','book','road','second97']))];
const files=require('node:child_process').execFileSync('git',['ls-files','-z','*index.html'],{encoding:'utf8'}).split('\0').filter(s=>s.endsWith('/index.html')&&s!=='beta/index.html'&&s!=='puzzle/index.html');
fs.mkdirSync('gallery',{recursive:true});
async function attempt(key,cb){
 try{await cb()}catch(err){console.log('MISSED',key,err.message.slice(0,350));failed.push(key)}
}
function before(text,term){if(!text.includes(term))throw new Error(term);return text.split(term)[0]}
function save(buffer){
 const hash=crypto.createHash('sha256').update(buffer).digest('hex');
 if(!pictures.has(hash)){pictures.set(hash,buffer);fs.writeFileSync('gallery/'+hash+'.jpg',buffer)}
 return hash;
}
async function shoot(p,id,mode='screen',state='in'){
 if(mode==='screen')await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
 await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
 await p.waitForTimeout(230);
 const info=await p.evaluate(()=>({alerts:(document.body.innerText.match(/[^\n]{0,20}(?:retrying|unavailable|cannot read|couldn't reach|something went wrong|not found|network error|loading…|could not load)[^\n]{0,38}/gi)||[]).slice(0,4),title:document.title,heading:document.querySelector('h1')?.innerText||'',h:document.documentElement.scrollHeight,x:document.documentElement.scrollWidth-innerWidth,scroll:scrollY,dialogs:[...document.querySelectorAll('dialog[open]')].map(d=>d.id),broken:[...document.images].filter(i=>i.complete&&!i.naturalWidth&&i.getClientRects().length).length}));
 const q={type:'jpeg',quality:88,animations:'disabled',timeout:12000};
 const view=save(await p.screenshot(q));
 let full=view;
 if(mode==='screen'&&info.h>height+36&&info.h<27000&&!info.dialogs.length&&scene!=='night'){
   full=save(await p.screenshot({...q,fullPage:true,quality:85}));
 }
 const row={id,state,width,height,scene,...info,view,full};
 records.push(row);console.log('SCREEN',id,state,info.h,info.x,info.broken,info.heading.slice(0,60).replace(/\n/g,' '));
}
const visit=async(p,route,selector)=>{
 await p.goto(origin+route,{waitUntil:'load',timeout:16000});
 if(selector)await p.locator(selector).first().waitFor({timeout:7500});
};
const go=async(p,id)=>{await p.evaluate(id=>window.page(id),id);await p.locator('main > section#'+id).waitFor();};
async function members(p,w,fit,errors,role){
 p.setDefaultTimeout(4500);
 await p.evaluate(mode=>{document.body.dataset.ui=mode;localStorage.setItem('gm-ui-mode',mode)},scene==='night'?'dark':'light');

 if(scene==='extra'){
   await p.route('**/rest/v1/rpc/academy_challenge*',r=>r.fulfill({headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'},json:{id:'rook1',fen:'4r1k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1',rating:800,difficulty:790,ticket:'first',seq:0,path:[],ordinal:1,done:false,attempts:0,streak:0,solved:0}}));
   for(const mode of ['light','dark']){
    await p.evaluate(mode=>{document.body.dataset.ui=mode;localStorage.setItem('gm-ui-mode',mode)},mode);
    await attempt('creator-'+mode,async()=>{await go(p,'creator');await p.getByText('Free lessons',{exact:true}).first().waitFor();await shoot(p,'creator-'+mode)});
    await attempt('support-'+mode,async()=>{await go(p,'support');await p.locator('#feedbackForm').waitFor();await shoot(p,'support-'+mode)});
   }
   const fresh=async()=>{await visit(p,'/?go=study','#hub140');await go(p,'home')};
   await p.evaluate(()=>localStorage.setItem('gm-ui-mode','light'));
   for(const [id,selector] of [['titles','#ways115 [data-open115=rewards]'],['invite','#ways115 [data-open115=referrals]'],['socials','#openSocials138'],['weekly','#weeklyShortcut265']]){
    await attempt(id,async()=>{
      await fresh();await p.locator(selector).click();
      await p.locator(id==='weekly'?'#weeklyFive265 details[open]':'dialog[open]').first().waitFor();
      await p.waitForTimeout(450);await shoot(p,id,'panel');
    })
   }
   await attempt('admin-inbox',async()=>{
    await fresh();role(true);await go(p,'account');await p.locator('#adminPanel > summary').click();
    await p.locator('#inboxTab116').click();await p.locator('#inboxTab116[aria-selected=true]').waitFor();
    await p.locator('#adminPanel').evaluate(el=>{el.scrollIntoView({block:'start',behavior:'instant'});window.scrollBy({top:-78,behavior:'instant'})});
    await shoot(p,'admin-inbox','panel');
   });
   await attempt('puzzle',async()=>{
     await visit(p,'/puzzle/','body.puzzle201');await p.locator('#board [data-square]').first().waitFor();await shoot(p,'/puzzle/');
   });
   await p.evaluate(()=>{window.name='guest201';sessionStorage.clear();localStorage.clear()});
   const reset=async()=>visit(p,'/','#gm-board [data-square]');
   await attempt('guestplay',async()=>{
     await reset();await p.locator('#casual227').click();await p.locator('#practice227 select[aria-label=Opponent]').waitFor();
     await shoot(p,'guestPlay','panel','out')
   });
   await attempt('mate',async()=>{
     await reset();await p.locator('#tryMate').click();await p.locator('#mateDemo[open]').waitFor();
     await shoot(p,'guestMate','panel','out');await p.locator('#mateDemo [data-appearance233]').click();
     await p.locator('#appearance233[open]').waitFor();await shoot(p,'guestStudio','panel','out')
   });
   await attempt('recovery',async()=>{
     await reset();await p.locator('#login86').evaluate(el=>el.click());await p.locator('#access90[open] #emailAccess109 summary').click();
     await p.locator('#emailAccess109[open]').waitFor();await shoot(p,'recovery','panel','out')
   });
   await attempt('article menu',async()=>{
     await visit(p,'/study-room/','header .brand');await p.locator(mobile?'header .mobileMenu summary':'header .more summary').click();await shoot(p,'readMenu','panel','out');
   });
   await attempt('blog',async()=>{
     await visit(p,'/blog/','button[data-filter]');
     for(const btn of await p.locator('button[data-filter]').all()){
       await btn.click();
       await p.locator('button[data-filter="0"]').evaluate(el=>{el.scrollIntoView({block:'start',behavior:'instant'});scrollBy({top:-110,behavior:'instant'})});
       await shoot(p,'blog-'+await btn.getAttribute('data-filter'),'panel','out');
     }
   });
   return;
 }

 if(['member','night'].includes(scene)){
  for(const id of list)await attempt(id,async()=>{
   await go(p,id);
   if(id==='home')await p.waitForTimeout(550);
   await shoot(p,id);
  });
  return;
 }
 if(scene==='guest'||scene==='articles'){
  const use=files.filter(file=>/^lessons\/|^study-room\//.test(file)===(scene==='articles'));
  const common=async state=>{
   for(const file of use)await attempt(state+' '+file,async()=>{
    const route='/'+file.replace('index.html','');
    await visit(p,route,'body.gm-public');
    await shoot(p,route,'screen',state);
   });
  };
  if(scene==='guest')await attempt('member daily',async()=>{
    await visit(p,'/puzzle/','#board [data-square]');await shoot(p,'/puzzle/','screen','in');
  });
  await common('in');
  await p.evaluate(()=>{window.name='guest201';sessionStorage.clear();localStorage.clear()});
  await common('out');
  if(scene==='guest'){
    await attempt('guest daily',async()=>{await visit(p,'/puzzle/','#board [data-square]');await shoot(p,'/puzzle/','screen','out')});
    await attempt('guest home',async()=>{
      await visit(p,'/','#gm-board [data-square]');await p.waitForTimeout(360);await shoot(p,'/','screen','out');
    });
    await attempt('guest menu',async()=>{
      const menu=p.locator(mobile?'#gm-menu':'#gm-navigation .more summary');
      await menu.click();await shoot(p,'siteMenu','panel','out');await menu.click()
    });
    await attempt('guest paths',async()=>{
      await visit(p,'/','#gm-board [data-square]');
      await p.locator('#academy268 button[data-start]').filter({hasText:/Start Your Journey/i}).first().click();
      await p.locator('#gm-paths[open]').waitFor();await shoot(p,'paths','panel','out');
      await p.locator('#gm-paths [data-lesson="0"]').click();await p.locator('#gm-board').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));await p.waitForTimeout(650);await shoot(p,'introBoard','panel','out')
    });
    await attempt('login',async()=>{
      await visit(p,'/','#gm-board [data-square]');await p.locator('#login86').evaluate(el=>el.click());await p.locator('#access90[open] #email').waitFor();
      await shoot(p,'login','panel','out')
    });
    await attempt('register',async()=>{
      await visit(p,'/','#gm-board [data-square]');await p.locator('#academy268 button[data-start]').filter({hasText:/Start Your Journey/i}).first().click();await p.locator('#gm-paths[open] #join240').click();await p.locator('#access90[open] #years131').waitFor();
      await shoot(p,'/beta/','panel','out')
    });
  }
  return;
 }
 const open=async id=>{
   await p.locator((mobile?'.royal-bottom':'.rail77')+' [data-destination="'+id+'"]').click();
   const group=p.locator('#tools62[open] #nav [data-group][open]');await group.waitFor();return group;
 };
 const close=async()=>p.locator('#tools62 [aria-label="Close menu"]').click();
 const contents=new Map();
 await go(p,'home');
 for(const key of ['online','study','lab','analysisBoard'])await attempt('menu '+key,async()=>{
  const group=await open(key);
  for(const id of await group.locator('[data-page]').evaluateAll(nodes=>nodes.map(n=>n.dataset.page)))contents.set(id,key);
  await shoot(p,'menu-'+key,'panel');await close();
 });
 await attempt('alerts',async()=>{
   await p.locator('#activityBell').click();await p.locator('#activityPanel[open]').waitFor();await shoot(p,'alerts','panel');await p.locator('#closeActivity').click()
 });
 for(const [id,s] of [['friend','#alternatives214[open]'],['leaders221','#results214[open]'],['custom','#custom119[open]'],['guided','#arena'],['stockfish','#arena']])await attempt(id,async()=>{
   await go(p,'home');await open(contents.get(id));await p.locator('#tools62 [data-group][open] [data-page="'+id+'"]').click();await p.locator(s).waitFor();
   await shoot(p,id,['guided','stockfish'].includes(id)?'screen':'panel');if(id==='custom')await p.locator('#closeCustom119').click()
 });
 const fresh=async()=>{await visit(p,'/?go=study','#hub140');await go(p,'home')};
 await attempt('thread',async()=>{
   await fresh();
   await p.route('**/rest/v1/rpc/academy_friends266*',r=>{
    const req=r.request(),headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'*'};
    if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
    const op=req.postDataJSON().op;
    return r.fulfill({headers,json:op==='read'?{items:[{handle:'TestFriend',muted:false,unread:1}],unread:1}:{handle:'TestFriend',muted:false,items:[{id:crypto.randomUUID(),mine:false,body:'Good game!',sent:new Date().toISOString()}]}})
   });
   await p.locator('#friendsTab266').click();await p.locator('[data-dm266="TestFriend"]').waitFor();await shoot(p,'friendList');
   await p.locator('[data-dm266="TestFriend"]').click();await p.locator('#thread266[open]').waitFor();await shoot(p,'conversation','panel')
 });
 await attempt('studio',async()=>{await fresh();await go(p,'settings');await p.locator('#settings [data-appearance233]').click();await p.locator('#appearance233[open]').waitFor();await shoot(p,'studio','panel')});
 if(!mobile)await attempt('search',async()=>{await fresh();await p.getByRole('button',{name:'Search',exact:true}).click();await p.locator('#tools62[open]').waitFor();await shoot(p,'search','panel')});
 const jump=async id=>p.locator('[data-jump202="'+id+'"]:visible').first().click();
 for(const [id,sel] of [['audio196','#audio196[open]'],['keyboard202','#keyboard202[open]'],['alerts','#activityPrefs[open]'],['push','#push118[open]'],['privacy202','#privacy202[open]']])await attempt('settings '+id,async()=>{
   await fresh();await go(p,'settings');await jump(id);await p.locator(sel).waitFor();await p.waitForTimeout(480);await shoot(p,'settings-'+id,'panel')
 });
 await attempt('admin',async()=>{
  await fresh();role(true);await go(p,'account');await jump('adminPanel');await p.locator('#adminPanel[open] #adminStats').getByText('13',{exact:true}).waitFor();
  for(const tab of ['overview','inbox','tools']){
    await p.locator('#'+tab+'Tab116').click();await p.locator('#'+tab+'Tab116[aria-selected=true]').waitFor();
    await p.locator('#adminPanel').evaluate(el=>{el.scrollIntoView({block:'start',behavior:'instant'});window.scrollBy({top:-78,behavior:'instant'})});
    await shoot(p,'admin-'+tab,'panel')
  }
  await p.locator('#overviewTab116').click();await p.locator('[data-open115=analytics]').click();
  await p.locator('#admin115[open] .usageResults115 .metric115').first().waitFor();await shoot(p,'admin-analytics','panel');
 });
}
async function dashboards(browser){
 const source=dataFile('tests/learning244.cjs');
 const start=source.slice(source.indexOf('const errors='),source.indexOf('await page.goto(')).replace("if(!['academy269.css'","if(path.startsWith('assets/')&&fs.existsSync(path))return route.fulfill({path});if(!['academy269.css'");
 const page=await browser.newPage(opts);
 await page.route('**/*',r=>r.abort());
 try{
  const AsyncFunction=Object.getPrototypeOf(async()=>{}).constructor;
  await new AsyncFunction('page','width','fs',start)(page,360,fs);
  await page.goto('https://test.invalid/');
  const click=async name=>page.getByRole('button',{name,exact:true}).click();
  await click('Records');await page.locator('dialog[open]').waitFor();await shoot(page,'records','panel');await click('Close');
  await click('Open');await page.locator('dialog[open]').waitFor();
  for(const name of ['Student','Coach','Parent','Files'])await attempt('desk '+name,async()=>{
    await click(name);await page.waitForTimeout(350);await shoot(page,'desk-'+name,'panel');
    if(name==='Files')for(const pick of ['Lessons','Puzzles','Coach materials','Student uploads']){
      await click(pick);await page.getByText('No files here yet.').waitFor();await shoot(page,'files-'+pick,'panel')
    }
  });
 }finally{await page.close()}
}
async function run(){
 const code=dataFile('tests/workspace140.cjs').replaceAll("if(homeOnly && p.endsWith","if(p.endsWith").replaceAll("if(homeOnly&&fixtureAdmin","if(fixtureAdmin").replace("if(homeOnly&&p.endsWith('/academy_chat113')","if(p.endsWith('/academy_chat113')").replace("let json=[];","let json=[];"+"\n if(p.endsWith('/academy_rewards115'))json={handle:'Tester',day:'2026-12-24',days:1,streak:1,best:1,title:'',frame:'',items:[{id:'arrival',kind:'title',group:'login',name:'First Light',label:'Days signed in',value:1,goal:1,unlocked:true},{id:'steadfast',kind:'title',group:'login',name:'Steadfast',label:'Consecutive days',value:1,goal:7,unlocked:false},{id:'dusk',kind:'frame',group:'play',name:'Dusk',label:'Games played',value:2,goal:1,unlocked:true}]};\n if(p.endsWith('/academy_referral115'))json={code:'AABBCCDDEEFF',pending:2,qualified:1,claimed:false,canClaim:true};\n if(p.endsWith('/academy-public')&&req.method()==='POST'){\n   const {op,task}=req.postDataJSON();\n   if(op==='contact')json={items:task==='inbox'?[{id:'deffe7ad-ebe1-462a-a3c4-e4363d286162',topic:'suggestion',body:'More rook endings, please.',created:'2026-12-21T14:00:00Z'}]:[],more:false};\n   if(op==='events')json={named:true,items:[{handle:'QuietKnight',title:'Control the open file',status:'Published',prompt:'Where would you put your rook?'}]};\n }\n"+"\n if(p.endsWith('/academy_guess_elo'))json={day:'2026-12-24',kind:'Blitz',clock:'180+0',result:'1-0',line:'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Nc3 Nxe4 O-O Bxc3 d5',stats:{played:0,best:null,streak:0},secondsLeft:12860,answer:null};\n if(p.endsWith('/academy_watch'))json={count:2,games:[{key:'a03173ab-72f0-4b40-992a-000000000001',white:'QueenLake',black:'QuietKnight',whiteRegion:'US',blackRegion:'CA',seconds:300,inc:3,rated:true,ply:3},{key:'a03173ab-72f0-4b40-992a-000000000002',white:'FastFile',black:'BlueBishop',whiteRegion:'GB',blackRegion:'FR',seconds:600,inc:0,rated:false,ply:2}]};\n if(p.endsWith('/academy_players'))json={players:[{handle:'QueenLake',rating:1470,code:'US'},{handle:'QuietKnight',rating:1390,code:'CA'},{handle:'FastFile',rating:1290,code:'GB'},{handle:'BlueBishop',rating:1222,code:'FR'}]};\n if(p.endsWith('/academy_custom_read119'))json={friends:['TestFriend'],games:[]};\n if(p.endsWith('/academy_friends266'))json={items:[{handle:'TestFriend',muted:false,unread:1}],unread:1};\n").replace("if(body.op==='lobby')","if(body.op==='lobby')").replace("history:[],leaders:[]","history:[],leaders:[{name:'QueenLake',rating:1470},{name:'QuietKnight',rating:1390}]");
 const prefix=before(code,'    if(process.env.LAYOUT201){\n      await require(\'./layout201.cjs\')').replace('viewport:{width:w,height:875}',"viewport:{width:w,height:"+height+"},reducedMotion:'reduce',colorScheme:'light'");
 const fixture=new Function('require','members',prefix+'    await members(page,w,fit,errors,value=>{fixtureAdmin=value});\n  }finally{await context.close()}\n}\nreturn check')(require,members);
 const browser=await chromium.launch({headless:true});
 try{
  await attempt('pages',()=>fixture(browser,width));
  if(scene==='tools')await attempt('learning',()=>dashboards(browser));
 }finally{await browser.close()}
}
run().catch(e=>{failed.push('run');console.log('EXCEPTION',e.stack)}).finally(()=>{
 const meta=JSON.stringify({width,scene,records,failed});
 fs.writeFileSync('gallery/index.json',meta);
 console.log('INVENTORY274 '+JSON.stringify([scene,width,records.length,failed,pictures.size,[...pictures.values()].reduce((a,b)=>a+b.length,0)]));
 for(const r of records)if(r.alerts?.length)console.log("CAPTURE-NOTE",r.id,r.alerts.join(' / '));
 console.log("END274");
});