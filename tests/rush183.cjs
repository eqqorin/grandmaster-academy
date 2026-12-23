// Full production Rush UI against an isolated in-memory PostgreSQL rules database.
// No external requests, real player credentials, ranks, or leaderboard writes.
const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const types={'.html':'text/html','.js':'application/javascript','.mjs':'application/javascript','.css':'text/css','.wasm':'application/wasm','.woff2':'font/woff2','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.json':'application/json'};
const rows=require('../assets/problems.json'), user={id:'00000000-0000-4100-8100-000000000183',email:'rush-fixture@example.invalid',email_confirmed_at:new Date().toISOString()};
const origin='https://academy.test', modes=['survival','3','5'], phases=['mixed','opening','middle','end'];
const byFen=new Map(rows.map(r=>[r[1],r]));
const phaseOf=fen=>fen.split(' ')[0].replace(/[^qrbnQRBN]/g,'').length<=4?'end':Number(fen.split(' ')[5])<=15?'opening':'middle';
const boardKey=(side,pieces)=>side+':'+pieces.sort().join(',');
const positions=new Map();
for(const row of rows){
  const [fen,turn]=row[1].split(' '), layout=fen.replaceAll('/','').replace(/[1-8]/g,n=>'.'.repeat(+n)),pieces=[];
  for(let i=0;i<64;i++)if(layout[i]!=='.')pieces.push('abcdefgh'[i%8]+(8-(i>>3))+layout[i]);
  const key=boardKey(turn,pieces),matched=positions.get(key)||[];matched.push(row);positions.set(key,matched);
}
(async()=>{
  const {PGlite}=await import('@electric-sql/pglite'),{Chess}=await import('../assets/chess.mjs');
  const db=new PGlite(),safari=process.env.ENGINE==='webkit';
  let browser,stage='database setup';
  try{
    await db.exec("create schema auth;create schema academy;create role anon;create role authenticated;create table auth.users(id uuid primary key,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql as 'select id from auth.users limit 1';create table academy.players(id text primary key,handle text,rating int);create table academy.player_regions(user_id uuid,code text);");
    await db.query('insert into auth.users values($1,now())',[user.id]);
    await db.query('insert into academy.players values($1,$2,800)',['u:'+user.id,'RushFixture']);
    await db.query('insert into academy.player_regions values($1,$2)',[user.id,'US']);
    await db.exec(fs.readFileSync('supabase/migrations/202612190005_rush.sql','utf8'));
    await db.exec(execFileSync('node',['tools/rush-bank.mjs'],{encoding:'utf8',maxBuffer:8*1024*1024}));
    await db.exec(fs.readFileSync('supabase/migrations/202612190006_phases.sql','utf8'));
    await db.exec(fs.readFileSync('supabase/migrations/20261223061901_rush_fair183.sql','utf8'));
    await db.query('select setseed(0.42)');
    assert.equal((await db.query('select count(*)::int n from academy.rush_bank')).rows[0].n,1395);
    browser=safari?await webkit.launch():await chromium.launch({headless:true,channel:'chrome'});
    const ctx=await browser.newContext({viewport:safari?{width:390,height:844}:{width:1365,height:850},hasTouch:safari,isMobile:safari,serviceWorkers:'block',reducedMotion:'reduce'});
    await ctx.addInitScript(user=>{
      sessionStorage.setItem('gm-auth-tab-v1',JSON.stringify({access_token:'rush-fixture-token',refresh_token:'fixture',expires_at:Date.now()/1000+3600,user}));
      localStorage.setItem('gm84:'+user.id+':intro','false');
    },user);
    await ctx.routeWebSocket(/.*/,ws=>ws.close());
    let lastReply,loseAck=false,rankWrites=0,rankReads=0,sqlTail=Promise.resolve();
    const serial=fn=>{const next=sqlTail.then(fn);sqlTail=next.catch(()=>{});return next};
    const rpc=async(body,board)=>serial(async()=>{
      await db.exec('set role authenticated');
      try{
        const result=board?await db.query('select public.rush_board($1,$2) v',[body.kind,body.span]):
          await db.query('select public.rush_play($1,$2,$3,$4,$5) v',[body.action,body.kind,body.run_id,body.seq,body.uci]);
        return result.rows[0].v;
      }finally{await db.exec('reset role')}
    });
    await ctx.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url()),p=url.pathname;
      if(url.origin===origin){
        const file=path.resolve('.'+(p==='/'?'/index.html':p.endsWith('/')?p+'index.html':p));
        if(file.startsWith(process.cwd()+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile())return route.fulfill({path:file,contentType:types[path.extname(file)]||'application/octet-stream'});
        return route.fulfill({status:404});
      }
      const cors={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,OPTIONS,PATCH'};
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
      if(!url.hostname.endsWith('.supabase.co'))return route.abort();
      const send=json=>route.fulfill({json,headers:cors});
      if(p==='/auth/v1/user')return send(user);
      if(p.endsWith('academy_membership'))return send({verified:true,handle:'RushFixture'});
      if(p.endsWith('/rush_board')){
        rankReads++;return send(await rpc(req.postDataJSON(),true));
      }
      if(p.endsWith('/rush_play')){
        assert.equal((await req.allHeaders()).authorization,'Bearer rush-fixture-token');
        const body=req.postDataJSON();lastReply=await rpc(body,false);
        assert.ok(!lastReply.line,'server must never disclose solution line');
        if(body.action==='move'){
          rankWrites++;
          if(loseAck&&!lastReply.error){loseAck=false;return route.abort('failed')}
        }
        return send(lastReply);
      }
      return send([]);
    });
    const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(15000);
    await page.goto(origin+'/?go=rush');
    const start=page.locator('#rushStart'),board=page.locator('#rushBoard'),stats=page.locator('#rushStats'),status=page.locator('#rushStatus');
    const text=locator=>locator.innerText();
    const ready=()=>page.waitForFunction(()=>!document.getElementById('rushStart').disabled);
    const onBoard=()=>page.waitForFunction(()=>!document.getElementById('rushStart').disabled&&document.querySelectorAll('#rushBoard [data-square]').length===64);
    const done=()=>page.waitForFunction(()=>!document.getElementById('rushStart').disabled&&document.querySelectorAll('#rushBoard [data-square]').length===0);
    const option=(name,value)=>page.locator('#rushSetup88 input[name="'+name+'"][value="'+value+'"] + span').click();
    const tap=el=>safari?el.tap():el.click();
    async function move(uci){
      await tap(board.locator('[data-square="'+uci.slice(0,2)+'"]'));
      await tap(board.locator('[data-square="'+uci.slice(2,4)+'"]'));
      if(uci.length===5)await page.locator('#rush [aria-label="Choose promotion piece"]').getByRole('button',{name:{q:'Queen',r:'Rook',b:'Bishop',n:'Knight'}[uci[4]],exact:true}).click();
      await ready();
    }
    async function practicePosition(phase){
      const labels=await board.locator('[data-square]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')));
      assert.equal(labels.length,64);
      const pieces=labels.flatMap(label=>{const [square,color,piece]=label.split(' ');return piece?[square+(color==='w'?piece.toUpperCase():piece)]:[]});
      const current=await text(status);assert.match(current,/(White|Black) to move/);
      const candidates=(positions.get(boardKey(current.includes('White')?'w':'b',pieces))||[]).filter(row=>phase==='mixed'||phaseOf(row[1])===phase);
      assert.ok(candidates.length,'phase and displayed board must match real puzzle pack');
      return candidates[0];
    }
    stage='open Rush';
    await start.waitFor({state:'visible'});await ready();
    await page.waitForFunction(()=>window.academyLocalProfile&&window.academyLocalProfile!=='guest');
    assert.equal(await page.locator('#rushKind input[value=practice]').isChecked(),true);
    for(const mode of modes)for(const phase of phases){
      stage='practice '+mode+':'+phase;
      await option('mode',mode);await option('phase',phase);await start.click();await onBoard();
      assert.match(await text(stats),/0 solved · 0\/3 mistakes/);
      if(mode==='survival')assert.doesNotMatch(await text(stats),/\d:\d\d/);
      else assert.match(await text(stats),mode==='3'?/(3:00|2:\d\d)/:/(5:00|4:\d\d)/);
      const row=await practicePosition(phase);
      // A move within the same puzzle must preserve all tile identities.
      const originals=await board.locator('[data-square]').elementHandles();
      for(let i=0;i<row[2].length;i+=2){
        await move(row[2][i]);
        if(i+2<row[2].length)assert.ok(await originals[0].evaluate(n=>n.isConnected&&n===document.querySelector('#rushBoard [data-square]')));
      }
      await Promise.all(originals.map(n=>n.dispose()));
      assert.match(await text(stats),/1 solved · 0\/3 mistakes/);
      const next=await practicePosition(phase);
      assert.notEqual(next[1].split(' ').slice(0,4).join(' '),row[1].split(' ').slice(0,4).join(' '));
      await start.click();await done();assert.match(await text(status),/Run ended · 1 solved/);
      console.log('PASS',stage);
    }
    assert.equal(rankWrites,0,'Practice must not submit ranked moves');
    const practiceScores=await page.evaluate(()=>localStorage.getItem('gm-rush-v1'));
    await option('kind','ranked');
    for(const mode of modes)for(const phase of phases){
      stage='ranked '+mode+':'+phase;
      await option('mode',mode);await option('phase',phase);await start.click();await onBoard();
      assert.equal(lastReply.mode,mode);assert.equal(lastReply.phase,phase);
      assert.equal(lastReply.score,0);
      const id=lastReply.id,firstFen=lastReply.fen;
      assert.ok(byFen.has(firstFen));assert.ok(phase==='mixed'||phaseOf(firstFen)===phase);
      async function correct(){
        const m=await serial(async()=>(await db.query('select b.line[a.ply+1] v from academy.rush_bank b join academy.rush_runs a on b.id=a.seen[cardinality(a.seen)] where a.id=$1',[id])).rows[0].v);
        // Honor the real RPC's 120ms pacing rule, rather than manipulating it.
        await new Promise(resolve=>setTimeout(resolve,140));
        await move(m);
      }
      if(mode==='survival'&&phase==='mixed'){
        // Write commits in actual SQL, then transport acknowledgement is lost.
        loseAck=true;await correct();
        await page.waitForFunction(()=>document.getElementById('rushStatus').textContent.includes('Connection interrupted'));
        assert.equal(await board.locator('[data-square]').count(),0);
        const committed=lastReply.seq;
        await page.locator('#rushResume').click();await onBoard();
        assert.equal(lastReply.id,id);assert.equal(lastReply.seq,committed);
      }
      for(let n=0;n<12&&lastReply.score===0;n++){await correct();await onBoard()}
      assert.equal(lastReply.score,1);assert.notEqual(lastReply.fen,firstFen);
      assert.match(await text(stats),/1 solved · 0\/3 mistakes/);
      if(mode==='survival'&&phase==='mixed'){
        for(let i=1;i<=3;i++){
          const curr=lastReply,game=new Chess(curr.fen);
          for(const m of curr.history||[])game.move(m);
          const answer=byFen.get(curr.fen)[2][(curr.history||[]).length];
          const wrong=game.moves({verbose:true}).find(m=>m.lan!==answer&&!m.san.endsWith('#'));
          assert.ok(wrong,'fixture needs a legal non-solution move');
          await new Promise(resolve=>setTimeout(resolve,140));await move(wrong.lan);
          assert.equal(lastReply.strikes,i);
          if(i<3)await onBoard();
        }
        await done();assert.match(await text(status),/Three mistakes · Ranked run complete/);
      }else{
        await start.click();await done();assert.match(await text(status),/Ranked run complete/);
      }
      assert.equal(lastReply.status,'done');assert.equal(lastReply.score,1);
      const ranks=page.locator('#rushRanks88');
      if(!await ranks.evaluate(d=>d.open))await ranks.locator('summary').click();
      for(const span of ['day','week','all']){
        await page.locator('#rushSpan').selectOption(span);
        await page.locator('#rushRefresh').click();
        await page.locator('#rushLeaders .mine').getByText(/1 solved/).waitFor();
        assert.match(await page.locator('#rushLeaders .mine').innerText(),/RushFixture/);
      }
      console.log('PASS',stage);
    }
    assert.equal(await page.evaluate(()=>localStorage.getItem('gm-rush-v1')),practiceScores,'Ranked must not overwrite local practice bests');
    assert.equal((await db.query('select rating from academy.players')).rows[0].rating,800);
    assert.equal((await db.query('select count(*)::int n from academy.rush_runs where ended is not null')).rows[0].n,12);
    assert.ok(rankWrites>=12&&rankReads>=36);
    assert.deepEqual(errors,[]);
    stage='practice timeout';
    await page.locator('#rushRanks88 summary').click();
    await option('kind','practice');await option('mode','3');await option('phase','mixed');
    await page.clock.install();await start.click();await onBoard();
    assert.match(await text(stats),/Best pace/);
    await page.clock.fastForward(181000);await done();
    assert.match(await text(status),/Time expired/);
    console.log('PASS 24 combinations, ranked score persistence, lost acknowledgement resume, three strikes, all ranking periods, no Elo changes, practice timeout',process.env.ENGINE);
  }catch(e){console.error('Rush audit stage:',stage);throw e}
  finally{if(browser)await browser.close();await db.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
