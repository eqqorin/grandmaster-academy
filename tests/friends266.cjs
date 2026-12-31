// Runs in the signed-in, network-isolated workspace140 home fixture.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

module.exports = async function checkFriends(page, fit) {
  const path = '**/rest/v1/rpc/academy_friends266*';
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization,apikey,content-type'
  };
  const owner = await page.evaluate(() => JSON.parse(sessionStorage.getItem('gm-auth-tab-v1')).user.id);
  const handle = 'TestFriend';
  const requests = [];
  let unread, muted, items;
  function reset(width) {
    unread = 1;
    muted = false;
    items = [{ id:randomUUID(), mine:false, body:'<b data-test266>Good game ' + width + '</b>', sent:new Date().toISOString() }];
  }
  const mock = async route => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({status:204, headers});
    const {op,args} = req.postDataJSON();
    requests.push({op,args});
    const reply = json => route.fulfill({headers,json});
    if (op === 'read') return reply({items:[{handle,muted,unread},{handle:'OverflowFriend',muted:false,unread:1}],unread:unread+1});
    if (op === 'mute') {
      muted = args.muted;
      return reply({muted});
    }
    if (op === 'send') {
      items.push({id:randomUUID(),mine:true,body:args.body,sent:new Date().toISOString()});
    }
    if (['thread','send','report'].includes(op)) {
      unread = 0;
      return reply({handle,items});
    }
    return route.fulfill({headers,status:400,json:{error:'Unexpected test operation'}});
  };
  const clickAndWait = async (button,op) => {
    const [response] = await Promise.all([
      page.waitForResponse(res => res.request().method()==='POST' &&
        new URL(res.url()).pathname.endsWith('/rpc/academy_friends266') &&
        res.request().postDataJSON().op===op),
      button.click()
    ]);
    assert.ok(response.ok(), op);
    return response.request().postDataJSON().args;
  };
  const retired = '#showLobby96,#lounge96,#sheet96,#write96,#messages112,#voice96,#adult131,#chatActions112';
  const tab = page.locator('#friendsTab266');
  const friends = page.locator('#circle');
  const message = friends.getByRole('button',{name:'Message TestFriend',exact:true});
  const dialog = page.locator('#thread266[open]');
  const control = name => dialog.getByRole('button',{name,exact:true});
  const composer = dialog.locator('textarea');
  reset(1440);
  await page.route(path,mock);
  try {
    for (const [width,height] of [[1440,900],[320,620]]) {
      await page.evaluate(() => page('home'));
      await page.setViewportSize({width,height});
      reset(width);
      const start = requests.length;
      await tab.waitFor();
      const box = await tab.boundingBox();
      assert.ok(box && box.width >= 44 && box.height >= 44 && box.x >= -1 &&
        box.x + box.width <= width+1 && box.y >= -1 && box.y + box.height <= height+1,
        'Visible Friends target at '+width);
      assert.equal(await tab.textContent(),'');
      assert.equal(await tab.getAttribute('title'),'Friends');
      assert.equal(await tab.getAttribute('aria-label'),'Friends');
      assert.equal(await tab.getAttribute('aria-current'),null);
      assert.ok(await tab.locator('svg[aria-hidden=true]').isVisible());
      assert.ok(await page.locator('.academy-install-bar #friendsTab266 + #activityBell').isVisible());
      await tab.click();
      await message.waitFor();
      await friends.getByRole('button',{name:'Message OverflowFriend',exact:true}).waitFor();
      await friends.locator('[data-dm266="TestFriend"][data-unread="1"]').waitFor();
      assert.equal(await tab.getAttribute('aria-current'),'page');
      await page.locator('#friendsTab266[data-unread="2"]').waitFor();
      assert.equal(await tab.getAttribute('aria-description'),'2 unread messages');
      assert.equal(await page.locator(retired).count(),0);
      await fit('Friends '+width);
      const filters=friends.locator('.filters347');
      await friends.getByRole('button',{name:'Challenge TestFriend'}).waitFor();
      for(const label of ['Online','Unread','All']){
        await filters.getByText(new RegExp('^'+label)).click();
        await message.waitFor();
        assert.equal(await friends.locator('[data-dm266="OverflowFriend"]').isVisible(),label!=='Online');
      }
      const find=friends.getByPlaceholder('Search friends');
      await find.fill('nobody');
      await message.waitFor({state:'hidden'});
      await find.fill('test');
      const more=friends.locator('.friend266 .actions266 summary');
      await more.click();
      await friends.getByText('Watch public game',{exact:true}).click();
      await friends.getByText('No public game to watch right now.').waitFor();
      await fit('Friends menu '+width);
      await more.click();
      await find.fill('');
      const open = await clickAndWait(message,'thread');
      assert.equal(open.handle,handle);
      await dialog.getByText(items[0].body).waitFor();
      const threadStyle=await require('./theme271.cjs').inspect(page,'#thread266','#thread266');
      assert.match(threadStyle.title,/GM268Serif/);
      assert.ok(await dialog.evaluate(panel=>{
        const header=panel.querySelector('header'),title=header.querySelector('#with266');
        return getComputedStyle(title).color===getComputedStyle(panel).color;
      }),'Thread title inherits the active palette');
      assert.equal(await dialog.locator('[data-test266]').count(),0,'Message must be plain text');
      assert.match(await dialog.innerText(),/13\s*(?:\+|or older|and older|or over)/i);
      assert.equal(await composer.evaluate(el => el.maxLength),280);
      assert.ok(await control('Block').isVisible());
      await fit('Conversation '+width);
      assert.ok(await dialog.evaluate(el => {
        const r = el.getBoundingClientRect();
        return r.left >= -1 && r.right <= innerWidth+1 && r.top >= -1 && r.bottom <= innerHeight+1 &&
          el.scrollWidth <= el.clientWidth+2;
      }), 'Conversation should fit the viewport at '+width);
      const body = 'Thanks for playing ' + width;
      await composer.fill(body);
      const sent = await clickAndWait(control('Send'),'send');
      assert.equal(sent.body,body);
      assert.equal(sent.handle,handle);
      assert.equal(sent.topic,'age13_266');
      assert.match(sent.nonce,/^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i);
      await dialog.getByText(body).waitFor();
      assert.equal(await control('Report message').count(),1,'Only the other player’s message may be reported');
      for (const value of [true,false]) {
        const args = await clickAndWait(control(value?'Mute':'Unmute'),'mute');
        assert.equal(args.handle,handle);
        assert.equal(args.muted,value);
        await control(value?'Unmute':'Mute').waitFor();
      }
      await control('Close conversation').click();
      await dialog.waitFor({state:'hidden'});
      await clickAndWait(message,'thread');
      await dialog.getByText(body).waitFor();
      let confirmed = false;
      page.once('dialog',d => {confirmed = d.type()==='confirm'; return d.accept()});
      const report = await clickAndWait(control('Report message'),'report');
      assert.ok(confirmed,'Reporting must require confirmation');
      assert.equal(report.id,items[0].id);
      if (await dialog.isVisible()) await page.keyboard.press('Escape');
      await dialog.waitFor({state:'hidden'});
      await friends.waitFor();
      assert.equal(await page.locator(retired).count(),0);
      const calls = requests.slice(start);
      assert.ok(calls.some(c=>c.op==='read'));
      assert.deepEqual(calls.filter(c=>!['read','thread'].includes(c.op)).map(c=>c.op),
        ['send','mute','mute','report']);
      for (const {args} of calls) assert.equal(args.owner,owner);
    }
  } finally {
    await page.unroute(path,mock);
  }
  console.log('PASS Friends header icon, unread badge, private text, age acknowledgement, mute and report at 1440 and 320');
};
