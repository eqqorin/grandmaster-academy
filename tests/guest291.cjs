// No live accounts or mail. Exercise the bundled SDK and real DOM against a
// controlled Auth, OAuth, PostgREST and support transport.
const assert=require('node:assert/strict'),fs=require('node:fs');
module.exports=async function guestJourney(browser,width=390){
  const base='https://academy.test', api='https://oernkxmknkwxsiibtqbn.supabase.co';
  const id='00000000-0000-4000-8000-000000000020';
  const token='guest-token';
  const guest={id,is_anonymous:true,aud:'authenticated',role:'authenticated',app_metadata:{},user_metadata:{}};
  const session={user:guest,access_token:token,refresh_token:'fixture-refresh',token_type:'bearer',expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600};
  for(const kind of ['email','google','existing']){
    const requests=[],errors=[],saved=[],tickets=[];
    const ctx=await browser.newContext({viewport:{width,height:844},hasTouch:width<800,serviceWorkers:'block'});
    const p=await ctx.newPage();
    ctx.setDefaultTimeout(30000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(()=>localStorage.setItem('gm-analytics115-off','1'));
    await ctx.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url()),path=url.pathname;
      const file=path.slice(1)+(path.endsWith('/')?'index.html':'');
      if(url.origin===base&&fs.existsSync(file))return route.fulfill({path:file});
      if(url.origin!==api)return route.abort();
      const headers={'Access-Control-Allow-Origin':base,'Access-Control-Allow-Headers':req.headers()['access-control-request-headers']||'*','Access-Control-Allow-Methods':'GET,PUT,POST,OPTIONS'};
      const send=json=>route.fulfill({headers,json});
      if(req.method()==='OPTIONS')return send({});
      const auth=req.headers().authorization;
      requests.push([path,req.method(),auth]);
      if(path==='/auth/v1/settings')return send({external:{google:true,anonymous_users:true}});
      if(path==='/auth/v1/signup'){
        assert.ok(!req.postDataJSON().email);
        return send(session);
      }
      if(path==='/rest/v1/first_mates'){
        if(req.method()==='GET')return send([]);
        saved.push({auth,rows:req.postDataJSON()});
        return route.fulfill({status:201,headers,body:''});
      }
      if(path==='/rest/v1/support_tickets'){
        tickets.push({auth,body:req.postDataJSON()});
        return route.fulfill({status:201,headers,body:''});
      }
      if(path==='/auth/v1/user/identities/authorize'){
        assert.equal(auth,'Bearer '+token);
        assert.ok(url.searchParams.get('code_challenge'));
        assert.equal(url.searchParams.get('provider'),'google');
        return send({url:base+'/about/'});
      }
      if(path==='/auth/v1/user'&&req.method()==='PUT'){
        if(auth==='Bearer converted'){
          assert.ok(req.postDataJSON().password);
          return send({...guest,is_anonymous:false});
        }
        assert.equal(auth,'Bearer '+token);
        const data=req.postDataJSON();
        assert.ok(data.code_challenge);
        assert.equal(data.email,'learner@example.test');
        assert.equal(data.password,undefined);
        return send({...guest,new_email:data.email});
      }
      if(path==='/auth/v1/token'){
        if(kind!=='existing'){
          assert.equal(url.searchParams.get('grant_type'),'pkce');
          assert.ok(req.postDataJSON().code_verifier);
          return send({...session,access_token:'converted',user:{...guest,is_anonymous:false,email:'learner@example.test'}});
        }
        assert.equal(url.searchParams.get('grant_type'),'password');
        return send({...session,access_token:'member-token',user:{...guest,is_anonymous:false,id:'00000000-0000-4000-8000-000000000021'}});
      }
      return route.abort();
    });
    try{
      await p.goto(base+'/academy-shell.html');
      const mate=p.locator('#mateBoard');
      assert.equal(await mate.evaluate(el=>getComputedStyle(el).touchAction),'none');
      for(const sq of ['h5','f7'])await mate.locator('[data-at="'+sq+'"] button').click();
      const card=p.locator('#inline240 .mateInvite291');
      const save=card.getByRole('button',{name:'Save medal · 13+'});
      await save.waitFor();
      assert.deepEqual(saved,[]);
      assert.equal(requests.some(([path])=>path==='/auth/v1/signup'),false);
      assert.equal(await p.evaluate(()=>sessionStorage.getItem('gm-pending-mates291')),null);
      assert.equal(await save.isDisabled(),true);
      await card.getByRole('checkbox').check();
      assert.equal(saved.length,0);
      await save.click();
      await card.locator('small').filter({hasText:/earned\.$/}).waitFor();
      assert.deepEqual(saved,[{auth:'Bearer '+token,rows:[{solution:'h5f7'}]}]);
      assert.equal(await p.evaluate(()=>window.academyLocalProfile),'guest');
      assert.equal(await p.locator('#adminPanel,#home').count(),0);
      if(kind==='email'){
        await p.locator('#heroNext291').click();
        assert.match(await p.locator('#gm-turn').innerText(),/Openings/);
        await p.locator('.gmFoot269 a[href="/contact/"]').click();
        const modal=p.locator('#support291');
        await modal.locator('textarea').fill('  Legal move did not register.  ');
        await modal.locator('select').selectOption({label:'Crownforge / Board Issue'});
        await modal.locator('button[type=submit]').click();
        await modal.getByText(/Message sent/).waitFor();
        await modal.getByRole('button',{name:'Close'}).click();
        assert.deepEqual(tickets,[{auth:'Bearer '+token,body:{user_id:id,category:'Crownforge / Board Issue',message:'Legal move did not register.',page_url:'https://gmacademy.app/',reply_email:null}}]);
      }
      if(kind==='existing'){
        await p.locator('#login86').click();
        await p.fill('#email','learner@example.test');
        await p.fill('#playerPassword','fixture-only-password');
        await p.click('#passwordLogin');
        await p.waitForFunction(()=>document.querySelector('script[src="/quick/restore.js"]') && window.academyLocalProfile?.endsWith('021'));
        assert.equal(await p.evaluate(()=>sessionStorage.getItem('gm-first-mate-auth291')),null);
        await p.evaluate(async()=>{
          const m=await import('/first-mate291.js');
          await m.displayMedal(window.academyLocalProfile,async()=>'member-token',null);
        });
        assert.deepEqual(saved[1],{auth:'Bearer member-token',rows:[{solution:'h5f7'}]});
      }else{
        await card.locator('a').click();
        await p.fill('#years131','18');
        await p.click('#ageGate131 button');
        await p.waitForSelector('#google:visible');
        if(kind==='email'){
          await p.fill('#email','learner@example.test');
          await p.click('#registerPlayer');
          await p.locator('#cloudInfo').filter({hasText:/confirmation email/}).waitFor();
        }else{
          await p.click('#google');
          await p.waitForURL(base+'/about/');
        }
        const state=await p.evaluate(()=>JSON.parse(sessionStorage.getItem('academy.oauth./')));
        assert.equal(state.kind,kind);
        assert.ok(state.verifier&&state.linking);
        assert.deepEqual(state.moves,['h5f7']);
        const callback=kind==='email'?await ctx.newPage():p;
        await callback.goto(base+'/?code=fixture');
        if(kind==='email'){
          await callback.fill('#setPassword291 input','test-only-password291');
          await callback.click('#setPassword291 .primary');
        }
        // The public router also reads the profile. Wait for it in the final member document.
        await callback.waitForFunction(expected=>!!document.querySelector('script[src="/quick/restore.js"]') && window.academyLocalProfile===expected,id);
        assert.equal(await callback.evaluate(()=>sessionStorage.getItem('gm-first-mate-auth291')),null);
      }
      assert.equal(requests.filter(([url])=>url==='/auth/v1/signup').length,1);
      assert.deepEqual(errors,[]);
      console.log('PASS guest puzzle and '+kind+' handoff',width);
    }catch(e){
      console.error(kind,errors,requests.slice(-12),await p.locator('#cloudInfo,.mateInvite291').allTextContents());
      throw e;
    }finally{await ctx.close()}
  }
};
