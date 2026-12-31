// Browser regression suite. Synthetic membership and cloud only; never contact production.
const { chromium,webkit }=require('playwright'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.wasm':'application/wasm','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.json':'application/json'};
async function check(browser,w,homeOnly=false,handoff=null){
  const context=await browser.newContext({viewport:{width:w,height:875},hasTouch:w<800,serviceWorkers:'block'});
  let keepOpen=false;
  const page=await context.newPage(), errors=[];
  page.setDefaultTimeout(handoff?.timeout || 10000);
  page.on('pageerror',e=>{console.log('page error',e.stack);errors.push(e.message)});
  const user={id:'00000000-0000-4100-8100-000000000140',email:'player@example.invalid',email_confirmed_at:new Date().toISOString()};
  await page.addInitScript(user=>{
    if(window.name==='guest201')return;
    sessionStorage.setItem('gm-auth-tab-v1',JSON.stringify({access_token:'fixture',refresh_token:'fixture',expires_at:Date.now()/1000+3600,user}));
    localStorage.setItem('gm84:'+user.id+':intro','false');
  },user);
  let active=false,fixtureAdmin=false;const db=new Map();
  let delayed264=null;
  const requests264=[];
  let topics265=[],league265=false,study265='active';
  // A remembered v233 sound setting used to fail backup validation before
  // the dashboard could open. Simulate a temporary outage on the first load.
  const oldAudio={pack:'Studio Crisp',fast:'Blitz',muted:true,volume:.32};
  let offline=homeOnly, gameInvites=0, dailyTurns=0, queuedClock=null;
  let direct=false,joined=false,joinCount=0;
  const friendId='00000000-0000-4000-8000-000000000298';
  const dailyIds=[1,2,3].map(n=>'00000000-0000-4000-8000-00000000023'+n);
  const moves237=[],writes237=[];
  if(homeOnly)await page.addInitScript(({id,audio})=>{
    localStorage.setItem('gm-profile-v81:'+id+':gm-appearance',JSON.stringify({theme:'green',piece:'wood',audio}));
  },{id:user.id,audio:oldAudio});
  const moduleLoads170=[];
  page.on('request',req=>{const u=new URL(req.url());if(u.host==='academy.test'&&req.resourceType()==='script')moduleLoads170.push(u)});
  const account289=handoff||{};
  account289.weeks??=new Map();account289.links??=new Set();
  await page.routeWebSocket(/.*/, ws=>{
    if(!handoff?.live||!ws.url().includes('/realtime/v1/websocket'))return ws.close();
    ws.onClose(()=>{
      account289.links.delete(ws);
      if(handoff.practice?.get(page)===ws)handoff.practice.delete(page);
    });
    ws.onMessage(raw=>{
      const msg=JSON.parse(raw);
      if(handoff.practice && msg.topic.startsWith('realtime:practice282-') && msg.event==='phx_join'){
        assert.equal(msg.topic,'realtime:practice282-'+handoff.row.id);
        handoff.practice.set(page,ws);
        ws.send(JSON.stringify({topic:msg.topic,event:'phx_reply',ref:msg.ref,payload:{status:'ok',response:{}}}));
        return;
      }
      if(handoff.practice && msg.event==='heartbeat'){
        ws.send(JSON.stringify({topic:msg.topic,event:'phx_reply',ref:msg.ref,payload:{status:'ok',response:{}}}));
        return;
      }
      if(msg.topic!=='realtime:review-plans289')return ws.close();
      if(msg.event==='phx_join'){
        const filters=msg.payload.config.postgres_changes;
        assert.ok(filters.length===2&&filters.every(x=>x.table==='review_plans289'&&x.filter==='owner=eq.'+user.id));
        account289.links.add(ws);
        ws.send(JSON.stringify({event:'system',payload:{extension:'postgres_changes',status:'ok'}}));
      }
    });
  });
  await page.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname;
    if(url.host==='academy.test'){
      const file=path.resolve('.'+(p.endsWith('/')?p+'index.html':p));
      if(file.startsWith(process.cwd()+'/')&&fs.existsSync(file)&&fs.statSync(file).isFile())
        return route.fulfill({path:file,contentType:types[path.extname(file)]||'text/plain'});
      return route.fulfill({status:404});
    }
    let json=[];
    if(p.endsWith('/review_plans289')&&req.method()==='GET'){
      assert.equal(url.searchParams.get('owner'),'eq.'+user.id);
      const key=url.searchParams.get('plan_id');
      json=[...account289.weeks.values()].filter(r=>!key||key==='eq.'+r.plan_id);
    }
    if(p.endsWith('/academy_plan289')&&req.method()==='POST'){
      const {player,key289,lessons,caption,day_no,checked,expected}=req.postDataJSON();
      assert.equal(user.id,player);assert.equal(lessons.length,7);
      const row=account289.weeks.get(key289)||{owner:player,plan_id:key289,title:caption,tasks:lessons,
        done:Array(7).fill(false),versions:Array(7).fill(0),revision:1,started_at:new Date(Date.now()-2.5*86400000).toISOString(),finished:Array(7).fill(null),modified:new Date().toISOString()};
      if(day_no&&row.versions[day_no-1]===expected){
        row.finished[day_no-1]=checked?lessons[day_no-1]:null;
        row.done[day_no-1]=checked;row.versions[day_no-1]++;row.revision++;
      }
      account289.weeks.set(key289,row);json=row;
      for(const link of account289.links)link.send(JSON.stringify({event:'postgres_changes',payload:{data:{record:row}}}));
    }
    if(handoff&&p.endsWith('/academy_board280')&&req.method()==='POST'){
      const {player,game_id,previous,ticket,position_data}=req.postDataJSON();
      assert.equal(player,user.id);
      if(!ticket){
        json=handoff.row?[previous===handoff.row.rev?{id:game_id,rev:previous}:handoff.row]:[];
        if(handoff.stall===page&&previous){
          handoff.stall=null;
          await new Promise(resolve=>setTimeout(resolve,5500));
        }
      }
      else if(previous!==(handoff.row?.rev||null))json={conflict:true};
      else{
        handoff.row={id:game_id,rev:ticket,board:position_data,at:new Date().toISOString()};
        json={ack:ticket};
      }
    }
    if(p.endsWith('/academy-recall')&&req.method()==='POST'){
      const d=req.postDataJSON();
      assert(!('pupil' in d));
      json=d.choice?{correct:d.choice===1,answer:'Capture',why:'Check the defender.',hits:1,tries:1,days:2}:
        {id:2,theme:'Prevent checkmate',tier:1,prompt:'A knight checks. What can save the king?',options:['Capture','Block'],retained:0};
    }
    if(p.endsWith('/academy_save246')&&req.method()==='POST')json=req.postDataJSON().expected+1;
    if(handoff?.live&&p.endsWith('/academy_progress')&&req.method()==='GET'){
      assert.equal(url.searchParams.get('owner'),'eq.'+user.id);
      const row=handoff.profile;
      json=!row?[]:url.searchParams.get('select').includes('payload')?[row]:[{revision:row.revision,owner:row.owner,modified:row.modified}];
    }
    if(handoff?.live&&p.endsWith('/academy_save246')&&req.method()==='POST'){
      const {expected,snapshot,player,ticket_id}=req.postDataJSON();
      assert.equal(player,user.id);
      handoff.tickets??=new Map();
      if(!snapshot)json=handoff.tickets.get(ticket_id)??null;
      else if(expected!==(handoff.profile?.revision||0))return route.fulfill({status:409,json:{message:'Revision conflict'}});
      else{
        handoff.profile={revision:expected+1,owner:player,modified:new Date().toISOString(),payload:snapshot};
        handoff.tickets.set(ticket_id,expected+1);json=expected+1;
      }
    }
    if(homeOnly&&p.endsWith('/academy_chat113')&&req.method()==='POST'){
      const {op}=req.postDataJSON();
      assert.ok(['duels','mute','muted','person','game','games','challenge'].includes(op),'unexpected chat operation '+op);
      if(op==='person')json={handle:'TestFriend',status:'playing',game:'00000000-0000-4000-8000-000000000001'};
      if(op==='duels')json={items:[{id:dailyIds[0],handle:'TestFriend',mine:false,body:'DO_NOT_RENDER'}]};
    }
    if(homeOnly&&p.endsWith('/academy_duel113')&&req.method()==='POST'){
      assert.equal(req.postDataJSON().op,'open');
      assert.equal(req.postDataJSON().payload.id,dailyIds[0]);
      json={error:'unavailable'};
    }
    if(p.endsWith('/academy_campaigns265')&&req.method()==='POST'){
      const {op,args}=req.postDataJSON();assert.equal(args.owner,user.id);
      if(op==='save')topics265=args.topics;
      if(op==='off')topics265=[];
      json={eligible:true,parent:true,topics:topics265,zone:'UTC',blocked:false,delivery:false};
    }
    if(p.endsWith('/academy_retention265')&&req.method()==='POST'){
      const {op,args}=req.postDataJSON();assert.equal(args.owner,user.id);
      if(op==='leave')study265='off';
      json=op==='stats'?{runs:[],day:'2026-12-24'}:{state:study265,test:'practice',show:false};
    }
    if(p.endsWith('/academy_eligibility265')&&req.method()==='POST')json={rows:[],delivery:false};
    if(p.endsWith('/academy_league265')&&req.method()==='POST'){
      const {op,args}=req.postDataJSON();assert.equal(args.owner,user.id);
      if(op==='join')league265=args.share;
      if(op==='withdraw')league265=false;
      if(op==='play'){assert.equal(args.step,1);assert.equal(args.move,'d1d8')}
      json={week:'2026-12-21',eligible:true,joined:op!=='read',live:false,
        attempts:op==='play'?1:0,score:op==='play'?1:0,correct:op==='play'?true:undefined,
        sharing:league265,alias:'Knight Example',prompt:'Find mate in one.',fen:'6k1/5ppp/8/8/8/8/2K5/3R4 w - - 0 1'};
    }
    if(p.endsWith('/academy_progress263')&&req.method()==='POST'){
      const {op,args}=req.postDataJSON();assert.equal(args.owner,user.id);
      requests264.push({op,args});
      if(delayed264&&op==='start')delayed264.started=new Date().toISOString();
      if(delayed264&&op==='result'){
        assert.equal(args.move,'d1d8');
        delayed264.outcome='clean';delayed264.resolved=new Date().toISOString();
      }
      json={checks:delayed264?[delayed264]:[],enabled:false,today:0,xp:0};
    }
    if(p.endsWith('/academy_sync246')&&req.method()==='POST')json={rows:[],ack:req.postDataJSON().args.key};
    if(url.host==='tablebase.lichess.ovh'){
      const {Chess}=await import('../assets/chess.mjs');
      assert.equal(p,'/standard');assert.deepEqual([...url.searchParams.keys()],['fen']);
      const game=new Chess(url.searchParams.get('fen'));
      const drill=game.fen()==='7k/8/5KQ1/8/8/8/8/8 w - - 0 1';
      json={category:'win',moves:game.moves({verbose:true}).map(m=>({uci:m.lan,category:!drill||m.san.endsWith('#')?'loss':'draw',dtz:-2}))};
    }
    if(p==='/auth/v1/user' && offline && req.method()==='GET')
      return route.fulfill({status:503,json:{},headers:{'Access-Control-Allow-Origin':'*'}});
    if(p==='/auth/v1/user')json=user;
    if(p.endsWith('academy_peers142'))json={clocks:[{pool:'Rapid',rating:900,low:800,high:1199,me:{games:10,score:65,draws:10,mated:20,turns:34},peers:{players:6,score:51,draws:12,mated:34,turns:39}}]};
    if(p.endsWith('academy_game_log'))json={games:[{id:'fixture-personal-1',stamp:new Date().toISOString(),side:'w',rated:true,moves:['e2e4','d7d5','e4d5'],result:'1-0',opponent:'Archive test',pool:'Rapid',change:12}],more:false};
    if(p.endsWith('academy_membership'))json={verified:true,handle:'Tester'};
    if(homeOnly && p.endsWith('/academy-kingdom') && req.method()==='POST'){
      const body=req.postDataJSON();
      if(body.op==='kingdom'&&['pulse','away'].includes(body.period))json={online:7,completed:4,active:1};
    }
    if(homeOnly && p.endsWith('/academy-public') && req.method()==='POST'){
      const body=req.postDataJSON();
      if(body.task==='friends')json={items:[{handle:'TestFriend',friend:true,following:true,online:true}],visible:true};
      if(body.task==='activity')json={named:true,people:[],queues:[],turns:dailyTurns,invites:gameInvites};
      if(body.op==='lobby')json={active:direct?friendId:null,name:'Tester',rating:1250,stats:{wins:0,games:0,draws:0},history:[],leaders:[],
        daily:dailyTurns?[
          {id:dailyIds[2],opponent:'Invitation',invited:true,waiting:true,mine:false,seconds:86400,due:Date.now()+1000},
          {id:dailyIds[0],opponent:'First',mine:true,seconds:86400,due:Date.now()+3600000},
          {id:dailyIds[1],opponent:'Second',mine:dailyTurns===2,seconds:259200,due:Date.now()+86400000}
        ]:[]};
      if(direct && body.id===friendId && ['read','join'].includes(body.op)){
        if(body.op==='join'){joinCount++;joined=true;gameInvites=0}
        json={id:friendId,kind:'friend',rated:false,side:'b',seconds:600,inc:0,
          white_ms:600000,black_ms:600000,white:'TestFriend',black:joined?'Tester':null,
          pool:'Rapid',version:joined?2:1,moves:[],waiting:!joined,invited:!joined,result:null};
      }
      if(['read','move'].includes(body.op) && dailyIds.includes(body.id)){
        const moves=body.id===dailyIds[0]?moves237:'e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 f1e1 b7b5 a4b3 d7d6 c2c3 e8g8 h2h3 c6b8 d2d4 b8d7 b1d2 c8b7 b3c2 f8e8'.split(' ');
        if(body.op==='move'){writes237.push(body.move);moves.push(body.move);}
        json={id:body.id,kind:'queue',side:'w',seconds:body.id===dailyIds[0]?86400:259200,inc:0,
          white_ms:3600000,black_ms:3600000,white:'Tester',black:body.id===dailyIds[0]?'First':'Second',
          pool:'Daily',version:moves.length+1,moves,waiting:false,result:null};
      }
      if(body.op==='queue'){
        queuedClock=body;
        return route.fulfill({status:400,json:{error:'End of test search'},headers:{'Access-Control-Allow-Origin':'*'}});
      }
    }
    if((homeOnly||process.env.LAYOUT201)&&p.endsWith('academy_admin_summary'))json=fixtureAdmin?{role:"admin",
      online:13,members:11,playing:2,waiting:1,newAccounts:9,synced:8,accounts:180,profiles:176,saved:170,
      results:{today:5,total:522,rated:399,draws:17,mates:73,timeouts:21},regions:{US:11,FR:3}
    }:null;
    if(homeOnly&&fixtureAdmin&&p.endsWith('academy_vitals282'))json={asOf:'2026-12-24',days:28,rows:[
      {current_period:true,layout:'phone',metric:'lcp',samples:12,p75:2250},
      {current_period:false,layout:'phone',metric:'lcp',samples:10,p75:3200},
      {current_period:true,layout:'wide',metric:'cls',samples:3,p75:null}
    ]};
    if(homeOnly&&fixtureAdmin&&p.endsWith('academy_tests240'))json={tests:[{id:1,kind:'headline',a:1,b:2,started:'2026-12-23'}],rows:[
      {test:1,arm:0,device:'mobile',campaign:'none',source:'direct',visitors:10,mature:10,activated:2},
      {test:1,arm:0,device:'desktop',campaign:'none',source:'reddit',visitors:10,mature:10,activated:4}
    ]};
    if(homeOnly&&fixtureAdmin&&p.endsWith('academy_outcomes264'))json={suppressed:false,minimum:10,from:'2026-10-18',through:'2026-11-14',reviewers:120,covered:98,eligible:100,available:95,attempted:40,clean:24};
    if(homeOnly&&fixtureAdmin&&p.endsWith('academy_learning_stats')){
      const week={e:"2026-12-24",learners:8,returning_count:3,graded:6,solved:4,lessons:2,games:3,reviewed:1,eligible:0,followed:0};
      json={current:{weeks:[week,{...week,e:"2026-12-17",returning_count:1}],updated:"2026-12-24T00:07Z",activated:2,joins:3},
        history:[week],videos:[],brief:{ending:week.e,observation:"Small sample",experiment:"Verify coverage"}};
    }
    if(homeOnly&&fixtureAdmin&&p.endsWith('academy_retention125'))json={
      from:'2026-12-01',to:'2026-12-23',active:4,today:1,returning:2,features:[],returnFeatures:[],exits:[],
      session:{ongoing:0,home:0,browsed:2,started:1,completed:1}
    };
    if(process.env.LAYOUT201&&p.endsWith('academy_server130'))json={maxClients:100,clients:11,age:5,
      sample:new Date().toISOString(),lastScanTick:new Date().toISOString(),dbBytes:10485760,pending:0};
    if(p.endsWith('academy_study140')&&req.method()==='POST'){
      const {action,args}=req.postDataJSON();
      json={active,admin:false};
      if(action==='save'){
        const id=args.id||String(db.size+1);
        json={id,revision:args.revision+1,doc:args.doc,title:args.doc.title,folder:args.doc.folder,role:'owner',owner:'Tester',members:[],status:'private'};
        db.set(id,json);
      }
      if(action==='share'){
        const original=db.get(args.id);
        const members=args.role==='remove'?[]:[{name:args.name,role:args.role}];
        json={...original,revision:args.revision+1,members};
        db.set(args.id,json);
      }
      if(action==='list')json=[...db.values()];
      if(action==='get')json=db.get(args.id);
    }
    return route.fulfill({json,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'POST, GET, OPTIONS, PATCH'}});
  });
  const btn=(p,name)=>p.getByRole('button',{name,exact:true}).first();
  const click=(p,name)=>btn(p,name).click();
  const fit=async name=>{
    const r=await page.evaluate(()=>{
      const width=document.documentElement.scrollWidth;
      if (width<=innerWidth+2) return [width,innerWidth];
      const sources=Array.from(document.querySelectorAll('body *')).map(e=>{
        const box=e.getBoundingClientRect(),end=Math.round(box.right+scrollX);
        return [e.id||e.tagName+'.'+String(e.className).slice(0,42),end,e.clientWidth,e.scrollWidth];
      }).filter(([,end,w,sw])=>w>0 && (end>innerWidth+2||sw>w+2)).slice(0,32);
      return [width,innerWidth,scrollX,sources];
    });
    console.log(name,JSON.stringify(r));
    assert(r[0]<=r[1]+2,'Horizontal overflow: '+name);
  };
  try{
    console.log('Starting viewport',w);
    if(handoff){
      await page.goto('https://academy.test/');
      await page.locator('#start78').waitFor();
      await page.waitForFunction(()=>!!window.gameSaves280&&!!window.prepareArena280);
      if(handoff.row){
        await page.locator('#saved280').click();
        await page.locator('#boardList280 button.primary').click();
        await page.locator('#ahistory').waitFor();
        assert.equal(await page.locator('#amode').inputValue(),'free');
        assert.match(await page.locator('#ahistory').innerText(),handoff.row.board.moves.length===1?/e4/:/e4.*e5/);
      }else{
        await page.evaluate(()=>window.page('arena'));
        await page.locator('#amode').selectOption('free');
      }
      const n=handoff.row?.board.moves.length||0;
      await page.locator('#moveEntry167 summary').click();
      await page.locator('#entryField167').fill(['e4','e5','Nf3'][n]);
      await page.locator('#entrySubmit167').click();
      await page.waitForFunction(()=>document.getElementById('arenaSave280')?.textContent.startsWith('Saved ·'));
      assert.deepEqual(handoff.row.board.moves,['e2e4','e7e5','g1f3'].slice(0,n+1));
      await fit('Game handoff');assert.deepEqual(errors,[]);
      if(handoff.live){keepOpen=true;return {page,context,errors}}
      return;
    }
    await page.goto('https://academy.test/?go=study');
    if(homeOnly){
      const retry=page.locator('#startup234 #retryLogin81');
      await retry.waitFor({state:'visible'});
      assert.equal(await page.locator('#home,#account,#settings').count(),0);
      assert.ok(await page.locator('#startup234 #leave81').isVisible());
      offline=false;
      const [sync]=await Promise.all([
        page.waitForRequest(req=>req.method()==='POST' && req.url().endsWith('/academy_save246')),
        retry.click()
      ]);
      assert.equal(sync.postDataJSON().player,user.id);
      assert.match(sync.postDataJSON().ticket_id,/^[0-9a-f-]{36}$/);
      assert.equal(sync.postDataJSON().expected,0);
      assert.deepEqual(sync.postDataJSON().snapshot['gm-appearance'].audio,oldAudio);
    }
    const hub=page.locator('#hub140'),edit=page.locator('#edit140');
    await btn(hub,'+ New study').waitFor({state:'visible'});await fit('Study');
    assert.equal(await page.locator('main > section').count(),1);
    assert.equal(await page.locator('h1').count(),1);
    assert.equal(await page.locator('#nav,#account,#settings,#playerRegion,#adminPanel').count(),0);
    assert.equal(await page.evaluate(()=>academyViews.getElementById('playerRegion').options.length),1);
    // Keep orientation and breakpoint changes in a separate browser context.
    // The study/coach flow still runs at every original, fixed viewport.
    if(process.env.LAYOUT201){
      await require('./layout201.cjs')(page,w,fit,errors,value=>{fixtureAdmin=value});
      return;
    }
    if(homeOnly){
      assert.equal(await page.locator('#startup234').count(),0);
      assert.deepEqual(await page.evaluate(()=>academyBoardTheme.read().audio),oldAudio);
      assert.equal(await page.evaluate(()=>academySound.pack()),oldAudio.pack);
      console.log('PASS visible reconnect, saved v233 audio and signed-in sync');
      // Scan the complete CI checkout, including standalone pages and worker assets.
      require('node:child_process').execFileSync('python3',['tests/assets221.py'],{stdio:'inherit'});

      await page.evaluate(()=>page('home'));
      const shortcut265=page.locator('#ways115 #weeklyShortcut265');
      await shortcut265.waitFor();
      for(const [width,height] of [[320,620],[375,667],[390,844],[430,932],[768,875],[1024,768]]){
        await page.setViewportSize({width,height});
        await page.locator(width<=720?'.royal-bottom':'.rail77').waitFor();
        // Home measures the live navigation and board in a ResizeObserver and
        // the next frame. Check the resulting layout after rotating the device.
        await page.evaluate(async()=>{
          await document.fonts.ready;
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
        });
        await fit('Home '+width);
        assert.equal(await page.locator('.rail77,.royal-bottom').count(),1);
        const friendTab=page.locator('#friendsTab266');
        const friendsRect=await friendTab.boundingBox();
        assert.ok(friendsRect?.width>=44&&friendsRect.height>=44&&friendsRect.x>=0&&friendsRect.x+friendsRect.width<=width+1);
        assert.equal(await page.locator('.academy-install-bar #friendsTab266 + #activityBell').count(),1);
        assert.equal(await page.locator('.rail77 #friendsTab266,.royal-bottom #friendsTab266').count(),0);
        assert.ok(await friendTab.evaluate(el=>{
          const r=el.getBoundingClientRect(),bell=el.nextElementSibling.getBoundingClientRect();
          return el.querySelector('svg').getBoundingClientRect().width>=16 && !el.textContent.trim() &&
            bell.width>=44 && bell.height>=44 && bell.right<=innerWidth+1 &&
            Math.abs(r.top-bell.top)<=1 && bell.left>=r.right-1 && bell.left-r.right<=10;
        }),'Icon and bell should be visible in the same row at '+width);
        assert.equal(await page.locator('main > section').count(),1);
        assert.equal(await page.locator('h1').count(),1);
        const preview=page.locator('#homePreview184');
        await preview.waitFor({state:'visible'});
        assert.equal(await preview.locator('[data-square]').count(),64);
        assert.equal(await preview.locator('[data-rank]').count(),8);
        assert.equal(await preview.locator('[data-file]').count(),8);
        assert.equal(await page.locator('.previewRanks184 span').count(),8);
        assert.equal(await page.locator('.previewFiles184 span').count(),8);
        const box=await preview.boundingBox();
        assert.ok(box.width>220 && Math.abs(box.width-box.height)<2,'Home preview not square at '+width);
        if(width===320){
          await page.setViewportSize({width:320,height:568});
          await page.evaluate(async()=>{
            scrollTo({top:0,behavior:"instant"});
            await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
          });
          const clockLabel=await page.locator('#expand232').evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
          assert.ok(clockLabel>=12,"Short phone needs visible All times label");
          const grid=await preview.boundingBox(),dock=await page.locator('.royal-bottom').boundingBox();
          if(await page.locator('#dashboard62[data-first124="play"]').count() && !(await page.locator('#welcome84').isVisible())){
            assert.ok(grid.y+grid.height<=dock.y+1,"Short phone board clears navigation "+JSON.stringify({grid,dock}));
          }
          await page.setViewportSize({width,height});
        }
        if(width===390||width===1024){
          await require("./member269.cjs")(page,assert);
          await page.locator('#clubEntry346').click();
          const club=page.locator('#club346');
          await club.waitFor({state:"visible"});
          assert.equal(await club.locator('[data-fast] button').count(),3);
          assert.ok(await club.evaluate(d=>d.scrollWidth<=d.clientWidth+1 && d.getBoundingClientRect().right<=innerWidth+1));
          await club.locator('input').check();
          assert.match(await page.locator('#start78').innerText(),/One-tap on/);
          await club.locator('input').uncheck();
          await club.locator('[data-close]').click();
          assert.equal(queuedClock,null);
          await page.evaluate(()=>window.scrollTo(0,0));
        }
        if(width<=720){
          assert.deepEqual(await page.locator('.royal-bottom button').allTextContents(),['Play','Learn','Train','Compete & Analyze']);
          assert.ok(await page.locator('.royal-bottom [data-destination=study]').isVisible());
          const studyTap=await page.locator('.royal-bottom [data-destination=study]').boundingBox();
          assert.ok(studyTap.width>=44&&studyTap.height>=44);
        }
        if(width===390){
          fs.mkdirSync('test-artifacts',{recursive:true});
          await page.evaluate(()=>window.scrollTo(0,0));
          await page.screenshot({path:'test-artifacts/home-mobile-'+process.env.ENGINE+'.png',fullPage:true,animations:'disabled'});
        }
        assert.equal(await page.locator('#weeklyShortcut265').count(),1);
        assert.equal(await shortcut265.evaluate(el=>getComputedStyle(el).position),'static');
        assert.ok((await shortcut265.boundingBox()).height>=44);
        const controls=page.locator('.clocks78 button');
        const custom=page.locator('#customTime235');
        assert.ok(await custom.isVisible());
        if(width===320||width===1024){
          await custom.click();
          await page.locator('#minutes235').fill('17.5');
          await page.locator('#increment235').fill('61');
          await page.locator('#timeForm235 button').click();
          assert.ok(await page.locator('#timeForm235').isVisible());
          await page.locator('#increment235').fill('7');
          await fit('Custom clock '+width);
          await page.locator('#timeForm235 button').click();
          assert.deepEqual(await page.evaluate(()=>lobby85.selection()),{seconds:1050,inc:7});
          assert.match(await page.locator('#selection232').innerText(),/17\.5 min .*7 sec/);
          assert.equal(queuedClock,null);
        }
        const expand=page.locator('#expand232');
        const compact=await expand.isVisible();
        assert.equal(await controls.count(),25);
        if(compact){
          const expectedClocks = width >= 901
            ? ['1','1+1','2+1','3','3+2','5','10','10+5','15+10']
            : ['1','3','5','10'];
          assert.deepEqual(await page.locator('.clocks78 button:visible').allTextContents(),expectedClocks);
          await expand.click();
        }
        assert.equal(await page.locator('.clocks78 button:visible').count(),25);
        await fit('Clock grid '+width);
        for(const clock of await controls.all()){
          await clock.scrollIntoViewIfNeeded();
          await clock.click();
          assert.equal(await clock.getAttribute('aria-pressed'),'true');
        }
        assert.equal(await page.locator('.clocks78 button[aria-pressed=true]').count(),1);
        if(compact)await expand.click();
        const pass=await page.evaluate(()=>{
          const chat=document.querySelector('#weeklyShortcut265').getBoundingClientRect();
          const panel=document.querySelector('#gate124').getBoundingClientRect();
          return chat.left>=panel.left&&chat.right<=panel.right&&chat.bottom<=panel.bottom&&
            [...document.querySelectorAll('.clocks78 button,#start78,#live124,#ways115 button:not(#weeklyShortcut265)')].every(b=>{
              const r=b.getBoundingClientRect();
              return r.left>=chat.right||r.right<=chat.left||r.top>=chat.bottom||r.bottom<=chat.top;
            });
        });
        assert.ok(pass,'Weekly Five overlap at '+width);
        assert.ok(await page.locator('#ways115').evaluate(row=>{
          const bounds=row.parentElement.getBoundingClientRect();
          return [...row.querySelectorAll('button')].filter(e=>e.getClientRects().length).every(e=>{
            const box=e.getBoundingClientRect();
            return box.left>=bounds.left-1&&box.right<=bounds.right+1&&box.bottom<=bounds.bottom+1&&
              box.top>=bounds.top-1&&e.scrollWidth<=e.clientWidth+2;
          });
        }),'All community controls fit at '+width);
      }
      await page.setViewportSize({width:320,height:620});
      await shortcut265.click();
      await page.locator('#weeklyFive265 details[open] summary').waitFor();
      await fit('Weekly Five mobile shortcut');
      await page.evaluate(()=>page('circle'));
      await page.locator('#circle .invites265 summary').click();
      assert.equal(await page.locator('#circle').getByText('DO_NOT_RENDER').count(),0);
      assert.equal(await page.locator('#circle').getByRole('button',{name:/^Messages?$/}).count(),0);
      await fit('Private game invitations');
      await page.locator('#circle .invites265 button').click();
      await page.locator('#duel113[open]').getByRole('button',{name:'Back to Friends'}).click();
      await require('./friends266.cjs')(page,fit);
      await require('./community347.cjs')(page,fit);
      await require('./opening350.cjs')(page,fit);
      assert.equal(await page.locator('#lounge96,#sheet96,#chatActions112,#messages112').count(),0);
      await page.evaluate(()=>page('home'));
      await shortcut265.waitFor();
      assert.equal(await page.locator('#showLobby96,#lounge96,#sheet96,#write96,#messages112,#voice96,#adult131,#chatActions112').count(),0);
      await page.setViewportSize({width:1280,height:850});
      await shortcut265.waitFor();
      assert.equal((await shortcut265.textContent()).trim(),'Weekly Five');
      await shortcut265.click();
      await page.locator('#weeklyFive265 details[open] summary').waitFor();
      await page.evaluate(()=>page('home'));
      await shortcut265.waitFor();
      await page.setViewportSize({width:1440,height:900});
      await fit('Studio desktop home');
      await require('./footer270.cjs')(page,'Home 1440px');
      const masthead=page.locator('.academy-install-bar');
      assert.equal(await masthead.evaluate(e=>getComputedStyle(e).position),'sticky');
      const bounds=await masthead.boundingBox(),stage=await page.locator('.playStage184').boundingBox();
      assert.ok(bounds.width>=1400&&bounds.height<85&&stage.y>=bounds.y+bounds.height-2,'Desktop command bar overlaps content');
      assert.deepEqual(await page.locator('.rail77 button').allTextContents(),['Play','Learn','Train','Compete & Analyze']);
      assert.ok(await page.locator('.utilities78').getByRole('button',{name:'Friends',exact:true}).isVisible());
      assert.ok(await page.locator('#myAccount78').isVisible());
      assert.equal((await page.locator('.rail77 [data-route=lab]').innerText()).trim(),'Train');
      assert.equal(await page.locator('.rail77 [data-route=lab]').getAttribute('aria-label'),'Train');
      await page.locator('#myAccount78').click();
      await page.locator('#account #playerRegion option:nth-child(2)').waitFor({state:'attached'});
      assert.equal(await page.locator('#adminPanel').count(),0);
      await page.locator('#progress227').click();
      await page.locator('#progress').waitFor({state:'visible'});
      await page.locator('.homeLink77').click();
      await page.locator('.playStage184').waitFor({state:'visible'});
      assert.ok(await page.locator('.rail77 [data-route=analysisBoard]').isVisible());
      assert.equal(await page.locator('.homeLink77').getAttribute('aria-current'),'page');
      fs.mkdirSync('test-artifacts',{recursive:true});
      await page.evaluate(()=>window.scrollTo(0,0));
      await page.screenshot({path:'test-artifacts/home-desktop-'+process.env.ENGINE+'.png',fullPage:true,animations:'disabled'});
      await page.locator('.rail77 [data-route=study]').click();
      await page.locator('#tools62 [data-group=Learn][open] [data-page=study]').click();
      await btn(hub,'+ New study').waitFor({state:'visible'});
      await page.locator('.homeLink77').click();
      await page.setViewportSize({width:w,height:875});await shortcut265.waitFor();
      await page.locator('.royal-bottom [data-destination=study]').click();
      const recent349=page.locator('#tools62 [data-group=Learn][open] [data-page=study]');
      assert.equal(await recent349.getAttribute('data-hint349'),'Last visited');
      await fit('Learn menu with recent activity');
      await recent349.click();
      await btn(hub,'+ New study').waitFor({state:'visible'});
      await page.locator('.homeLink77').click();
      await shortcut265.waitFor();
      await page.locator('.clocks78 button[data-seconds="600"][data-inc="0"]').click();
      await page.evaluate(()=>page('study'));
      await btn(hub,'+ New study').waitFor({state:'visible'});
      fixtureAdmin=true;
      await page.evaluate(()=>page('account'));
      await page.locator('#adminPanel > summary').click();
      const ab=page.locator('#adminPanel .experiment240');
      await ab.getByText('30.0%',{exact:true}).waitFor();
      await ab.getByLabel('device').selectOption('mobile');
      await ab.getByText('20.0%',{exact:true}).waitFor();
      for(const size of [390,1280]){
        await page.setViewportSize({width:size,height:850});
        await page.locator('[data-open115=analytics]').click();
        await page.locator('#admin115[open] .usageResults115 .metric115').first().waitFor();
        await require('./theme271.cjs').inspect(page,'#admin115','#admin115');
        const metrics=page.locator('#admin115 details').filter({hasText:'Real-user performance'}).last();
        await metrics.locator('summary').first().click();
        await metrics.getByText('Within target',{exact:true}).waitFor();
        assert.match(await metrics.innerText(),/Previous 3.?200 ms/);
        assert.match(await metrics.innerText(),/Collecting/);
        await metrics.locator('summary').first().click();
        const learning=page.locator('#admin115[open] section.usageCard115').filter({hasText:'Weekly learning'});
        await learning.getByText('Returning learners',{exact:true}).waitFor();
        await learning.getByText('3 / 8',{exact:true}).waitFor();
        await learning.getByText('No tagged visits recorded in this period.').waitFor();
        await learning.getByText('Small sample',{exact:true}).waitFor();
        const score=page.locator('#admin115[open] .outcomes264');
        await score.getByText('24 / 100',{exact:true}).waitFor();
        await score.getByText('24 / 40',{exact:true}).waitFor();
        await page.locator('#admin115 .results265').getByText('Coaching studies',{exact:true}).waitFor();
        await page.locator('#admin115 .reviewAdults265 summary').click();
        await page.locator('#admin115 .reviewAdults265').getByText(/No pending requests/).waitFor();
        assert(await score.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
        assert(await learning.evaluate(el=>el.scrollWidth<=el.clientWidth+2));
        await page.keyboard.press('Escape');
        await page.locator('#admin115').waitFor({state:'detached'});
      }
      fixtureAdmin=false;
      await page.evaluate(()=>page('home'));
      await page.locator('#adminPanel').waitFor({state:'detached'});
      // Change sets with Home detached. Both layouts must repaint on return
      // without a page reload or a change of chess position.
      for(const [width,theme,piece,pack] of [[390,'sage','frost','Zen Focus'],[1280,'brass','artisan','FIDE Broadcast']]){
        await page.setViewportSize({width,height:850});
        const preview=page.locator('#homePreview184');
        const fen=await preview.getAttribute('data-fen');
        await page.locator('#myAccount78').click();
        await page.locator('#account [data-jump202="appearance231"]').click();
        await page.locator('#settings [data-appearance233]').click();
        const studio=page.locator('#appearance233');
        await studio.locator('[name=boardTheme]').selectOption(theme);
        await studio.locator('[name=pieceSet]').selectOption(piece);
        await studio.locator('[name=pack]').selectOption(pack);
        await require('./theme271.cjs').inspect(page,'#appearance233','#appearance233');
        await studio.locator('.done233').click();
        await page.locator('.homeLink77').click();
        await preview.waitFor({state:'visible'});
        assert.equal(await preview.getAttribute('data-fen'),fen);
        assert.equal(await preview.locator('svg[data-family='+piece+']').count(),32);
        assert.equal(await page.evaluate(()=>academyBoardTheme.read().theme),theme);
        assert.equal(await page.evaluate(()=>academySound.pack()),pack);
      }
      console.log('PASS signed-in Studio changes on mobile and desktop');
      await page.setViewportSize({width:1366,height:768});
      const pollInvites=async n=>{
        gameInvites=n;
        const reply=page.waitForResponse(r=>r.url().endsWith('/academy-public') &&
          r.request().method()==='POST' && r.request().postDataJSON()?.task==='activity');
        await page.evaluate(()=>window.dispatchEvent(new Event('dailyPosition235')));
        await (await reply).finished();
      };
      for(const width of [375,1366]){
        await page.setViewportSize({width,height:740});
        await pollInvites(1);
        const notice=page.locator('#activityNotice[data-kind=invite]');
        await notice.waitFor({state:'visible'});
        assert.match(await notice.innerText(),/View challenge/);
        const rect=await notice.boundingBox();
        assert.ok(rect.x>=0 && rect.x+rect.width<=width+1 && rect.y>=0 && rect.y+rect.height<=740);
        await page.locator('#activityDismiss').click();
        await pollInvites(1);
        assert.ok(!await notice.isVisible());
        await page.locator('#activityBell').click();
        await page.locator('#gameInvites297').waitFor();
        await page.locator('#closeActivity').click();
        if(width===1366){
          // Accept the first invitation, then receive another before any
          // activity response reports an empty list.
          await page.evaluate(()=>{
            window.dispatchEvent(new Event('liveStart'));
            window.inMatch=true;
          });
          assert.ok(!await notice.isVisible());
          await page.evaluate(()=>{
            window.inMatch=false;
            const match=academyViews.getElementById('match');
            match.hidden=true;
          });
          await notice.waitFor({state:'visible'});
          await page.locator('#activityDismiss').click();
        }
        await pollInvites(0);
        await page.locator('#turnAlert66').waitFor({state:'hidden'});
      }
      dailyTurns=1;
      await page.locator('#activityBell').click();
      await page.locator('#dailyTurns235').waitFor({state:'visible'});
      await page.locator('#closeActivity').click();
      const dot=page.locator('#activityDot');
      assert.equal(await dot.innerText(),'1');
      assert.ok(await dot.isVisible());
      assert.ok(await page.locator('#turnAlert66').isVisible());
      await page.locator('#activityBell').click();
      await page.locator('#dailyTurns235').click();
      const onBoard=async opponent=>{
        await page.locator('#liveBoard [data-square=e2]').waitFor({state:'visible'});
        await page.locator('#opName').filter({hasText:opponent}).waitFor({state:'visible'});
        await page.waitForFunction(()=>['liveBoard','opTime','myTime','gameStatus'].every(id=>{
          const el=document.getElementById(id),r=el?.getBoundingClientRect();
          return r?.width>0 && r.top>=0 && r.bottom<=innerHeight+1 &&
            el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
        }));
        assert.equal(await page.locator('#liveBoard [data-square]').count(),64);
        assert.equal(await page.locator('#liveBoard').evaluate(el=>getComputedStyle(el).touchAction),'none');
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
        assert.equal(await page.locator('#gameStatus').innerText(),'Your move');
        assert.ok(!await page.locator('#lobby').isVisible());
        assert.equal(queuedClock,null);
      };
      await onBoard('First');
      assert.ok(await dot.isVisible());
      const closeMatch=page.getByRole('button',{name:'Close match view'});
      await closeMatch.click();
      await page.locator('#home:not(.hidden)').waitFor();
      await page.locator('#turnAlert66').click();
      await onBoard('First');
      const live237=page.locator('#liveBoard');
      const sq237=s=>live237.locator('[data-square='+s+']');
      const mark237=()=>live237.getAttribute('data-sketch');
      const rightDrag=async(from,to)=>{
        const a=await sq237(from).boundingBox(),b=await sq237(to).boundingBox();
        await page.mouse.move(a.x+a.width/2,a.y+a.height/2);
        await page.mouse.down({button:'right'});
        await page.mouse.move(b.x+b.width/2,b.y+b.height/2);
        await page.mouse.up({button:'right'});
      };
      await rightDrag('e2','e4');
      await rightDrag('g1','f3');
      assert.equal(await mark237(),'52-36 62-45');
      await rightDrag('e2','e4');
      assert.equal(await mark237(),'62-45');
      await page.keyboard.press('Escape');
      assert.equal(await mark237(),null);
      assert.deepEqual(writes237,[]);
      dailyTurns=2;
      await page.evaluate(id=>{
        academyViews.getElementById('roomCode').value=crypto.randomUUID();
        lobby85.openNotification(id);
      },dailyIds[1]);
      await onBoard('Second');
      // Exercise real match rendering with a synthetic, read-only second game.
      for(const width of [1366,375]){
        await page.setViewportSize({width,height:width===375?667:768});
        const press=loc=>width===375?loc.tap():loc.click();
        const toggle=page.locator('#gameActions [data-history]');
        const score=page.locator('#liveMoves');
        await press(toggle);
        assert.equal(await page.locator('.scoreTools select').isVisible(),false);
        const cells=score.locator('button[data-ply]');
        assert.equal(await cells.count(),24);
        assert.equal(await score.locator('[aria-current]').getAttribute('data-ply'),'23');
        assert.ok(await score.evaluate(el=>{
          const r=[...el.querySelectorAll('button')].map(b=>b.getBoundingClientRect());
          return el.scrollHeight>el.clientHeight && el.scrollWidth<=el.clientWidth+1 &&
            r[0].top===r[1].top && r[0].right<=r[1].left && r[2].left===r[0].left;
        }));
        await press(cells.nth(1));
        await page.locator('#liveBoard [data-square=e5][data-piece-signature=bp]').waitFor();
        assert.equal(await sq237('g1').getAttribute('data-piece-signature'),'wn');
        assert.equal(await score.locator('[aria-current]').getAttribute('data-ply'),'1');
        await sq237('g1').click({force:true});
        assert.equal(await live237.locator('.selected,.legal').count(),0);
        assert.equal(await toggle.innerText().then(s=>s.toLowerCase()),'back to live');
        await press(toggle);
        assert.equal(await sq237('g1').getAttribute('data-piece-signature'),'wk');
        assert.equal(await score.locator('[aria-current]').getAttribute('data-ply'),'23');
        assert.deepEqual(writes237,[]);
        console.log('PASS match history jump and return',width);
      }
      await page.setViewportSize({width:1366,height:768});

      await page.getByRole('button',{name:'Back to Daily games'}).click();
      await page.locator('#dailyCards button').filter({hasText:'First'}).waitFor();
      await page.locator('.homeLink77').click();
      await page.setViewportSize({width:375,height:667});
      await page.locator('#turnAlert66').click();
      await onBoard('First');
      const visibleActions=async()=>{
        await page.waitForFunction(()=> {
          const buttons=[...document.querySelectorAll('#gameActions button')];
          return ['Offer draw','Resign'].every(label=>{
            const b=buttons.find(el=>el.textContent===label),r=b?.getBoundingClientRect();
            return r?.height>=44 && r.left>=0 && r.right<=innerWidth+1 &&
              r.top>=0 && r.bottom<=innerHeight+1 &&
              b.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
          });
        });
      };
      await visibleActions();
      for(const [width,height] of [[320,568],[430,932],[844,390]]){
        await page.setViewportSize({width,height});
        try { await onBoard('First'); } catch(error) {
          console.error('Board bounds',width,height,await page.evaluate(()=>['liveBoard','opTime','myTime','gameStatus','gameActions'].map(id=>{
            const r=document.getElementById(id).getBoundingClientRect();
            return [id,r.top,r.bottom,document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)?.id];
          })));
          throw error;
        }
        await visibleActions();
        await closeMatch.waitFor();
        assert.ok(await page.evaluate(()=>['#boardPanel','.matchDesk191','#match'].every(sel=>{
          const el=document.querySelector(sel);
          return ['hidden','clip'].includes(getComputedStyle(el).overflowY);
        })));
        await page.locator('#boardPanel').evaluate(el=>el.scrollTop=el.scrollHeight);
        assert.equal(await page.locator('#boardPanel').evaluate(el=>el.scrollTop),0);
      }
      await page.locator('.matchDesk191').evaluate(el=>el.scrollTop=el.scrollHeight);
      await visibleActions();
      assert.equal(await page.locator('.matchDesk191').evaluate(el=>el.scrollTop),0);
      await page.locator('.matchDesk191').evaluate(el=>el.scrollTop=0);
      page.once('dialog',dialog=>dialog.dismiss());
      await page.getByRole('button',{name:'Resign',exact:true}).tap();
      assert.deepEqual(writes237,[]);
      assert.equal(await page.locator('#match [data-draw-for=liveBoard]').count(),0);
      await page.locator('#boardPanel [data-appearance233]').tap();
      await page.locator('#appearance233 [data-draw-for=liveBoard]').tap();
      await page.locator('#appearance233').waitFor({state:'hidden'});
      await sq237('e2').tap();
      await sq237('e4').tap();
      assert.equal(await mark237(),'52-36');
      assert.deepEqual(writes237,[]);
      await sq237('e2').tap();
      await sq237('e4').tap();
      await sq237('e4').and(page.locator('[data-piece-signature=wp]')).waitFor();
      assert.equal(await mark237(),null);
      // A confirmed reply between taps must transfer the selected source
      // into Chessground without sending anything for the unfinished gesture.
      await sq237('g1').tap();
      await live237.locator('.preSquare[data-square=g1]').waitFor();
      assert.deepEqual(writes237,['e2e4']);
      moves237.push('e7e5');
      await page.evaluate(id=>lobby85.read(id),dailyIds[0]);
      await sq237('e5').and(page.locator('[data-piece-signature=bp]')).waitFor();
      await sq237('f3').tap();
      await sq237('f3').and(page.locator('[data-piece-signature=wn]')).waitFor();
      assert.deepEqual(writes237,['e2e4','g1f3']);
      console.log('PASS desktop annotations, mobile two-tap arrows and premove across a reply');
      await page.getByRole('button',{name:'Back to Daily games'}).click();
      await page.setViewportSize({width:1366,height:768});
      await page.locator('#dailyCards button').filter({hasText:'Your turn'}).first().waitFor();
      assert.equal(await page.locator('#dailyCards button').filter({hasText:'Your turn'}).count(),2);
      console.log('PASS direct Daily alert opens the right board from Home, bell and game notifications');
      assert.ok(await dot.isVisible());
      dailyTurns=0;
      await page.evaluate(()=>dispatchEvent(new Event('dailyPosition235')));
      await dot.waitFor({state:'hidden'});
      await page.locator('.homeLink77').click();
      await page.locator('#turnAlert66').waitFor({state:'hidden'});
      console.log('PASS Daily turns stay on the bell until played');
      await page.locator('#customTime235').click();
      await page.locator('#minutes235').fill('7.5');
      await page.locator('#increment235').fill('3');
      await page.locator('#mode232').selectOption('rated');
      const queued=page.waitForRequest(req=>req.method()==='POST'&&req.url().includes('/academy-public')&&req.postDataJSON().op==='queue');
      await page.locator('#start78').click();
      const request=(await queued).postDataJSON();
      assert.deepEqual([request.seconds,request.inc,request.rated],[450,3,true]);
      console.log('PASS custom clock reaches matchmaking');
      await page.evaluate(()=>window.page('home'));
      await page.locator('#home:not(.hidden)').waitFor();
      await require('./cup348.cjs')(page,fit,user.id);
      await page.setViewportSize({width:1366,height:768});
      direct=true;
      await pollInvites(1);
      const accept=page.locator('#activityOpen').filter({hasText:/TestFriend.*Accept & play/});
      await accept.waitFor();
      assert.equal(joinCount,0);
      await accept.click();
      await page.waitForFunction(()=>window.inMatch===true);
      assert.equal(joinCount,1);
      for(const [width,height] of [[1366,768],[390,844],[844,390]]){
        await page.setViewportSize({width,height});
        await closeMatch.waitFor();
        await page.waitForFunction(()=>{
          const b=document.getElementById('closeMatch297'),r=b.getBoundingClientRect();
          return r.width>=44 && r.height>=44 && r.y>=0 && r.bottom<=innerHeight &&
            b===document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
        });
        await closeMatch.click();
        await page.locator('#liveBoard').waitFor({state:'hidden'});
        await page.locator('#resumeMatch297').click();
        await page.locator('#liveBoard').waitFor({state:'visible'});
        assert.equal(await page.evaluate(()=>window.inMatch),true);
      }
      assert.equal(joinCount,1);
      console.log('PASS one click friend invitation and live match close and return');

      assert.deepEqual(errors,[]);
      console.log('PASS responsive home and Weekly Five',w);return;
    }
    if(w===390||w===430){
      const replies166=await page.evaluate(async()=>{
        const worker=new Worker(new URL('./src/engine/practiceWorker.js',location.href),{type:'module'});
        try{
          const choose=fen=>new Promise((resolve,reject)=>{
            const timeout=setTimeout(()=>reject(new Error('Practice worker timed out')),10000);
            worker.onerror=e=>{clearTimeout(timeout);reject(new Error(e.message||'Practice worker error'))};
            worker.onmessage=e=>{clearTimeout(timeout);resolve(e.data)};
            worker.postMessage({fen});
          });
          const defense=await choose('r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3');
          const rook=await choose('8/k1P5/2K5/8/8/8/8/8 w - - 0 1');
          return {defense,rook};
        }finally{worker.terminate()}
      });
      const {Chess}=await import('../assets/chess.mjs');
      const position=new Chess('r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3');
      assert(position.move(replies166.defense));assert(!position.moves().some(m=>m.endsWith('#')));
      assert.equal(replies166.rook,'c7c8r');
    }
    await page.evaluate(()=>page('arena'));
    const arena167=page.locator('#arena');
    await arena167.locator('#aboard [data-square="e2"]').waitFor();
    await arena167.locator('#amode').selectOption('free');
    await arena167.getByText('Type a move',{exact:true}).click();
    const input167=arena167.getByLabel('Practice move',{exact:true}),info167=arena167.locator('#entryStatus167');
    await info167.getByText('White to move.',{exact:true}).waitFor();
    for(const [query,expect] of [['?e2',/White pawn on e2.*e3.*e4/],['?black',/king on e8/],['?last',/No moves yet/],['?e4',/e4 is empty/]]){
      await input167.fill(query);await input167.press('Enter');
      await info167.getByText(expect).waitFor();
      assert.equal(await arena167.locator('#ahistory').textContent(),'');
      assert.equal(await input167.inputValue(),'');
      assert(await input167.evaluate(e=>e===document.activeElement));
    }
    await fit('Practice board reader');
    await input167.fill('e5');await input167.press('Enter');
    await info167.getByText(/No matching legal move/).waitFor();
    assert.equal(await input167.getAttribute('aria-invalid'),'true');
    assert.equal(await arena167.locator('#ahistory').textContent(),'');
    await input167.fill('e4');await input167.press('Enter');
    await info167.getByText('White played e4. Black to move.',{exact:true}).waitFor();
    assert(await input167.evaluate(e=>e===document.activeElement));
    await input167.fill('?last');await input167.press('Enter');
    await info167.getByText(/White pawn from e2 to e4.*Black to move/).waitFor();
    assert.equal(await arena167.locator('#ahistory').textContent(),'1. e4');
    await input167.fill('c7c5');await arena167.locator('#entrySubmit167').click();
    await info167.getByText('Black played c5. White to move.',{exact:true}).waitFor();
    assert.equal(await arena167.locator('#ahistory').textContent(),'1. e4 c5');
    await input167.fill('Nf3');await arena167.locator('#aundo').click();
    assert.equal(await input167.inputValue(),'');
    await arena167.locator('#aflip').click();
    await input167.fill('?e7');await input167.press('Enter');
    await info167.getByText(/Black pawn on e7.*e6.*e5/).waitFor();
    await input167.fill('e5');await input167.press('Enter');
    assert.equal(await arena167.locator('#ahistory').textContent(),'1. e4 e5');
    await fit('Practice keyboard moves');
    await arena167.locator('#areset').click();
    await arena167.locator('#amode').selectOption('engine');
    await input167.fill('d4');await input167.press('Enter');
    await info167.getByText(/Black played .+\. White to move\./).waitFor();
    assert.equal(await input167.evaluate(e=>e.readOnly),false);
    await arena167.locator('#amode').selectOption('free');
    // Use the real WASM engine. A probe and a reply must advance only one ply.
    const mode172=arena167.locator('#amode'),pace172=arena167.locator('#pace172');
    const fixed172=await arena167.locator('#strength').inputValue();
    await mode172.selectOption('adaptive');
    await pace172.getByText(/Stronger when/).waitFor();
    await input167.fill('e4');await input167.press('Enter');
    await info167.getByText(/Black played .+\. White to move\./).waitFor({timeout:45000});
    assert.equal(await arena167.locator('#engineinfo').innerText(),'No evaluation for this position.');
    assert.match(await pace172.innerText(),/Skill (0|2|5|9|14)\/20/);
    assert.match(await arena167.locator('#ahistory').textContent(),/^1\. e4 \S+$/);
    assert.equal(await arena167.locator('#strength').inputValue(),fixed172);
    await arena167.locator('#aundo').click();
    assert.equal(await arena167.locator('#ahistory').textContent(),'');
    await arena167.locator('#aside').selectOption('b');
    await info167.getByText(/White played .+\. Black to move\./).waitFor({timeout:30000});
    assert.equal(await arena167.locator('#engineinfo').innerText(),'No evaluation for this position.');
    assert.match(await pace172.innerText(),/Skill (0|2|5|9|14)\/20/);
    assert.match(await arena167.locator('#ahistory').textContent(),/^1\. \S+$/);
    await arena167.locator('#aside').selectOption('w');
    await input167.fill('d4');await input167.press('Enter');
    await mode172.selectOption('free');
    assert.equal(await pace172.isVisible(),false);
    assert.equal(await arena167.locator('#ahistory').textContent(),'');
    console.log('PASS adaptive Crownforge replies as both colors and mode cancellation');
    // Use actual typed moves so the coach sees the same board as a player.
    const coach168=arena167.locator('#learnPanel');
    if(!await coach168.evaluate(e=>e.open))await coach168.locator('summary').click();
    for(const move of ['e4','e5','Qh5','Nc6','Bc4']){
      await input167.fill(move);await input167.press('Enter');
    }
    const tip168=arena167.locator('#learnTip');
    await tip168.getByText(/Which move avoids checkmate/).waitFor();
    await arena167.locator('#learnIdea').click();
    await tip168.getByText(/White has Qxf7#/).waitFor();
    const defense168=(await tip168.innerText()).split(' · ')[0];
    // Simulate the real event ordering: liveStart fires before inMatch is set.
    await input167.fill('a6');
    const frozen171=await page.evaluate(()=>{
      const el=id=>document.getElementById(id);
      const before=el('ahistory').textContent;
      window.dispatchEvent(new Event('liveStart'));
      const state={inert:el('arena').inert,disabled:el('analyze').disabled,
        hidden:el('learnPanel').hidden,tip:el('learnTip').textContent,highlights:el('aboard').querySelectorAll('.coachSquare').length,
        typed:el('entryField167').value,locked:el('entryField167').readOnly};
      window.inMatch=true;
      el('entryForm167').requestSubmit();
      state.unchanged=before===el('ahistory').textContent;
      return state;
    });
    assert.deepEqual(frozen171,{inert:true,disabled:true,hidden:true,tip:'',highlights:0,typed:'',locked:true,unchanged:true});
    await page.evaluate(()=>{window.inMatch=false;page('home');page('arena')});
    await arena167.locator('#learnIdea').waitFor();
    assert.equal(await input167.evaluate(e=>e.readOnly),false);
    assert.equal(await input167.inputValue(),'');
    assert.equal(await arena167.locator('#learnIdea').getAttribute('aria-pressed'),'false');
    await arena167.locator('#learnIdea').click();
    await tip168.getByText(/White has Qxf7#/).waitFor();
    await input167.fill(defense168);await input167.press('Enter');
    assert.equal(await arena167.locator('#learnIdea').getAttribute('aria-pressed'),'false');
    assert.doesNotMatch(await tip168.innerText(),/White has Qxf7#/);
    await arena167.locator('#areset').click();
    await arena167.getByText('Type a move',{exact:true}).click();
    await page.evaluate(()=>page('study'));
    await btn(hub,'+ New study').waitFor({state:'visible'});
    if(w===768)await page.evaluate(()=>document.body.dataset.ui='light');
    await page.evaluate(()=>page('settings'));
    const settings=page.locator('#settings');
    const boardTheme=settings.locator('#themeChoice');
    const originalTheme=await boardTheme.inputValue();
    await boardTheme.selectOption('contrast');
    assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--dark')),'#345d89');
    await boardTheme.selectOption(originalTheme);
    const audio=settings.locator('#audio196');
    await audio.locator('summary').click();
    const standard=audio.locator('#standard196'),fast=audio.locator('#fast196');
    assert.equal(await standard.inputValue(),'Academy Hall');
    assert.equal(await fast.inputValue(),'Academy Hall');
    assert.equal(await audio.locator('#cue196 option').count(),21);
    await fit('Sound preferences');
    for(const name of ['Academy Hall','FIDE Broadcast','Marble Sanctuary','Zen Focus','Wood Tactile','Studio Crisp','Arcade Minimal','Glass','Blitz','Academy','Walnut']){
      await standard.selectOption(name);
      await audio.locator('#soundTest').click();
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('gm-packs196')).standard),name);
    }
    await fast.selectOption('Glass');await audio.locator('#cue196').selectOption('mateWin');
    await audio.locator('#fastTest196').click();
    await fast.selectOption('Blitz');
    await audio.locator('#soundEnabled').uncheck();
    assert.ok(await audio.locator('#fastTest196').isDisabled());
    await audio.locator('#soundEnabled').check();
    await audio.locator('summary').click();
    console.log('PASS sound packs',w);
    await settings.getByText('Board and keyboard',{exact:true}).click();
    await settings.getByLabel('Accessible board controls on this device',{exact:true}).check();
    assert.equal(await page.evaluate(()=>localStorage.getItem('gm-board-reader152')),'1');
    await page.evaluate(()=>page('study'));
    await btn(hub,'+ New study').waitFor({state:'visible'});
    await click(hub,'+ New study');
    await page.getByPlaceholder('Study name',{exact:true}).fill('Test Italian');
    await page.getByPlaceholder('Folder (optional)').fill('Repertoire');
    await page.locator('#new140 textarea').fill('1. e4 e5 (1... c5) 2. Nf3 Nc6 *');
    await click(hub,'Create study');
    await edit.locator('[data-st-square="e2"]').waitFor();await fit('Editor');
    assert.equal(await edit.locator('[data-st-square]').count(),64);
    await edit.getByText('Find in study',{exact:true}).click();
    await edit.getByLabel('Find in study',{exact:true}).fill('c5');
    await edit.getByRole('button',{name:/ · c5$/}).first().click();
    await edit.getByRole('button',{name:'c5 black pawn',exact:true}).waitFor();
    await click(edit,'Start');
    const studioBoard=edit.locator('.st-board');
    await studioBoard.locator('[tabindex="0"]').waitFor();
    assert.equal(await studioBoard.locator('[tabindex="0"]').count(),1);
    const reader=edit.locator('.board-reader152');
    await reader.getByText('Accessible board controls',{exact:true}).click();
    await click(reader,'Read position');
    await reader.getByText(/White: king e1; queen d1/).waitFor();
    await reader.getByText(/Black: king e8; queen d8/).waitFor();
    await fit('Accessible board reader');
    const squareInput=reader.getByLabel('Board square, for example e4',{exact:true});
    await squareInput.fill('z9');await click(reader,'Focus square');
    await reader.getByText(/Enter a square from a1 to h8/).waitFor();
    await squareInput.fill('e2');await click(reader,'Focus square');
    await page.waitForFunction(()=>document.activeElement?.dataset.stSquare==='e2');
    assert.equal(await studioBoard.locator('[data-st-square="e2"]').getAttribute('aria-label'),'e2 white pawn');
    await click(reader,'Read position');
    await studioBoard.locator('[data-st-square="e2"]').focus();
    await page.keyboard.press('Enter');
    await page.waitForFunction(()=>document.activeElement?.dataset.stSquare==='e2');
    await page.waitForFunction(()=>document.querySelector('#edit140 [data-st-square="e2"]').getAttribute('aria-description')?.includes('Selected square')&&document.querySelector('#edit140 [data-st-square="e4"]').getAttribute('aria-description')?.includes('Legal move target'));
    await page.keyboard.press('ArrowUp');await page.keyboard.press('ArrowUp');
    await page.waitForFunction(()=>document.activeElement?.dataset.stSquare==='e4');
    await page.keyboard.press('Enter');
    await edit.getByRole('button',{name:'e4 white pawn',exact:true}).waitFor();
    await page.waitForFunction(()=>document.querySelector('#edit140 [data-st-square="e4"]').getAttribute('aria-description')?.includes('Last move square'));
    await reader.getByText('Position changed. Read the board again.',{exact:true}).waitFor();
    await click(reader,'Read position');
    await reader.getByText(/pawns a2, b2, c2, d2, e4, f2, g2, h2/).waitFor();
    await page.evaluate(()=>{document.querySelector('#edit140 .st-board').hidden=true});
    // The resize wrapper intentionally hides the reader together with its
    // board. Assert the stale content was replaced even while not visible.
    await reader.getByText('Position changed. Read the board again.',{exact:true}).waitFor({state:'attached'});
    await page.evaluate(()=>{document.querySelector('#edit140 .st-board').hidden=false});
    await reader.getByText('Position changed. Read the board again.',{exact:true}).waitFor();
    await reader.getByText('Accessible board controls',{exact:true}).click();
    assert.equal(await studioBoard.locator('[tabindex="0"]').count(),1);
    for(const sq of ['d7','d5']){
      const square=edit.locator('[data-st-square="'+sq+'"]');
      if(w<800)await square.tap();else await square.click();
    }
    await edit.getByText(/Synced/).first().waitFor();
    assert.equal(db.get('1').doc.chapters[0].root.kids[0].kids.length,3);
    let removalQuestion='';
    page.once('dialog',d=>{removalQuestion=d.message();return d.accept()});
    await btn(edit,'Cut line').click({timeout:30000});
    assert.match(removalQuestion,/Remove d5 and all following moves/);
    await edit.getByText(/Line removed. Undo is available/).waitFor();
    await click(edit,'Undo last deletion');
    await edit.getByText('Line restored.',{exact:true}).waitFor();
    await edit.getByRole('button',{name:'d5 black pawn',exact:true}).waitFor();
    await edit.getByText(/Synced/).first().waitFor();
    assert.equal(db.get('1').doc.chapters[0].root.kids[0].kids.length,3);
    const modal=page.locator('.dialog140[open]');
    await click(edit,'Analyze position');
    await modal.getByLabel('Search depth').selectOption('3');
    await click(modal,'Start analysis');
    await modal.getByText(/3 legal variations · depth/).waitFor({timeout:70000});
    await fit('Position analysis');
    await click(modal,'Next →');
    await modal.getByText(/Variation 1 · 1 \/ /).waitFor();
    const jump=modal.getByLabel('Go to move',{exact:true});
    const howMany=await jump.locator('option').count();assert(howMany>=2);
    await jump.selectOption(String(howMany-1));
    await modal.getByText(new RegExp('Variation 1 · '+(howMany-1)+' / ')).waitFor();
    await jump.selectOption('0');
    await modal.getByText(/Variation 1 · 0 \/ /).waitFor();
    await modal.getByText('Read board position',{exact:true}).click();
    await modal.locator('.position151').getByText(/^White: /).waitFor();
    const second=modal.locator('.engineVariation144 button').nth(1);
    await second.focus();await page.keyboard.press('Enter');
    assert.equal(await second.getAttribute('aria-pressed'),'true');
    assert.equal(await second.evaluate(b=>document.activeElement===b),true);
    await modal.getByText(/Variation 2 · 0 \/ /).waitFor();
    await fit('Analysis move navigation');
    await modal.getByLabel('Variations').selectOption('10');
    await modal.getByLabel('Search depth').selectOption('5');
    // Stop on the actual search transition. Two automation round trips
    // let a fast worker finish before the second click reaches the browser.
    await modal.locator('.engineStatus144').evaluate(status=>{
      const root=status.closest('.dialog140');
      const observer=new MutationObserver(()=>{
        if(!status.textContent.startsWith('Starting Crownforge'))return;
        observer.disconnect();
        const stop=[...root.querySelectorAll('button')].find(el=>el.textContent==='Stop analysis');
        if(!stop || stop.disabled || !stop.getClientRects().length)throw Error('No active stop button');
        stop.click();
      });
      observer.observe(status,{childList:true,subtree:true,characterData:true});
    });
    await click(modal,'Start analysis');
    await modal.getByText('Analysis stopped.',{exact:true}).waitFor();
    assert.equal(await btn(modal,'Start analysis').isEnabled(),true);
    assert.equal(await btn(modal,'Stop analysis').isDisabled(),true);
    await click(modal,'Close');
    await click(edit,'Position explorer');
    await modal.getByText('Find games from a position',{exact:true}).waitFor({timeout:30000});
    await modal.getByText(/distinct games in the archive contain this position/).waitFor({timeout:45000});
    await fit('Position explorer');
    const continuations165=modal.locator('.continuations143');
    await continuations165.locator('.positionRows143 button').first().click();
    await continuations165.locator('.positionRows143 button[aria-pressed="true"]').waitFor();
    const archiveSearch165=modal.getByLabel('Search modern master games');
    await archiveSearch165.fill('zzzzzznotarealgame');
    await continuations165.getByText('No recorded continuations match these filters.',{exact:true}).waitFor();
    await archiveSearch165.fill('');
    await continuations165.getByRole('button',{name:'All moves',exact:true,pressed:true}).waitFor();
    await continuations165.locator('.positionRows143 button').first().click();
    await click(modal,'Reset');
    await continuations165.getByRole('button',{name:'All moves',exact:true,pressed:true}).waitFor();
    await modal.locator('.matches142 article').first().waitFor();
    await click(modal,'Load my games');
    await modal.getByText('1 completed game searched · 1 reached this position',{exact:true}).waitFor();
    await modal.getByText('1 game · 1 W / 0 D / 0 L',{exact:true}).waitFor();
    await click(modal,'My moves only');
    await modal.getByText('1 game · 1 W / 0 D / 0 L',{exact:true}).waitFor();
    await modal.getByText('Opponent preparation',{exact:true}).click();
    await modal.getByLabel('Preparation player name',{exact:true}).fill('Magnus Carlsen');
    const exactPlayer=modal.getByLabel('Exact archive player',{exact:true});
    const playerOption=await exactPlayer.locator('option').evaluateAll(options=>options.find(o=>/magnus/i.test(o.textContent)&&/carlsen/i.test(o.textContent))?.value);
    assert(playerOption);await exactPlayer.selectOption(playerOption);
    await modal.getByText(/as white · \d+ recorded games/).waitFor();
    await fit('Opponent preparation');
    await modal.locator('.prep154 .positionRows143 button').first().click();
    await modal.locator('.matches142 article').first().waitFor();
    const prepared=await modal.locator('.matches142 article').first().innerText();
    assert.match(prepared,/Carlsen/i);
    await click(modal,'Reset');

    await click(modal,'Clear position');
    await modal.getByLabel('Position FEN').fill('invalid FEN');
    await click(modal,'Find position');
    await modal.getByText('Invalid position.',{exact:true}).waitFor();
    await click(modal,'Close');
    assert.equal(await edit.locator('[data-st-square]').count(),64);
    active=true;
    await click(edit,'Position explorer');
    await modal.getByText(/Finish online games and reconnect/).waitFor();
    await click(modal,'Close');
    active=false;
    await click(edit,'Ask coach');
    await click(modal,'Best line');
    await modal.locator('.c14-line').first().waitFor({timeout:65000});
    await modal.locator('.c14-arrow').waitFor();
    await click(modal,'Flip');
    await fit('Coach');
    await click(modal,'King safety');
    await modal.locator('.c14-focus').first().waitFor({timeout:45000});
    await fit('Positional analysis');
    await click(modal,'Next ›');
    assert.equal(await modal.locator('.c14-focus').count(),0);
    await click(modal,'Save to Study');
    await edit.getByText(/Synced/).first().waitFor();
    assert.equal(db.get('1').doc.chapters.length,2);
    await edit.locator('.share140 summary').click();
    await edit.getByLabel('Academy username').fill('StudyPartner');
    await edit.getByLabel('Permission',{exact:true}).selectOption('editor');
    await click(edit,'Invite');
    await edit.getByText('StudyPartner · editor').waitFor();
    assert.equal(db.get('1').members[0].role,'editor');
    await click(edit,'Remove');
    await edit.getByText('StudyPartner · editor').waitFor({state:'detached'});
    assert.equal(db.get('1').members.length,0);
    await click(edit,'‹ Study');
    await click(hub,'Open');
    await edit.getByLabel('Chapter',{exact:true}).waitFor();
    await edit.getByText(/Synced/).first().waitFor();
    assert.equal(await edit.getByLabel('Chapter',{exact:true}).locator('option').count(),2);
    await click(edit,'‹ Study');
    await click(hub,'Master games');await click(hub,'Predict moves');
    await edit.locator('[data-st-square]').first().waitFor();
    assert.equal(await edit.locator('[data-st-square]').count(),64);
    await click(edit,'End practice');
    await click(edit,'‹ Study');
    const search=hub.getByLabel('Search championship games');
    await search.fill('Fischer 1972');
    await hub.getByText(/of 20 games/).waitFor();
    await fit('Archive');
    await hub.getByRole('button',{name:/Predict moves .*Fischer vs Spassky .*1972 .*Round 6$/}).click();
    await click(edit,'Show answer');
    await edit.locator('.st-board svg').first().waitFor();
    await click(edit,'End practice');await click(edit,'‹ Study');
    await hub.getByLabel('Search in',{exact:true}).selectOption('player',{timeout:40000});
    await hub.getByLabel('Search modern master games').fill('Carlsen',{timeout:40000});
    const top=hub.locator('.matches142 article').first();
    await top.locator('strong').filter({hasText:/Carlsen/i}).waitFor();
    await hub.getByLabel('Game outcome').selectOption('0');
    await top.locator('strong').filter({hasText:/Carlsen/i}).waitFor();
    await fit('Modern');
    await hub.getByLabel('Position FEN').fill('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
    await click(hub,'Find position');
    await hub.getByText(/distinct games in the archive contain this position/).waitFor({timeout:45000});
    await top.getByRole('button',{name:/^Replay ·/}).click();
    await edit.getByRole('button',{name:'e4 white pawn',exact:true}).waitFor();
    await click(edit,'‹ Study');
    await hub.getByLabel('Search modern master games').waitFor();
    await top.getByRole('button',{name:/^Predict ·/}).click();
    await click(edit,'Show answer');await click(edit,'End practice');await click(edit,'‹ Study');
    await click(hub,'Academy');
    await hub.getByLabel('Search Academy studies').fill('Italian');
    const guide=hub.locator('.academy142 .unit142').first();
    await guide.getByText(/Italian/i).first().waitFor();
    await fit('Guides');
    await click(guide,'Open guide');
    await edit.getByLabel('Chapter',{exact:true}).waitFor();
    assert.equal(await edit.getByLabel('Chapter',{exact:true}).locator('option').count(),3);
    await click(edit,'‹ Study');await click(guide,'Quiz me');
    await click(edit,'Show answer');await click(edit,'‹ Study');
    await click(hub,'Repertoire');await click(hub.locator('.grid140'),'Explore');
    await edit.locator('.st-tree button').first().waitFor();
    await click(edit,'‹ Study');await click(hub,'Classic library');
    await page.locator('#studyShelf button').first().waitFor();
    await page.evaluate(()=>{
      window.page("settings");
      document.getElementById('pv84').value='3';
      window.addEventListener('review66',e=>{window.__verifiedReview145=e.detail},{once:true});
      window.academyReview('1. f3 e5 2. g4 Qh4# 0-1','w');
    });
    await page.locator('.graph288 input').waitFor({timeout:90000});
    const tab288=name=>page.locator('.tabs288').getByRole('button',{name,exact:true}).click();
    await tab288('Moves');
    await page.locator('#trainSummary').waitFor({timeout:90000});
    await tab288('Overview');
    await page.waitForFunction(()=>window.__verifiedReview145?.length===4);
    // A fresh device may only have cached analysis, with no cloud review yet.
    const cachedUpload=page.waitForRequest(req=>req.method()==='POST'&&req.url().endsWith('/academy_sync246')&&req.postDataJSON().op==='review');
    await page.locator('#edit70').click();
    await page.locator('#reviewStart').click();
    await page.locator('#reviewStatus').filter({hasText:'Cached'}).waitFor();
    const saved250=(await cachedUpload).postDataJSON().args;
    assert.equal(saved250.owner,user.id);
    assert.deepEqual(saved250.data.moves.map(x=>x.uci),['f2f3','e7e5','g2g4','d8h4']);
    assert.match(saved250.data.summary,/moves reviewed/);
    const moment264=page.locator('#moment264');
    await click(moment264,'Try on the board');
    await moment264.locator('[data-cell="g2"]').waitFor();
    assert.equal(await moment264.locator('[data-cell]').count(),64);
    await click(moment264,'Show answer');
    await moment264.locator('.evidence264 strong').waitFor();
    await click(moment264,'Full report');
    const board288=page.locator('#reviewBoard');
    await board288.locator('.piece-custom').first().waitFor({state:'attached'});
    assert.ok(await board288.evaluate(el=>{
      const box=el.getBoundingClientRect(),cells=[...el.querySelectorAll('.sq')];
      return box.width>0&&Math.abs(box.width-box.height)<2&&cells.length===64&&cells.every(s=>{
        const rect=s.getBoundingClientRect();
        return Math.abs(rect.width-rect.height)<2&&Math.abs(rect.width*8-box.width)<9;
      })&&['--light','--dark'].every(k=>getComputedStyle(el).getPropertyValue(k).trim()===getComputedStyle(document.documentElement).getPropertyValue(k).trim());
    }));
    const slider288=page.locator('.graph288 input');
    await slider288.focus();
    await slider288.press('Home');
    await page.locator('#reviewPosition').filter({hasText:'f3'}).waitFor();
    await page.locator('.accuracy288 button').last().click();
    assert.equal(await page.locator('#reviewRows .moveButton70').count(),2);
    assert.equal(await page.locator('#reviewRows [data-color=w]').count(),0);
    await page.locator('.sides288 button').first().click();
    await tab288('Overview');
    await page.locator('#reviewWorkspace .quick').getByText('Game story',{exact:true}).click();
    const story=page.locator('#reviewStory');
    await story.locator('.tile button').filter({hasText:'g4'}).first().click();
    assert.match(await page.locator('#reviewPosition').innerText(),/g4/);
    await page.locator('#reviewAlternative').click();
    await page.locator('.overview288').getByRole('button',{name:/^Continue with/}).click();
    assert.match(await page.locator('#reviewPosition').innerText(),/Engine line/);
    await page.locator('#played70').click();
    await tab288('Training');
    const training288=page.locator('.training288');
    await training288.locator('summary').filter({hasText:'seven-day'}).click();
    assert.equal(await training288.locator('.day button').count(),7);
    assert.match(await training288.innerText(),/No move clocks/);
    await training288.locator('.days288 button').last().click();
    await training288.getByText('Mark day complete',{exact:true}).click();
    assert.match(await training288.innerText(),/1 \/ 7 complete/);
    await tab288('Insights');
    await fit('Board first review and weekly practice');
    console.log('PASS game story, critical jump, missing clocks and seven practice days');
    const analysis239=page.locator('#report239');
    await analysis239.locator('summary').first().waitFor();
    assert.equal(await analysis239.locator('details').count(),11);
    const decision239=analysis239.locator('select').first();
    const level239=analysis239.locator('select').last();
    await decision239.selectOption('2');
    await level239.selectOption('0');
    assert.match(await analysis239.textContent(),/Piece safety/);
    assert.match(await analysis239.textContent(),/Mate in one.*Qh4#/);
    await level239.selectOption('4');
    assert.match(await analysis239.textContent(),/Critical evaluation/);
    await analysis239.locator('details').evaluateAll(nodes=>nodes.forEach(node=>node.open=true));
    await fit('Detailed game analysis');
    await analysis239.locator('details').evaluateAll(nodes=>nodes.forEach((node,i)=>node.open=i===0));
    await level239.selectOption('');
    await analysis239.getByRole('button',{name:'Open today’s plan in My Coach'}).waitFor();
    await tab288('Training');
    const lab240=page.locator('#decisionLab');
    await lab240.getByText('Quick review',{exact:true}).click();
    const practice240=lab240.locator('dialog');
    await practice240.locator('[data-sq="g2"]').click();
    await practice240.locator('[data-sq="g4"]').click();
    await practice240.getByText('+ Candidate',{exact:true}).click();
    await practice240.locator('[data-sq="e2"]').click();
    await practice240.locator('[data-sq="e4"]').click();
    await practice240.getByText('Compare with Crownforge',{exact:true}).click();
    assert.match(await practice240.textContent(),/Qh4#/);
    assert.ok(await practice240.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    await practice240.getByText('Missed threat',{exact:true}).click();
    await practice240.getByText('Save for practice',{exact:true}).click();
    await practice240.getByText('Finish',{exact:true}).click();
    assert.match(await lab240.textContent(),/Practice focus/);
    await lab240.getByText('Build practice set',{exact:true}).click({timeout:6000});
    await lab240.getByText(/positions ready in My coach/).waitFor({timeout:6000});
    const verified=await page.evaluate(()=>window.__verifiedReview145.map(r=>({label:r.label,lines:r.candidates,best:r.best})));
    assert.ok(verified.every(r=>r.label&&r.lines.length===3&&new Set(r.lines.map(v=>v.split(' ')[0])).size===3&&r.lines[0].split(' ')[0]===r.best));
    await tab288('Moves');
    await page.locator('#both84').getByText(/not a rating estimate/).first().waitFor();
    await page.locator('#compareGrades266').click();
    const matrix=page.locator('#scoreSheet266[open]');
    await matrix.waitFor();
    assert.equal(await matrix.locator('.grade266').count(),11);
    assert.equal(await matrix.locator('.player266 strong').count(),2);
    for(const side of ['w','b']){
      const cells=await matrix.locator('button[data-side="'+side+'"]').evaluateAll(buttons=>buttons.map(b=>[b.dataset.label,Number(b.innerText),b.disabled]));
      assert.equal(cells.reduce((n,[,m])=>n+m,0),2);
      assert.ok(cells.every(([,n,d])=>d===(n===0)));
    }
    assert.ok(await matrix.evaluate(m=>m.scrollWidth<=m.clientWidth+1&&m.getBoundingClientRect().right<=innerWidth+1));
    await matrix.locator('button[data-side=w][data-label=Blunder]').click();
    await matrix.waitFor({state:'hidden'});
    const filtered=page.locator('#reviewRows .moveButton70');
    assert.equal(await filtered.count(),1);
    assert.equal(await filtered.getAttribute('data-ply'),'2');
    assert.equal(await filtered.getAttribute('aria-current'),'true');
    assert.match(await page.locator('#reviewPosition').innerText(),/g4/);
    await page.locator('.selection266 button').click();
    assert.equal(await filtered.count(),4);
    await click(moment264,'Try on the board');
    await page.locator('#reviewWorkspace').waitFor({state:'hidden'});
    await moment264.getByRole('button',{name:'Move grades',exact:true}).click();
    await matrix.locator('button[data-side=b][data-label="Best move"]').click();
    await matrix.waitFor({state:'hidden'});
    await page.locator('#reviewWorkspace').waitFor();
    assert.equal(await filtered.first().getAttribute('aria-current'),'true');
    assert.ok(await filtered.evaluateAll(moves=>moves.length>0&&moves.every(m=>m.dataset.color==='b'&&m.dataset.grade==='Best move')));
    await page.locator('.selection266 button').click();
    assert.equal(await filtered.count(),4);
    await page.locator('#both84 button[data-side=b][data-label="Best move"]').click();
    assert.ok(await filtered.evaluateAll(moves=>moves.length>0&&moves.every(m=>m.dataset.color==='b'&&m.dataset.grade==='Best move')));
    await page.locator('[data-filter="All"]').click();
    assert.equal(await filtered.count(),4);
    await fit('Interactive move comparison');
    console.log('PASS both colors, grade totals, move selection and reset');

    await tab288('Insights');
    const book=page.locator('#book141');
    await book.getByText(/You departed.*f3/).waitFor();
    await fit('Opening comparison');
    await click(book,'Practice the position');
    for(const sq of ['e2','e4'])await edit.locator('[data-st-square="'+sq+'"]').click();
    await click(edit,'Finish');await click(edit,'‹ Study');
    await page.evaluate(()=>page('gameReview'));
    await tab288('Overview');
    await page.locator('#reviewWorkspace .quick summary').filter({hasText:'More tools'}).click();
    await page.locator('#explain140').click();await modal.locator('.coach140').waitFor();
    await click(modal,'Close');
    await page.locator('#pin140').click();
    await edit.getByText(/Synced/).first().waitFor();
    assert.equal(db.get('2').doc.folder,'Saved positions');
    await click(edit,'‹ Study');await click(hub,'From my games');
    await click(hub,'Start my puzzles');
    for(let n=0;n<20;n++){
      await click(edit,'Show answer');
      if(await btn(edit,'Finish').isVisible()){await click(edit,'Finish');break}
      await click(edit,'Next position');
    }
    assert(await page.evaluate(()=>JSON.parse(localStorage.getItem('gm-drills66:'+window.academyLocalProfile)).cards.some(c=>c.solved&&c.lastHelp)));
    await click(edit,'‹ Study');
    await click(hub,'Practice');
    await click(edit,'Show answer');await edit.getByText(/Crownforge chose/).first().waitFor();
    await page.evaluate(()=>page('coach'));
    const daily254=page.locator('#plan84');
    await daily254.locator('#session84 li').first().waitFor();
    assert.match(await daily254.innerText(),/5 puzzles/i);
    const trends256=daily254.locator('#trend256');
    await trends256.locator('summary').click();
    assert.match(await trends256.innerText(),/First tries/);
    assert(await trends256.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await trends256.locator('summary').click();
    assert(await daily254.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert(await page.evaluate(()=>{
      const key='gm84:'+window.academyLocalProfile+':';
      const history=JSON.parse(localStorage.getItem(key+'coach254'));
      const plan=JSON.parse(localStorage.getItem(key+'session'));
      return history.games.some(g=>g.themes.includes('Prevent checkmate'))&&new Set(plan.ids).size===5;
    }));
    const lesson258=page.locator('#recall258');
    await lesson258.locator('summary').click();
    await lesson258.getByRole('button',{name:'Capture',exact:true}).click();
    await lesson258.getByText('Check the defender.').waitFor();
    assert(await lesson258.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    await lesson258.getByRole('button',{name:'Next question'}).click();
    await lesson258.getByText('A knight checks. What can save the king?').waitFor();
    await lesson258.locator('summary').click();
    const goals259=daily254.locator('#goals259');
    await goals259.waitFor({state:'visible'});
    assert.equal(await goals259.locator('.grid259 strong').count(),3);
    assert.match(await goals259.innerText(),/Games reviewed.*\d+ \/ \d+/);
    assert.match(await goals259.innerText(),/Practice days/);
    assert(await goals259.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    const focus263=goals259.locator('.focus263');
    assert.match(await focus263.innerText(),/Week [1-5]/);
    assert.match(await focus263.innerText(),/Games reviewed|Practice days/);
    assert(await focus263.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    const report257=page.locator('#summary257');
    await report257.locator('summary').first().click();
    await report257.getByText('Improvements',{exact:true}).waitFor();
    assert.match(await report257.innerText(),/Remaining weaknesses/);
    assert.match(await report257.innerText(),/Next week’s goals/);
    assert.match(await report257.innerText(),/Unfinished goals carry over/);
    await report257.getByLabel('Report week').selectOption('1');
    assert.match(await report257.innerText(),/Completed week/);
    assert(await report257.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    await report257.getByLabel('Report week').selectOption('0');
    await report257.locator('summary').first().click();
    const monthly=page.locator('#monthly262');
    await monthly.locator('summary').first().click();
    await monthly.getByText('Rapid · +12 Elo · 1 rated game').waitFor();
    assert.match(await monthly.innerText(),/Recurring mistakes/);
    assert.match(await monthly.innerText(),/Goals completed/);
    assert.match(await monthly.innerText(),/Training plan/);
    assert(await monthly.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    await monthly.getByLabel("Report month").selectOption("1");
    await monthly.getByText('No rated games recorded this month.').waitFor();
    assert.match(await monthly.innerText(),/Week 4/);
    await monthly.locator('summary').first().click();
    await page.locator('#plan243 summary').first().click();
    await page.locator('#myStudy243').getByText(/1 · Move/).first().click({timeout:5500});
    assert.equal(await page.locator('#myStudy243 [data-cell]').count(),64);
    await fit('Practice plan');
    await page.locator('#plan243 summary').first().click();
    await page.locator('#coach .practice240').getByText('Replay saved positions').click();
    await page.locator('#coach .practice240 dialog').getByText('Close',{exact:true}).click();
    const progress=page.locator('#progress200');
    await progress.waitFor();
    assert.match(await progress.innerText(),/Monthly challenge/);
    await progress.locator('summary').click();
    await fit('Coach review comparison');
    await progress.locator('summary').click();
    const report=page.locator('#report141');
    await report.getByText(/1 reviewed game/).waitFor();
    await report.getByLabel('Report period').selectOption('365');
    await report.locator('summary').click();
    assert.equal(await report.locator('.week141').count(),6);
    await fit('Report');
    const adv=page.locator('#analytics142');
    await adv.locator('summary').click();
    await click(adv,'Peer comparison');await adv.getByText(/6 peers/).waitFor();await fit('Peers');
    await click(page,'Decision Lab');
    const lab=page.getByRole('dialog',{name:'Decision Lab'});
    await lab.getByText('1. Identify the threat').waitFor();
    assert.equal(await lab.locator('.engineSquare144').count(),64);
    await fit('Decision Lab');
    assert(await lab.locator('.engineBoard144').evaluate(e=>e.getBoundingClientRect().width<=innerWidth));
    await lab.locator('[data-decision-choice]').first().click();
    await lab.getByText(/1 answered/).waitFor();
    await click(lab,'Continue to defense');
    await lab.getByText('2. Prevent the mate').waitFor();
    await lab.locator('[data-decision-choice]').first().click();
    await lab.getByText(/2 answered/).waitFor();
    await click(lab,'Close');
    await click(page,'Decision Lab');
    await lab.getByText(/2 answered/).waitFor();
    await page.evaluate(()=>window.dispatchEvent(new Event('liveStart')));
    await lab.waitFor({state:'hidden'});
    const weekly=page.locator('#weekly142');
    await weekly.locator('summary').first().click();await fit('Weekly');
    await click(weekly,'Start weekly assessment');
    await click(edit,'Show answer');await click(edit,'End practice');
    await weekly.getByText(/1 of 3 first attempts saved/).waitFor();
    await click(weekly,'Start weekly assessment');
    for(let i=0;i<3;i++){
      await click(edit,'Show answer');
      await click(edit,i<2?'Next position':'Finish');
    }
    await weekly.getByText(/Starting check 0\/3/).waitFor();
    await click(report,'Your next lesson');
    const path=page.locator('#path141');
    await path.getByLabel('Learning level').selectOption('Beginner');
    await click(path,'First steps');
    await page.locator('#studyBoard [data-square="e2"]').waitFor();
    await page.evaluate(()=>page('paths'));
    await page.locator('#paths .practice240').getByText('Replay saved positions').waitFor();
    await path.getByLabel('Learning level').selectOption('Master');
    await path.locator('summary').click();
    assert.equal(await path.locator('button:disabled').count(),3);
    await fit('Course');
    await click(path,'Remove the guard');
    for(const sq of ['b6','f6','e3','h6','h2','h3','g1','h2']){
      await page.locator('#studyBoard [data-square="'+sq+'"]').click();
    }
    await page.locator('#continue').click();
    await path.getByText(/Master · 1 of 12/).waitFor();
    const practice=page.locator('#curriculum142');
    await practice.getByLabel('Search Academy lessons').fill('Italian');
    const lesson=practice.locator('.unit142').first();
    await lesson.getByText(/Italian/i).first().waitFor();
    await fit('Lessons');await click(lesson,'Start lesson');
    for(const move of ['c2c3','d2d4','c3d4','c1d2']){
      for(const sq of [move.slice(0,2),move.slice(2)])await edit.locator('[data-st-square="'+sq+'"]').click();
      await click(edit,move==='c1d2'?'Finish':'Next position');
    }
    await click(edit,'‹ Lessons');
    await practice.getByText(/1 of 224 passed/).waitFor();
    const recall=practice.locator('.recall150');
    await recall.getByText(/All caught up. Next review in 1 day/).waitFor();
    await page.evaluate(async()=>{
      const t=await import('/training.js?v=123'),data=t.curriculumProgress142();
      const id='opening-1-a';
      if(!data[id])throw Error('Expected completed lesson');
      data[id][0]-=8;data[id][5]-=8;data[id][7]-=8;
      t.curriculumProgress142(data);
      page('coach');
    });
    const coachRecall=page.locator('#ask140 .recall150');
    await coachRecall.getByText(/1 lesson is ready for recall/).waitFor();
    await coachRecall.getByRole('button',{name:/^Review /}).click();
    await edit.getByText('Recall the continuation from this position.',{exact:true}).waitFor();
    for(let i=0;i<4;i++){
      await click(edit,'Show answer');
      await click(edit,i===3?'Finish':'Next position');
    }
    await click(edit,'‹ Lessons');
    await recall.getByText(/Retry · Last run 0\/4/).waitFor();
    await practice.getByText(/1 of 224 passed/).waitFor();

    await page.evaluate(()=>page('coach'));
    active=true;
    await click(page.locator('#ask140'),'Ask coach');
    await modal.getByText(/Finish your online games/).waitFor();
    await click(modal,'Close');active=false;
    
    await click(page.locator('#ask140'),'Ask coach');
    await modal.locator('.coach140').waitFor();
    await click(modal,'My focus');
    await modal.getByText(/8 minutes/).first().waitFor();
    await click(modal,'Train this focus');
    await edit.getByRole('button',{name:'Show answer',exact:true}).waitFor();
    await click(edit,'‹ Lessons');
    await page.evaluate(()=>page('coach'));
    await click(page.locator('#ask140'),'Ask coach');
    await click(modal,'My focus');
    await modal.getByText(/8 minutes/).first().waitFor();
    await click(modal,'Open weekly coaching');
    assert(await page.locator('#weekly142 details').first().evaluate(d=>d.open));
    // Add two distinct legal, synthetic Black review samples to the fixture's
    // profile so the actual Coach dialog must route to the Black Caro-Kann lesson.
    const memoryBackup=await page.evaluate(async()=>{
      const {Chess}=await import('/assets/chess.mjs');
      const key='gm84:'+window.academyLocalProfile+':memory85',backup=localStorage.getItem(key);
      const start=new Chess().fen(),day=Math.floor(Date.now()/86400000);
      const samples=['e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 O-O Nc6','e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 Nf3 Nd7'].map((line,i)=>{
        const g=new Chess(),moves=line.split(' ').map(san=>g.move(san).lan).join(' ');
        return {source:'opening-coach-fixture-'+i,side:'b',start,moves,day,result:'1-0',all:{n:6,score:80},blunders:1,opening:{n:6,score:i?80:60}};
      });
      localStorage.setItem(key,JSON.stringify([...samples,...JSON.parse(backup||'[]')]));
      return {key,backup};
    });
    await click(page.locator('#ask140'),'Ask coach');
    await click(modal,'Openings');
    await modal.getByText(/70% opening move accuracy over 12 decisions/).waitFor();
    await modal.getByRole('button',{name:'Practice Caro-Kann Defense as Black',exact:true}).click();
    await btn(edit,'Show answer').waitFor();
    await edit.getByText(/Develop the Caro-Kann bishop/i).first().waitFor();
    await click(edit,'‹ Lessons');
    // Start a disposable unfinished practice game. Cancel must retain it;
    // accept must enter the exact evidence-linked position as Black.
    await page.evaluate(()=>{window.practiceFen(new window.AcademyRules().fen());});
    const sparArena=page.locator('#arena');
    await sparArena.locator('#amode').selectOption('free');
    if(!await sparArena.locator('#moveEntry167').evaluate(e=>e.open))await sparArena.getByText('Type a move',{exact:true}).click();
    await sparArena.locator('#entryField167').fill('e4');
    await sparArena.locator('#entryField167').press('Enter');
    assert.equal(await sparArena.locator('#ahistory').textContent(),'1. e4');
    await page.evaluate(()=>page('coach'));
    await click(page.locator('#ask140'),'Ask coach');
    await click(modal,'Openings');
    await modal.getByRole('button',{name:'Spar after d4',exact:true}).waitFor();
    active=true;
    await click(modal,'Spar after d4');
    await modal.waitFor({state:'hidden'});
    assert.equal(await page.evaluate(()=>window.academyViews.parked.getElementById('ahistory').textContent),'1. e4');
    active=false;
    await click(page.locator('#ask140'),'Ask coach');
    await click(modal,'Openings');
    await click(modal,'Spar after d4');
    await click(modal,'Keep game');
    await modal.getByRole('button',{name:'Spar after d4',exact:true}).waitFor();
    assert.equal(await page.evaluate(()=>window.academyViews.parked.getElementById('ahistory').textContent),'1. e4');
    await click(modal,'Spar after d4');
    await click(modal,'Replace game');
    await sparArena.locator('#aboard [data-square="d4"]').waitFor();
    assert.equal(await sparArena.locator('#amode').inputValue(),'adaptive');
    assert.equal(await sparArena.locator('#aside').inputValue(),'b');
    assert.equal(await sparArena.locator('#apos option:checked').textContent(),'Opening reply practice');
    assert.equal(await sparArena.locator('#ahistory').textContent(),'');
    assert.equal(await sparArena.locator('#aboard [data-square="d4"]').getAttribute('aria-label'),'d4 White pawn');
    assert.equal(await page.evaluate(()=>!!window.inMatch),false);
    await fit('Adaptive opening reply');
    if(!await sparArena.locator('#moveEntry167').evaluate(e=>e.open))await sparArena.getByText('Type a move',{exact:true}).click();
    await sparArena.locator('#entryField167').fill('d5');
    await sparArena.locator('#entryField167').press('Enter');
    await sparArena.locator('#entryStatus167').getByText(/White played .+\. Black to move\./).waitFor({timeout:45000});
    assert.match(await sparArena.locator('#pace172').innerText(),/Skill (0|2|5|9|14)\/20/);
    await sparArena.locator('#amode').selectOption('free');
    await page.evaluate(({key,backup})=>{if(backup===null)localStorage.removeItem(key);else localStorage.setItem(key,backup)},memoryBackup);
    await page.evaluate(()=>page('coach'));
    await click(page.locator('#ask140'),'Ask coach');
    await click(modal,'Try Bc4 vs Bb5');
    const answer=modal.locator('.c14-answer').last();
    await answer.getByText(/2 · Bb5/).first().waitFor({timeout:65000});
    await click(modal,'Why the second?');
    await answer.getByText(/Bb5 · Your bishop/).first().waitFor({timeout:65000});await fit('Dialogue');
    await page.evaluate(()=>window.dispatchEvent(new Event('liveStart')));
    assert.equal(await modal.count(),0);
    await page.evaluate(()=>page('study'));
    await click(hub,'+ New study');
    await page.getByPlaceholder('Study name',{exact:true}).fill('Endgame lookup test');
    await page.locator('#new140 textarea').fill('7k/8/5KQ1/8/8/8/8/8 w - - 0 1');
    await click(hub,'Create study');
    await btn(edit,'Position explorer').waitFor();
    await click(edit,'Position explorer');
    await click(modal,'Check tablebase');
    await modal.getByText('Outcome for side to move: Win.',{exact:true}).waitFor();
    await fit('Endgame tablebase');
    await click(modal,'Start tablebase drill');
    await modal.getByText('Preserve the win.',{exact:true}).waitFor();
    const drill=modal.getByLabel('Tablebase practice move',{exact:true});
    const bad=await drill.locator('option').evaluateAll(opts=>opts.find(o=>o.value&&!o.textContent.endsWith('#')).value);
    await drill.selectOption(bad);
    await click(modal,'Play selected move');
    await modal.getByText('That move changes the outcome to Draw. Try again.',{exact:true}).waitFor();
    await drill.selectOption({label:'Qg7#'});
    await click(modal,'Play selected move');
    await modal.getByText('Drill completed: checkmate.',{exact:true}).waitFor();
    await click(modal,'Close');
    assert.deepEqual(errors,[]);
    for(const key of ['academy.js','puzzle-flow97.js','puzzle-log99.js']){
      const urls=moduleLoads170.filter(url=>url.pathname==='/'+key);
      assert.equal(urls.length,1,'Expected exactly one training module request for '+key+': '+urls.map(url=>url.href).join(', '));
    }
    console.log('PASS single training and puzzle module instances');
    await page.evaluate(async()=>{
      const {mountProfile124}=await import('./profiles124.js?v=170');
      const head=document.createElement('article');head.id='fixture200';
      document.body.prepend(head);
      const game={seconds:300,inc:0,white:true,rated:false,moves:['e2e4','c7c5'],result:'1-0',outcome:'W'};
      const recent=[game,{...game,seconds:60,result:'0-1',outcome:'L'}];
      mountProfile124(head,{games:2,wins:1,mates:0,recent},Promise.resolve(false),document.createElement('div'),null,0);
    });
    const preview=page.locator('#fixture200');
    await click(preview,'Explore moves & time controls');
    const explorer=preview.locator('.explore200');
    await explorer.getByRole('button',{name:/e4.*50% wins/}).click();
    await explorer.getByRole('button',{name:/c5.*50% wins/}).waitFor();
    await explorer.getByLabel('All clocks').selectOption('5 + 0');
    await explorer.getByRole('button',{name:/e4.*100% wins/}).waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS v200 contrast, coach comparison, opening and clock exploration');
    delayed264={key:'sample',family:'fm1',skill:'finish.mate',opens:new Date(Date.now()-60000).toISOString(),closes:new Date(Date.now()+600000).toISOString()};
    await page.evaluate(()=>window.page('coach'));
    const task=page.locator('#apply264');
    await click(task,'Try a new position');
    await task.locator('[data-cell="d1"]').click();
    await task.locator('[data-cell="d8"]').click();
    await task.getByText('Solved on the first try without help.').waitFor();
    await click(task,'See progress');
    await task.getByText('1 / 1',{exact:true}).waitFor();
    assert(requests264.some(x=>x.op==='review'&&x.args.side==='white'&&x.args.skill==='defend.mate'));
    assert.deepEqual(errors,[]);
    console.log('PASS confirmed review, delayed first try and skill progress');
    await page.evaluate(()=>window.page('importGame'));
    assert.equal(await page.locator('#keep264').isChecked(),false);
    await page.locator('#file66').setInputFiles({name:'two.pgn',mimeType:'application/x-chess-pgn',buffer:Buffer.from('[White "One"]\n[Black "Two"]\n\n1. e4 e5 *\n\n[White "Three"]\n[Black "Four"]\n\n1. f3 e5 2. g4 Qh4# 0-1')});
    await page.locator('#games264').selectOption('1');
    assert.match(await page.locator('#games264 option:checked').textContent(),/Three vs Four/);
    await click(page.locator('#paste66'),'Review and find turning points');
    assert.match(await page.locator('#error66').textContent(),/Choose White or Black/);
    await page.locator('#importSide79').selectOption('w');
    await click(page.locator('#paste66'),'Review and find turning points');
    await moment264.locator('[data-cell="g2"]').waitFor({timeout:90000});
    assert.equal(await page.locator('#reviewWorkspace').isVisible(),false);
    await click(moment264,'Full report');
    assert.equal(await page.locator('#reviewWorkspace').isVisible(),true);
    assert.deepEqual(errors,[]);
    console.log('PASS collection picker, side confirmation and immediate review exercise');
    await page.evaluate(()=>window.page('coach'));
    const mail265=page.locator('#coachMail265'),league=page.locator('#weeklyFive265');
    await mail265.locator('summary').first().click();
    await mail265.getByText(/Delivery is paused. No study/).waitFor();
    assert.equal(await mail265.locator('input:checked').count(),0);
    await mail265.locator('input[value="weekly"]').check();
    await click(mail265,'Save email preferences');
    await mail265.getByText('Preferences saved. Delivery is paused.',{exact:true}).waitFor();
    assert.deepEqual(topics265,['weekly']);
    await click(mail265,'Turn off all study emails');
    await mail265.getByText('All study emails are off.',{exact:true}).waitFor();
    assert.deepEqual(topics265,[]);
    await fit('Email controls');
    await league.locator('summary').click();
    await click(league,'Join weekly standings');
    await league.locator('[data-sq="d1"]').click();
    await league.locator('[data-sq="d8"]').click();
    await click(league,'Submit move');
    await league.getByText('Correct. One point earned.',{exact:true}).waitFor();
    await fit('Weekly Five');
    const shape265=await league.locator('.board265').boundingBox();
    assert(shape265.width>220&&Math.abs(shape265.height-shape265.width)<3,JSON.stringify(shape265));
    await click(league,'Withdraw from standings');
    await league.getByText(/Only you can see it|Your result stays private|Join before your first move/).waitFor();
    assert.equal(league265,false);
    await page.locator('#studyTest265 summary').waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS opt-in email settings, pause, unsubscribe, rank submission, withdrawal and coach studies');
    console.log('PASS width',w);
  }catch(e){
    console.error('Original failure', e);
    try {
    console.log('Page excerpt', (await page.locator('body').innerText()).slice(-1100));
    console.log('Loaded scripts',await page.evaluate(()=>Array.from(document.scripts,s=>s.src.split('/').pop()).slice(-8)));
    }catch(logError){console.error(logError)}
    throw e;
  }finally{if(!keepOpen)await context.close()}
}
if(require.main!==module)module.exports=check;
else (async()=>{const safari=process.env.ENGINE==='webkit';
const browser=safari?await webkit.launch():await chromium.launch({headless:true,channel:'chrome'});
try{
  await require('./chat-quick.cjs')(browser);
  if(process.env.LAYOUT201){
    await require('./public-search.cjs')(browser);
    for(const w of safari?[390,1280]:[320,768,1440])await check(browser,w);
  }else{
    const handoff={};
    for(const width of [1366,390,1366])await check(browser,width,false,handoff);
    console.log('PASS practice game PC to mobile to PC with independent stores');
    // Additional connected case. Intercept only transport and use the actual
    // client socket handler, move controls, revision read and board renderer.
    const linked={live:true,practice:new Map()};
    const first=await check(browser,1366,false,linked);
    const second=await check(browser,390,false,linked);
    try{
      const poll=page=>page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/academy_board280')&&
        r.request().method()==='POST'&&!!r.request().postDataJSON().previous&&!r.request().postDataJSON().ticket,{timeout:8000});
      await first.page.locator('#ahistory').filter({hasText:'e5'}).waitFor();
      for(const [writer,reader,san,sq,piece] of [
        [second,first,'Nf3','f3','White knight'],[first,second,'Nc6','c6','Black knight']
      ]){
        // Start immediately after the reader's periodic check. A healthy
        // connection polls every 2400 ms, so require an earlier refresh.
        await poll(reader.page);
        assert.equal(linked.practice.size,2);
        const t0=Date.now();
        await writer.page.locator('#entryField167').fill(san);
        await writer.page.locator('#entrySubmit167').click();
        await writer.page.locator('#ahistory').filter({hasText:san}).waitFor();
        await writer.page.locator('#arenaSave280').filter({hasText:/^Saved ·/}).waitFor();
        const next=poll(reader.page);
        linked.practice.get(reader.page).send(JSON.stringify({topic:'realtime:practice282-'+linked.row.id,
          event:'broadcast',payload:{event:'refresh',type:'broadcast',payload:{}}}));
        await next;
        const elapsed=Date.now()-t0;
        assert.ok(elapsed<2200,'Refresh must precede the next routine poll: '+elapsed);
        await reader.page.locator('#aboard [data-square="'+sq+'"][aria-label="'+sq+' '+piece+'"]').waitFor();
        await reader.page.locator('#ahistory').filter({hasText:san}).waitFor();
        console.log('SOCKET325',san,reader.page.viewportSize().width,elapsed);
      }
      assert.deepEqual(linked.row.board.moves,['e2e4','e7e5','g1f3','b8c6']);
      assert.deepEqual([...first.errors,...second.errors],[]);
      console.log('PASS practice refresh broadcasts on mobile and desktop');
    }finally{await first.context.close();await second.context.close()}
    // The socket is deliberately unavailable here. Both boards stay open.
    const live={live:true};
    const desktop=await check(browser,1366,false,live);
    const mobile=await check(browser,390,false,live);
    try{
      const sees=async(client,san)=>client.page.waitForFunction(s=>
        document.getElementById('ahistory')?.textContent.includes(s)&&
        document.getElementById('arenaSave280')?.textContent.startsWith('Synced'),san,{timeout:9000});
      const play=async(client,san)=>{
        await client.page.locator('#entryField167').fill(san);
        await client.page.locator('#entrySubmit167').click();
      };
      // Compare the actual accessible squares in both independent stores to
      // chess.js. A new history line alone cannot prove the board caught up.
      const {Chess}=await import('../assets/chess.mjs');
      const reference=new Chess();
      const names={k:'king',q:'queen',b:'bishop',n:'knight',r:'rook',p:'pawn'};
      const compareBoards=async san=>{
        reference.move(san);
        const expected=reference.board().flat().filter(Boolean).map(p=>
          p.square+' '+(p.color==='w'?'White ':'Black ')+names[p.type]).sort();
        for(const client of [desktop,mobile]){
          const cells=await client.page.locator('#aboard [data-square]').evaluateAll(ns=>
            ns.map(n=>[n.dataset.square,n.getAttribute('aria-label')]));
          assert.equal(cells.length,64);
          assert.equal(new Set(cells.map(([sq])=>sq)).size,64);
          for(const [sq,label] of cells){
            assert.match(sq,/^[a-h][1-8]$/);
            if(!reference.get(sq))assert.equal(label,sq+' empty');
          }
          assert.deepEqual(cells.map(([,label])=>label).filter(v=>/ (White|Black) /.test(v)).sort(),expected,
            'Rendered practice position after '+san+' at '+client.page.viewportSize().width);
        }
        assert.deepEqual(live.row.board.moves,reference.history({verbose:true}).map(m=>m.lan));
        console.log('SYNC325 both boards and saved moves',san,expected.length);
      };
      reference.move('e4');
      await sees(desktop,'e5');await compareBoards('e5');
      live.stall=mobile.page;
      await play(mobile,'Nf3');await sees(desktop,'Nf3');await compareBoards('Nf3');
      await play(desktop,'Nc6');await sees(mobile,'Nc6');await compareBoards('Nc6');
      assert.equal(live.stall,null);
      assert.deepEqual(live.row.board.moves,['e2e4','e7e5','g1f3','b8c6']);
      await mobile.context.setOffline(true);
      await play(desktop,'Bb5');
      await desktop.page.waitForFunction(()=>document.getElementById('arenaSave280')?.textContent.startsWith('Saved ·'));
      await mobile.context.setOffline(false);await sees(mobile,'Bb5');await compareBoards('Bb5');
      for(const [i,san] of ['a6','Bc4','d6','Nxe5','dxe5','Qh5','h6','Qxf7'].entries()){
        const from=i%2?desktop:mobile,to=i%2?mobile:desktop;
        await play(from,san);
        if(san!=='Qxf7')await sees(to,san);
        else await to.page.waitForFunction(()=>document.getElementById('astatus')?.textContent.includes('wins by checkmate'));
        await compareBoards(san);
      }
      assert.ok(reference.isCheckmate());
      assert.equal(live.row.board.finished,true);
      assert.equal(live.row.board.moves.length,13);
      assert.deepEqual([...desktop.errors,...mobile.errors],[]);
      console.log('PASS two open boards, both directions and reconnect without navigation');
      await desktop.page.evaluate(()=>{window.keep286=true;window.page('paths')});
      await mobile.page.evaluate(()=>{window.keep286=true;window.page('vision')});
      await mobile.page.locator('#vision').getByText('Personal best · 0',{exact:true}).waitFor();
      await desktop.page.evaluate(()=>localStorage.setItem('gm-vision78:'+window.academyLocalProfile+':w','17'));
      await mobile.page.locator('#vision').getByText('Personal best · 17',{exact:true}).waitFor({timeout:15000});
      await mobile.page.evaluate(()=>window.reward('climb204-a0'));
      await desktop.page.waitForFunction(()=>document.querySelector('#climb204 button.primary')?.textContent.startsWith('Continue'),null,{timeout:15000});
      const pc=desktop.page,phone=mobile.page;
      for(const client of [pc,phone]){
        const result=client.locator('#mateResult[open]');
        if(await result.isVisible()){
          await result.getByRole('button',{name:'View board',exact:true}).click();
          await result.waitFor({state:'hidden'});
        }
      }
      await phone.evaluate(()=>window.page('coach'));
      await pc.evaluate(()=>window.academyReview('1. f3 e5 2. g4 Qh4# 0-1','w'));
      const train=pc.locator('.tabs288').getByRole('button',{name:'Training',exact:true});
      await train.waitFor({timeout:90000});await train.click();
      const panel=pc.locator('.training288');
      const count=async n=>phone.locator('#weekCount289').filter({hasText:n+' / 7 complete'}).waitFor({timeout:15000});
      await count(0);
      await phone.locator('#weekWhy290').filter({hasText:'2 missed days'}).waitFor();
      await phone.locator('#weekSync289').filter({hasText:'Live'}).waitFor();
      await panel.getByText('Mark day complete',{exact:true}).click();
      await count(1);
      assert.equal(live.weeks.size,1);
      await phone.locator('#weekToggle289').click();
      await panel.getByText('Mark day complete',{exact:true}).waitFor();
      await count(0);
      await mobile.context.setOffline(true);
      await phone.waitForFunction(()=>!navigator.onLine);
      await phone.locator('#weekDays289 button').last().click();
      await phone.locator('#weekToggle289').click();
      await count(1);
      await panel.getByText('Mark day complete',{exact:true}).click();
      await pc.waitForFunction(()=>document.querySelector('.training288').innerText.includes('Synced'));
      await mobile.context.setOffline(false);
      await count(2);
      await panel.getByText(/2 \/ 7 complete/).waitFor({timeout:15000});
      assert.deepEqual([...live.weeks.values()][0].done,[true,false,false,false,false,false,true]);
      await pc.evaluate(()=>window.page('coach'));
      await pc.locator('#weekCount289').filter({hasText:'2 / 7 complete'}).waitFor();
      const saved=[...live.weeks.values()][0].finished[0];
      assert.match(saved,/3-minute catch-up/);
      for(const client of [phone,pc]){
        const why=client.locator('#weekWhy290');
        await why.filter({hasText:'1 missed day'}).waitFor();
        const next=client.locator('#weekNext290');
        if(await next.isVisible())await next.click();
        const task=client.locator('#weekTask289');
        await task.filter({hasText:'Day 2 ·'}).waitFor();
        const old=await client.evaluate(()=>{
          const owner=window.academyLocalProfile,key='gm84:'+owner+':coach254',prior=localStorage.getItem(key);
          localStorage.setItem(key,JSON.stringify({games:['a','b'].map((id,i)=>({id,at:Date.now()-i,themes:['Knight fork']}))}));
          window.dispatchEvent(new CustomEvent('coachRestored254',{detail:owner}));
          return prior;
        });
        await task.filter({hasText:'Knight fork'}).waitFor();
        assert.match(await why.innerText(),/2 of 2/);
        assert.ok(await client.locator('#reviewWeek289').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
        await client.locator('#weekDays289 button').first().click();
        assert.equal(await task.textContent(),'Day 1 · '+saved);
        await client.evaluate(old=>{
          const owner=window.academyLocalProfile,key='gm84:'+owner+':coach254';
          if(old===null)localStorage.removeItem(key);else localStorage.setItem(key,old);
          window.dispatchEvent(new CustomEvent('coachRestored254',{detail:owner}));
        },old);
      }
      console.log('PASS adaptive week on mobile and PC, missed days, recurring game themes and completed snapshots');
      console.log('PASS account review week PC to phone, undo, offline merge and My Coach');
      for(const device of [desktop,mobile]){
        assert.equal(await device.page.evaluate(()=>window.keep286),true);
        assert.deepEqual(device.errors,[]);
      }
      assert.ok(live.profile.payload['gm-study'].wins['climb204-a0']);
      assert.equal(live.profile.payload.training85.visionWhite,17);
      console.log('PASS two live profiles, Vision and Academy Climb, without navigation or reload');
    }finally{await desktop.context.close();await mobile.context.close()}
    await require('./public263.cjs')(browser);
    await check(browser,safari?430:390,true);
    for(const w of safari?[430]:[390,1440,768])await check(browser,w);
  }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
