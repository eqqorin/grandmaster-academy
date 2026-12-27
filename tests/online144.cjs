// Two real browser clients against the disposable chess-rules/clock database.
// Every remote host is intercepted. No production sign-in or match traffic.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {spawn}=require('node:child_process'),{createInterface}=require('node:readline');
const {chromium}=require('playwright');
const base=path.resolve(__dirname,'..');
const mime={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',wasm:'application/wasm',woff2:'font/woff2',svg:'image/svg+xml',png:'image/png',webp:'image/webp',json:'application/json'};
const server=http.createServer((req,res)=>{
  let file=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(file.endsWith('/'))file+='index.html';
  const full=path.resolve(base,'.'+file);
  if(!full.startsWith(base+path.sep)||req.method!=='GET'){res.writeHead(403).end();return}
  fs.readFile(full,(err,body)=>{if(err){res.writeHead(404).end();return}res.writeHead(200,{'Content-Type':mime[path.extname(full).slice(1)]||'application/octet-stream','Cache-Control':'no-store'});res.end(body)});
});
const child=spawn(process.execPath,['tests/clocks.mjs','--browser'],{cwd:base,stdio:['pipe','pipe','inherit']});
let queue=[],readyResolve,readyReject;
const ready=new Promise((res,rej)=>{readyResolve=res;readyReject=rej});
createInterface({input:child.stdout}).on('line',line=>{
  if(line==='ready'){readyResolve();return}
  const waiter=queue.shift();if(!waiter)return;
  try{waiter.resolve(JSON.parse(line))}catch(e){waiter.reject(e)}
});
child.on('exit',()=>{readyReject(Error('Rules database exited'));queue.splice(0).forEach(x=>x.reject(Error('Rules database exited')))});
function rpc(who,fields){
  return new Promise((resolve,reject)=>{queue.push({resolve,reject});child.stdin.write(JSON.stringify({...fields,who})+'\n')});
}
async function main(){
  const stress=process.env.ACADEMY_SLOW_MATCH==='1';
  await ready;await new Promise(res=>server.listen(0,'127.0.0.1',res));
  const origin='http://127.0.0.1:'+server.address().port;
  const first=await rpc(0,{op:'queue',rated:true,seconds:180,inc:2});
  const paired=await rpc(1,{op:'queue',rated:true,seconds:180,inc:2});
  assert.equal(paired.id,first.id);assert(!paired.waiting);
  const white=paired.side==='w'?1:0,black=1-white;
  const browser=await chromium.launch({channel:'chrome',headless:true});
  const errors=[],writes=[],pages=new Map(),readCounts=new Map();
  let loseAck=false,holdReads=false,releaseReads,readGate;
  let loseQueueFor=null;
  const queueWrites=[];
  // Keep chat transport in memory. Exercise both real chat clients and their polls.
  const rooms=new Map();
  function chat(who,{id,task,topic,body,nonce}){
    if(!rooms.has(id))rooms.set(id,{items:[]});
    const room=rooms.get(id);
    if(topic==='age13_265'){
      if(task==='chat_ask')room.sender=who;
      if(task==='chat_accept'&&room.sender===1-who)room.open=true;
      if(task==='chat_send'&&room.open&&nonce)
        room.items.push({who,body,nonce,sent:new Date().toISOString()});
    }
    const state=room.open?'open':room.sender==null?'off':room.sender===who?'pending':'invited';
    return {state,items:room.items.map(line=>({...line,mine:line.who===who}))};
  }
  try{
    async function player(who,transfer=false,match=paired){
      const ownSide=who===1?match.side:(match.side==='w'?'b':'w');
      const touch=transfer?who!==black:who===black;
      const ctx=await browser.newContext({viewport:touch?{width:390,height:844}:{width:1365,height:850},hasTouch:touch,reducedMotion:'reduce',serviceWorkers:'block'});
      const user={id:'00000000-0000-4000-8000-00000000014'+who,email:'player'+who+'@fixture.invalid',email_confirmed_at:new Date().toISOString()};
      await ctx.addInitScript(user=>{
        localStorage.setItem('gm-board-reader152','1');
        sessionStorage.setItem('gm-auth-tab-v1',JSON.stringify({access_token:'two-client-fixture-'+user.id,refresh_token:'fixture',expires_at:Math.floor(Date.now()/1000)+3600,user}));
      },user);
      await ctx.routeWebSocket(/.*/,ws=>ws.close());
      const onlineLoads=[];
      const staff={enabled:false};
      await ctx.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url());
        if(url.origin===origin&&url.pathname==='/online.js')onlineLoads.push(url.search);
        if(url.origin===origin)return route.continue();
        const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS,PATCH'};
        const send=(json,status=200)=>route.fulfill({json,status,headers});
        if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
        if(!url.hostname.endsWith('.supabase.co'))return route.abort();
        if(url.pathname.endsWith('/academy_chat113') && req.method()==='POST' && req.postDataJSON().op==='person'){
          const {handle}=req.postDataJSON().payload;
          return send({handle,rating:handle===paired.white?1521:1498,status:'playing',region:'US',
            verified_fide_title:handle===paired.white?'FM':null,title:'GM'});
        }
        if(url.pathname.endsWith('/academy_admin_summary'))return send(staff.enabled?{
          role:'admin',online:2,members:2,playing:0,waiting:0,newAccounts:0,synced:0,accounts:2,profiles:2,saved:0,
          results:{today:1,total:1,rated:1,draws:0,mates:1,timeouts:0}
        }:null);
        if(url.pathname==='/auth/v1/user')return send(user);
        if(url.pathname.endsWith('academy_membership'))return send({verified:true,handle:'Player'+who});
        if(url.pathname.includes('/functions/v1/academy-public')&&req.method()==='POST'){
          const body=req.postDataJSON();
          if(body.op==='contact'&&body.task?.startsWith('chat_'))return send(chat(who,body));
          if(['lobby','read','move','offer','accept','decline','resign','cancel','rematch','queue'].includes(body.op)){
            if(body.op==='read'&&who===white&&holdReads)await readGate;
            if(stress&&!transfer)await new Promise(resolve=>setTimeout(resolve,300));
            const reply=await rpc(who,body);
            if(stress&&!transfer)await new Promise(resolve=>setTimeout(resolve,300));
            if(body.op==="read"&&!reply.error)readCounts.set(who,(readCounts.get(who)||0)+1);
            if(body.op==='queue'){
              queueWrites.push({who,reply});
              if(who===loseQueueFor&&!reply.error){loseQueueFor=null;return route.abort('failed');}
            }
            if(body.op==='move'){
              writes.push({who,body,reply});
              console.log('Fixture move',who,body.version,body.move,reply.error||'ok');
              if(who===white&&loseAck&&!reply.error){
                loseAck=false;holdReads=true;readGate=new Promise(resolve=>releaseReads=resolve);
                // The DB committed the move, but the transport lost its acknowledgement.
                return route.abort('failed');
              }
            }
            return send(reply,reply.error?400:200);
          }
        }
        return send([]);
      });
      const page=await ctx.newPage();page.setDefaultTimeout(18000);page.on('pageerror',e=>{errors.push(e.message);console.log('page error',e.stack)});
      const started=Date.now();
      const throttle=async()=>{
        const session=await ctx.newCDPSession(page);
        await session.send('Emulation.setCPUThrottlingRate',{rate:4});
        await session.send('Network.enable');
        await session.send('Network.emulateNetworkConditions',{
          offline:false,latency:180,downloadThroughput:187500,uploadThroughput:62500
        });
      }
      const url=origin+'/?go=online';await page.goto(transfer?origin+'/':url);
      if(transfer){
        await page.locator('#start78').filter({hasText:'Return to Game'}).click();
      }
      await page.locator('#liveBoard [data-square=e2]').waitFor({state:'visible'});
      await page.locator('#liveBoard [tabindex="0"]').waitFor({state:'visible'});
      assert.equal(await page.locator('#liveBoard [tabindex="0"]').count(),1);
      assert.deepEqual(onlineLoads,['?v=125'],'one shared live client per tab');
      assert.equal(await page.evaluate(()=>window.academySound.pack()),'Academy Hall');
    console.log("Board ready ms",Date.now()-started,{touch,transfer,stress});
    if(stress&&touch&&!transfer)await throttle();
    const layout=await page.evaluate(()=>{
        const b=document.querySelector('#liveBoard').getBoundingClientRect();
        const p=document.querySelector('.matchDesk191').getBoundingClientRect();
        return {square:Math.abs(b.width-b.height)<2,board:b.toJSON(),panel:p.toJSON(),width:innerWidth,scroll:document.documentElement.scrollWidth};
      });
      assert.ok(layout.square&&layout.scroll<=layout.width+2,'Match board or page overflows');
      if(touch)assert.ok(layout.panel.top>=layout.board.bottom-2,'Touch controls overlap board');
      else assert.ok(layout.panel.left>=layout.board.right-2,'Match room overlaps board');
      await page.locator('#opName .signal301[data-state="playing"]').waitFor();
      for(const [seat,side] of [['myName',ownSide],['opName',ownSide==='w'?'b':'w']]){
        const id=page.locator('#'+seat+'[data-side="'+side+'"]');
        await id.locator('.flag80').waitFor();
        assert.equal(await id.locator('.name301').textContent(),match[side==='w'?'white':'black']);
        assert.equal(await id.locator('.elo301').textContent(),match[side==='w'?'white':'black']===paired.white?'1521':'1498');
        assert.deepEqual(await id.locator('.badge301').allTextContents(),match[side==='w'?'white':'black']===paired.white?['FM']:[]);
        assert.ok(await id.locator('.face113').isVisible());
        assert.ok(await id.evaluate(n=>{
          const rect=n.getBoundingClientRect(),clock=n.parentElement.querySelector('output').getBoundingClientRect();
          return rect.left>=0 && clock.right<=innerWidth+1 && (rect.bottom<=clock.top+1 || rect.right<=clock.left+1);
        }),'Player identity overlaps its clock');
      }
      console.log('PASS identities, colors, flags, verified badge, presence and clock layout',touch?'touch':'desktop');
      fs.mkdirSync('test-artifacts',{recursive:true});
      await page.screenshot({path:'test-artifacts/match-desk-'+(touch?'mobile':'desktop')+'.png',fullPage:true,animations:'disabled'});
      if(transfer)return {ctx,page,url,touch,staff};
      pages.set(who,{ctx,page,url,touch,staff});return pages.get(who);
    }
    const w=await player(white),b=await player(black);
    // Both actual live clients must suspend the practice helper, including
    // on reload, with no queued engine or notation suggestion.
    async function assertSuspended171(client){
      await client.page.waitForFunction(()=>!document.getElementById('arena') && window.academyViews.parked.getElementById('arena').inert);
      const flags=await client.page.evaluate(()=>{
        const el=id=>window.academyViews.parked.getElementById(id);
        return [window.inMatch,el('analyze').disabled,el('startSim').disabled,el('learnPanel').hidden,
          el('entryField167').readOnly,el('entrySubmit167').disabled,el('entryField167').value,
          el('learnTip').textContent,el('responses').childElementCount,el('aboard').querySelectorAll('.coachSquare').length];
      });
      assert.deepEqual(flags,[true,true,true,true,true,true,'','',0,0]);
    }
    await Promise.all([assertSuspended171(w),assertSuspended171(b)]);
    const reader=w.page.locator('#liveBoard + .board-reader152');
    await reader.getByText('Accessible board controls',{exact:true}).click();
    await reader.getByRole('button',{name:'Read position',exact:true}).click();
    await reader.getByText(/White: king e1; queen d1/).waitFor();
    const squareInput=reader.getByLabel('Board square, for example e4',{exact:true});
    await squareInput.fill('e2');
    await reader.getByRole('button',{name:'Focus square',exact:true}).click();
    assert.equal(await w.page.evaluate(()=>document.activeElement.dataset.square),'e2');
    assert.equal(writes.length,0);
    await reader.getByRole('button',{name:'Read position',exact:true}).click();

    const square=(client,s)=>client.page.locator('#liveBoard [data-square="'+s+'"]');
    async function move(client,uci){for(const s of [uci.slice(0,2),uci.slice(2)]){const c=square(client,s);if(client.touch)await c.tap();else await c.click()}}
    async function notation(client,san){await client.page.waitForFunction(s=>document.getElementById('liveMoves').textContent.includes(s),san)}
    // Black's premove is stored locally, not sent to the server before White moves.
    await move(b,'e7e5');assert.equal(writes.length,0);
    // White makes the first move entirely with keyboard navigation; lose its acknowledgement after commit.
    loseAck=true;
    await square(w,'e2').focus();await w.page.keyboard.press('Enter');await w.page.keyboard.press('ArrowUp');await w.page.keyboard.press('ArrowUp');
    assert.equal(await w.page.evaluate(()=>document.activeElement.dataset.square),'e4');await w.page.keyboard.press('Enter');
    await w.page.waitForFunction(()=>document.getElementById('matchConnection146').dataset.state==='recovering');
    assert.equal(await w.page.locator('#liveBoard').getAttribute('aria-disabled'),'true');
    assert.match(await w.page.locator('#netState').innerText(),/Move not confirmed/);
    await reader.getByText('Position changed. Read the board again.',{exact:true}).waitFor();
    await reader.getByRole('button',{name:'Read position',exact:true}).click();
    await reader.getByText('Position reading is unavailable for this board.',{exact:true}).waitFor();
    await reader.getByText('Accessible board controls',{exact:true}).click();
    // Even keyboard activation of the stale board cannot send a second move.
    await square(w,'d2').focus();await w.page.keyboard.press('Enter');await square(w,'d4').focus();await w.page.keyboard.press('Enter');
    assert.equal(writes.filter(x=>x.who===white).length,1);
    holdReads=false;releaseReads();
    await notation(w,'e4');await notation(b,'e5');await notation(w,'e5');await assertSuspended171(w);
    await w.page.waitForFunction(()=>document.getElementById('matchConnection146').dataset.state==='polling');
    assert.equal(await w.page.locator('#liveBoard').getAttribute('aria-disabled'),'false');
    assert.equal(writes.length,2);assert.deepEqual(writes.map(x=>x.body.move),['e2e4','e7e5']);
    const stale=await rpc(white,writes[0].body);assert.match(stale.error,/Stale/i);
    // Reload both clients after confirmed moves; the server remains authoritative.
    await w.page.reload();await w.page.locator('#liveBoard [data-square=e4]').waitFor();await notation(w,'e5');await assertSuspended171(w);
    assert.equal(await square(w,'e4').getAttribute('data-piece-signature'),'wp');
    assert.equal(await square(w,'e5').getAttribute('data-piece-signature'),'bp');
    // Browser offline-to-online transition also requires a fresh snapshot.
    await w.ctx.setOffline(true);
    await w.page.waitForFunction(()=>document.getElementById('matchConnection146').dataset.state==='offline');
    assert.equal(await w.page.locator('#liveBoard').getAttribute('aria-disabled'),'true');
    await square(w,'d2').focus();await w.page.keyboard.press('Enter');await square(w,'d4').focus();await w.page.keyboard.press('Enter');
    assert.equal(writes.length,2);
    await w.ctx.setOffline(false);
    await w.page.waitForFunction(()=>document.getElementById('matchConnection146').dataset.state==='polling'&&document.getElementById('liveBoard').getAttribute('aria-disabled')==='false');
    if(stress){
    console.log('PASS offline recovery with 600ms added RPC delay');
    for(const [width,height] of [[768,1024],[1024,768],[390,844]]){
      await b.page.setViewportSize({width,height});
      await b.page.waitForFunction(()=>{
        const board=document.querySelector('#liveBoard').getBoundingClientRect();
        const panel=document.querySelector('.matchDesk191').getBoundingClientRect();
        return board.width>250 && Math.abs(board.width-board.height)<2 &&
          board.left>=-1 && board.right<=innerWidth+1 &&
          document.documentElement.scrollWidth<=innerWidth+2 &&
          (panel.top>=board.bottom-2 || panel.left>=board.right-2);
      });
      await notation(b,'e5');
      console.log('PASS resize',width,height);
    }
    await b.page.setViewportSize({width:768,height:1024});
    }
    const tail=[[w,b,'d1h5','Qh5'],[b,w,'b8c6','Nc6'],[w,b,'f1c4','Bc4'],[b,w,'g8f6','Nf6'],[w,b,'h5f7','Qxf7#']];
    for(const [actor,other,uci,san] of tail){
      await move(actor,uci);await notation(actor,san);await notation(other,san);
      if(uci!=='h5f7')for(const client of [actor,other]){
        const clock=client===actor?'opTime':'myTime';
        await client.page.waitForFunction(id=>document.getElementById(id).classList.contains('running') &&
          document.querySelectorAll('#boardPanel .playerStrip output.running').length===1,clock);
      }
      if(uci==='d1h5')await w.page.waitForFunction(()=>/Last move [0-9]+ ms/.test(document.getElementById('connectionDetail146').textContent));
    }
    assert.equal(await b.page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
    const final=await rpc(white,{op:'read',id:paired.id});
    assert.equal(final.result,'1-0');assert.equal(writes.length,7);
    for(const client of [w,b]){
      await client.page.locator('#mateResult[open]').waitFor();
      assert.equal(await client.page.locator('#mateHeading').innerText(),client===w?'You won!':'You lost');
      assert.match(await client.page.locator('#mateReason').innerText(),/Checkmate/i);
      await client.page.locator('#match output.running').waitFor({state:'detached'});
      const card=client.page.locator('#mateResult');
      assert.equal(await card.locator('.finishPlayers .won').count(),1);
      assert.equal(await card.locator('.finishGold').count(),0);
      assert.ok(await card.getByRole('button',{name:'Rematch',exact:true}).isVisible());
      assert.ok(await card.getByRole('button',{name:'View analysis',exact:true}).isVisible());
      assert.ok(await card.getByRole('button',{name:'Close',exact:true}).isVisible());
      await card.getByRole('button',{name:'Share result',exact:true}).waitFor();
      await card.locator('.finishMoments button').filter({hasText:'Checkmate'}).waitFor({timeout:45000});
      assert.equal(await card.locator('.finishPlayers span').filter({hasText:/%/}).count(),2);
      assert.ok(await card.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
      const staffUI=client.page.locator('#adminPanel,#ticketInbox,#broadcast118,#fair126,#admin115');
      assert.equal(await staffUI.count(),0);
      client.staff.enabled=true;
      await client.page.evaluate(()=>window.page('account'));
      await client.page.waitForSelector('#adminPanel:not([hidden])',{state:'attached'});
      // All five authorized controls exist, but closed dialogs are not live DOM.
      assert.equal(await staffUI.count(),3);
      assert.equal(await client.page.locator('#adminPanel,#ticketInbox,#broadcast118').count(),3);
      assert.equal(await client.page.locator('#fair126,#admin115').count(),0);
      assert.equal(await client.page.evaluate(()=>academyViews.parked.querySelectorAll('dialog#fair126,dialog#admin115').length),2);
      await client.page.evaluate(()=>academyViews.getElementById('admin115').showModal());
      await client.page.locator('#admin115[open]').waitFor({state:'attached'});
      await client.page.evaluate(()=>document.getElementById('admin115').close());
      await client.page.locator('#admin115').waitFor({state:'detached'});
      const metrics=await client.page.evaluate(()=>{
        const root=document.getElementById('metrics196');
        const box=document.getElementById('server130'),panel=document.getElementById('adminPanel');
        const open=panel.open,hidden=panel.hidden,prior=box.open;
        panel.hidden=false;panel.open=box.open=true;box.dispatchEvent(new Event('toggle'));
        const data=[...root.children].map(el=>el.innerText||el.textContent);
        panel.hidden=hidden;panel.open=open;box.open=prior;box.dispatchEvent(new Event('toggle'));
        return data;
      });
      client.staff.enabled=false;
      await client.page.evaluate(()=>document.getElementById('adminRefresh').click());
      await client.page.waitForSelector('#adminPanel',{state:'detached'});
      assert.equal(await staffUI.count(),0);
      assert.equal(await client.page.evaluate(()=>academyViews.parked.querySelectorAll('#adminPanel,#ticketInbox,#broadcast118,#admin115,#fair126').length),0);
      console.log('Metrics196',client.touch?'touch':'desktop',JSON.stringify(metrics));
      assert.equal(metrics.length,8);assert.match(metrics[0],/ms/);assert.match(metrics[2],/ms/);
      await client.page.evaluate(()=>window.page('online'));
      await client.page.waitForSelector('#match',{state:'attached'});
      assert.equal(await client.page.locator('#match output.running').count(),0);
      const state=await client.page.evaluate(()=>window.inMatch);assert.equal(state,false);
    }
    // A completed match cannot reclaim the screen. A direct account link
    // opens Account first, but reloading it should land at Home.
    for(const {page,touch} of [w,b]){
      await page.goto(origin+'/?account=1');
      // This client keeps 4x CPU and 1.5 Mbps throttling across two cold
      // full Academy downloads. Keep live board and move deadlines separate.
      const coldPage={state:'visible',timeout:stress&&touch?90000:18000};
      await page.locator('#account [data-go="online"]').waitFor(coldPage);
      await page.reload();
      await page.locator('#home #start78').waitFor(coldPage);
      await page.waitForFunction(()=>!!window.academyHome84,null,{timeout:coldPage.timeout});
      assert.equal(page.url(),origin+'/');
      assert.ok(await page.locator('#home').isVisible());
      assert.equal(await page.locator('#liveBoard:visible').count(),0);
      console.log('PASS postgame account refresh to Home',touch?'touch':'desktop');
    }
    // Start an unrated game through the same authoritative rules. Reloading the
    // same two accounts must restore the new match without a stale result.
    const ratingsBefore=await Promise.all([rpc(0,{op:'lobby'}),rpc(1,{op:'lobby'})]);
    const casualFirst=await rpc(0,{op:'queue',rated:false,seconds:180,inc:2});
    const casualPair=await rpc(1,{op:'queue',rated:false,seconds:180,inc:2});
    assert.equal(casualFirst.id,casualPair.id);assert.equal(casualPair.rated,false);assert.equal(casualPair.waiting,false);
    for(const who of [0,1])assert.equal((await rpc(who,{op:'lobby'})).active,casualPair.id);
    const cw=pages.get(casualPair.side==='w'?1:0),cb=pages.get(casualPair.side==='w'?0:1);
    for(const client of [cw,cb]){
      // Use the explicit Online Play entry point rather than reloading a postgame route.
      await client.page.goto(client.url);
      try{await client.page.locator('#liveBoard [data-square=a2][data-piece-signature=wp]').waitFor({state:'visible'});}
      catch(e){console.log('Resume evidence',await client.page.evaluate(()=>({url:location.href,match:document.getElementById('match')?.hidden,net:document.getElementById('netState')?.textContent,lobby:document.getElementById('lobby')?.hidden,a2:document.querySelector('#liveBoard [data-square=a2]')?.dataset.pieceSignature,inMatch:window.inMatch})));throw e;}
      await client.page.locator('#gameActions').getByRole('button',{name:'Offer draw',exact:true}).waitFor();
    }
    for (const {page} of [cw,cb]) {
      const bar=page.locator('#gameActions .matchBar');
      assert.deepEqual(await bar.locator('button').allTextContents(),['Resign','Offer draw','Rematch','Settings']);
      assert.ok(await bar.getByText('Rematch',{exact:true}).isDisabled());
      assert.ok(await bar.locator('button').evaluateAll(nodes=>nodes.every(node=>{
        const box=node.getBoundingClientRect();
        const label=document.createRange();
        label.selectNodeContents(node);
        return label.getClientRects().length===1 && box.width>=44 && box.height>=44 && box.left>=0 && box.right<=innerWidth &&
          node.scrollWidth<=node.clientWidth && node.scrollHeight<=node.clientHeight;
      })), 'Match labels stay on one line, fit the viewport and meet touch size');
      await bar.getByText('Settings',{exact:true}).click();
      await page.locator('#appearance233[open] [aria-label="Close"]').click();
      page.once('dialog',dialog=>dialog.dismiss());
      await bar.getByText('Resign',{exact:true}).click();
      assert.ok(await page.evaluate(()=>window.inMatch));
    }
    // A fallback read must not destroy a focused button or lose an Enter.
    const desktop=pages.get(white),other=pages.get(black);
    const actions=client=>client.page.locator('#gameActions');
    for(const client of [desktop,other]){
      const board=await client.page.locator('#liveBoard').boundingBox();
      const viewport=client.page.viewportSize();
      assert.ok(board && board.x>=-1 && board.x+board.width<=viewport.width+1 && Math.abs(board.width-board.height)<2,JSON.stringify(board));
    }
    // The phone's fitted view keeps the board and controls in the viewport.
    const fit=other.page.locator('#fit203');
    const expand=await other.page.locator('#match[data-fit203]').count();
    if(expand)await fit.click();
    await desktop.page.locator('#chatSummary').click();
    await desktop.page.getByRole('button',{name:'Request chat',exact:true}).click();
    await other.page.locator('#chatSummary').click();
    await other.page.getByRole('button',{name:'Accept chat',exact:true}).click();
    await other.page.locator('#chatText').fill('Good luck!');
    await other.page.locator('#chatCompose button').first().click();
    await desktop.page.locator('#chatLog .theirLine').getByText('Good luck!',{exact:true}).waitFor();
    assert.equal(rooms.get(casualPair.id).items.length,1);
    for(const client of [desktop,other])await client.page.locator('#chatSummary').click();
    if(expand)await fit.click();
    console.log('PASS active clock on both seats, checkmate outcomes, board proportions and chat delivery.');
    const offer=actions(desktop).getByRole('button',{name:'Offer draw',exact:true});
    await offer.focus();
    const startReads=readCounts.get(white)||0,until=Date.now()+12000;
    while((readCounts.get(white)||0)<startReads+2 && Date.now()<until)
      await new Promise(resolve=>setTimeout(resolve,35));
    assert.ok((readCounts.get(white)||0)>=startReads+2,'Observed at least two fresh fallback reads');
    assert.equal(await desktop.page.evaluate(()=>document.activeElement?.textContent),'Offer draw');
    await desktop.page.keyboard.press('Enter');
    await actions(other).getByRole('button',{name:'Decline draw',exact:true}).click();
    await offer.waitFor();
    // Play a legal underpromotion, cancel the picker once, then use the
    // knight option. Both clients independently observe the confirmed piece.
    const advance=[[cw,cb,'a2a4','a4'],[cb,cw,'h7h5','h5'],[cw,cb,'a4a5','a5'],[cb,cw,'h5h4','h4'],
      [cw,cb,'a5a6','a6'],[cb,cw,'h4h3','h3'],[cw,cb,'a6b7','axb7'],[cb,cw,'h3g2','hxg2']];
    for(const [actor,otherClient,uci,san] of advance){
      if(uci==='a4a5'||uci==='h5h4'){
        const who=actor===desktop?white:black;
        const fresh=await player(who,true,casualPair);
        assert.notEqual(fresh.touch,actor.touch);
        await notation(fresh,'h5');
        const n=writes.length;
        await move(fresh,uci);await notation(fresh,san);
        await notation(actor,san);await notation(otherClient,san);
        assert.equal(writes.length,n+1);
        assert.equal((await rpc(who,{op:'lobby'})).active,casualPair.id);
        // Reproduce entering a running game from the account deep link.
        // Keep the existing Home handoff above as a separate control.
        const page=fresh.page;
        await page.goto(origin+'/?account=1');
        const play=page.locator('#account [data-go="online"]');
        await play.waitFor({state:'visible'});
        assert.equal(new URL(page.url()).search,'?account=1');
        await play.click();
        await notation(fresh,san);
        const squares=()=>page.locator('#liveBoard [data-square]').evaluateAll(ns=>
          ns.map(n=>[n.dataset.square,n.getAttribute('data-piece-signature')]));
        const prior=await squares();
        assert.equal(prior.length,64);
        assert.equal(page.url(),origin+'/');
        await page.reload();
        await page.locator('#liveBoard [data-square=e4]').waitFor({state:'visible'});
        await notation(fresh,san);
        assert.deepEqual(await squares(),prior);
        assert.equal(await page.locator('#myName').getAttribute('data-side'),actor===cw?'w':'b');
        assert.equal(await page.evaluate(()=>window.inMatch),true);
        assert.equal(writes.length,n+1);
        console.log('PASS account to active match refresh',fresh.touch?'touch':'desktop');
        // iOS can recreate a standalone app at start_url in a new tab.
        // The new page shares sign-in but has no previous match marker.
        const cold=await fresh.ctx.newPage();
        await cold.addInitScript(()=>{
          Object.defineProperty(navigator,'standalone',{value:true,configurable:true});
          window.hadLiveMarker=Object.keys(sessionStorage).some(k=>k.startsWith('gm-live84:'));
        });
        await cold.goto(origin+'/');
        assert.equal(await cold.evaluate(()=>window.hadLiveMarker),false);
        await cold.locator('#liveBoard [data-square=e4]').waitFor({state:'visible'});
        await notation({page:cold},san);
        assert.deepEqual(await cold.locator('#liveBoard [data-square]').evaluateAll(ns=>
          ns.map(n=>[n.dataset.square,n.getAttribute('data-piece-signature')])),prior);
        assert.equal(await cold.locator('#myName').getAttribute('data-side'),actor===cw?'w':'b');
        assert.equal(await cold.evaluate(()=>window.inMatch),true);
        await cold.close();
        await page.evaluate(()=>{
          for(const k of Object.keys(sessionStorage))if(k.startsWith('gm-live84:'))sessionStorage.removeItem(k);
        });
        await page.reload();
        await page.locator('#liveBoard [data-square=e4]').waitFor({state:'visible'});
        await notation(fresh,san);
        assert.deepEqual(await squares(),prior);
        assert.equal(writes.length,n+1);
        console.log('PASS standalone cold launch and markerless reload',fresh.touch?'touch':'desktop');
        await fresh.ctx.close();
        console.log('PASS live handoff',fresh.touch?'desktop to touch':'touch to desktop');
        continue;
      }
      await move(actor,uci);await notation(actor,san);await notation(otherClient,san);
    }
    await move(cw,'b7a8');
    const promote=cw.page.locator('#upgrade');
    await promote.getByRole('button',{name:'Promote to knight',exact:true}).waitFor();
    assert.equal(await cw.page.evaluate(()=>document.activeElement?.textContent),'Promote to queen');
    await cw.page.keyboard.press('Escape');
    assert.equal(await promote.locator('button').count(),0);
    assert.equal(await cw.page.evaluate(()=>document.activeElement?.dataset.square),'a8');
    await move(cw,'b7a8');
    await promote.getByRole('button',{name:'Promote to knight',exact:true}).click();
    for(const client of [cw,cb]){
      await notation(client,'bxa8=N');
      assert.equal(await square(client,'a8').getAttribute('data-piece-signature'),'wn');
    }
    // Keep White's manual underpromotion coverage. Black now opts in for
    // this match only and both seats must see a single confirmed queen.
    await cb.page.locator('#matchHeadMH button[aria-label="Match settings"]').click();
    const auto=cb.page.locator('#mhMenu [data-queen]');
    assert.equal(await auto.isChecked(),false);
    await auto.check();
    await cb.page.keyboard.press('Escape');
    await cb.page.locator('#mhMenu').waitFor({state:'hidden'});
    const beforeQueen=writes.length;
    await move(cb,'g2h1');
    for(const client of [cw,cb]){
      await notation(client,'gxh1=Q');
      assert.equal(await square(client,'h1').getAttribute('data-piece-signature'),'bq');
    }
    assert.equal(writes.length,beforeQueen+1);
    assert.equal(writes.at(-1).body.move,'g2h1q');
    assert.equal(await cb.page.locator('#upgrade button').count(),0);
    await actions(cw).getByRole('button',{name:'Offer draw',exact:true}).click();
    await actions(cb).getByRole('button',{name:'Accept draw',exact:true}).click();
    for(const client of [cw,cb]) await client.page.locator('#mateResult[open]').waitFor();
    for(const client of [cw,cb])assert.equal(await client.page.locator('#mateHeading').innerText(),'Draw');
    const drawn=await rpc(0,{op:'read',id:casualPair.id});
    assert.equal(drawn.result,'1/2-1/2');assert.equal(drawn.delta,0);
    const ratingsAfter=await Promise.all([rpc(0,{op:'lobby'}),rpc(1,{op:'lobby'})]);
    assert.deepEqual(ratingsAfter.map(r=>r.ratings),ratingsBefore.map(r=>r.ratings));
    // Queue POST committed but the response was lost. Both desktop and
    // touch clients must restore the original search without another POST.
    for(const client of [desktop,other]){
      await client.page.locator('#mateResult').getByRole('button',{name:'New game',exact:true}).click();
      await client.page.locator('#lobby').waitFor({state:'visible'});
      assert.equal(await client.page.locator('#casual').evaluate(e=>getComputedStyle(e).backgroundColor),'rgb(130, 87, 27)');
      if(!client.touch){
        const b=await client.page.locator('#preview79').boundingBox(),c=await client.page.locator('.matchStart').boundingBox();
        assert.ok(b&&c&&b.x+b.width<=c.x+2,'Desktop lobby board should be left of game controls');
      }
    }
    for(const who of [white,black]){
      const client=pages.get(who);
      const prior=queueWrites.length;loseQueueFor=who;
      const casual=client.page.locator('#casual');
      await casual.click();
      await client.page.waitForFunction(()=>/Search not confirmed|Looking for a casual opponent/.test(document.getElementById('netState').textContent+' '+document.getElementById('gameStatus').textContent));
      // Repeated programmatic taps cannot submit a second queue write.
      await casual.evaluate(el=>{el.click();el.click()});
      const cancel=actions(client).getByRole('button',{name:'Cancel',exact:true});
      await cancel.waitFor({state:'visible'});
      assert.equal(queueWrites.length,prior+1);
      assert.equal((await rpc(who,{op:'lobby'})).active,queueWrites[prior].reply.id);
      assert.equal(await client.page.locator('#gameStatus').innerText(),'Looking for a casual opponent… Up to 2 minutes.');
      const practice=client.page.locator('#queue99');
      await practice.locator('#elapsed197').waitFor();
      await practice.locator('#auto197 input').check();
      await practice.locator('#queueBoard99[data-puzzle]').waitFor();
      assert.equal(await practice.locator('#queueBoard99 button').count(),64);
      await cancel.click();
      await practice.waitFor({state:'detached'});
      await actions(client).getByRole('button',{name:'Back to lobby',exact:true}).click();
      await casual.waitFor({state:'visible'});
      assert.equal((await rpc(who,{op:'lobby'})).active,null);
    }
    console.log('PASS desktop and touch lost matchmaking acknowledgement recovery without duplicate queue writes.');
    // Exercise the destructive path only in the disposable match database.
    await rpc(0,{op:'queue',rated:false,seconds:180,inc:2});
    const last=await rpc(1,{op:'queue',rated:false,seconds:180,inc:2});
    await other.page.goto(other.url);
    const bar=actions(other).locator('.matchBar');
    other.page.once('dialog',dialog=>dialog.accept());
    await bar.getByText('Resign',{exact:true}).click();
    await other.page.locator('#mateResult[open]').waitFor();
    assert.match((await rpc(1,{op:'read',id:last.id})).result,/^(1-0|0-1)$/);
    const result=other.page.locator('#mateResult[open]');
    assert.equal(await result.locator('#mateHeading').innerText(),'You lost');
    if(stress)await result.locator('[aria-describedby="rematchNote"]').click();
    else {
      await other.page.keyboard.press('Escape');
      assert.ok(await bar.getByText('Resign',{exact:true}).isDisabled());
      await bar.getByText('Rematch',{exact:true}).click();
    }
    await other.page.getByText('Waiting for rematch',{exact:true}).first().waitFor();
    await actions(other).getByText('Cancel',{exact:true}).click();
    await actions(other).getByText('Back to lobby',{exact:true}).waitFor();
    console.log('PASS responsive match bar, settings, resignation confirmation and rematch request.');
    assert.deepEqual(errors,[]);
    console.log('PASS stable draw controls during polling, explicit underpromotion with Escape and focus restoration, casual draw, protected Elo.');
    console.log('PASS two-client rated game, keyboard/touch, premove, stale-move rejection, missed-socket fallback, lost acknowledgement, offline recovery, reconnect, checkmate and frozen clocks.');
  }finally{await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>{child.stdin.end();server.close()});
