import { test, expect, home, solve, staging } from './site';
import { measureReview } from './meter';
import type { Page, TestInfo } from 'playwright/test';

function credential(name:string,info:TestInfo){
  const suffix=info.project.name.toUpperCase().replace(/-/g,'_');
  const value=process.env[name+'_'+suffix]||process.env[name];
  if (!value) throw Error('Missing disposable fixture variable '+name+'_'+suffix);
  return value;
}
async function join(page:Page,years:'12'|'13'){
  await page.locator('#gm-join').click();
  await page.locator('#years131').fill(years);
  await page.locator('#ageGate131 button[type=submit]').click();
}
async function signIn(page:Page,email:string,password:string,fromJoin=false) {
  if(fromJoin)await page.locator('#switchAuth').click();
  else await page.locator('#login86').click();
  await page.locator('#email').fill(email);
  await page.locator('#playerPassword').fill(password);
  await page.locator('#passwordLogin').click();
  await expect(page.locator('#home')).toBeVisible({timeout:35000});
}

const firstMates=(page:Page,method:string)=>page.waitForResponse(r=>{
  const url=new URL(r.url());
  return url.origin===staging().api && url.pathname==='/rest/v1/first_mates' && r.request().method()===method;
},{timeout:40000});
const hasPending=(page:Page)=>page.evaluate(()=>{
  const data=JSON.parse(sessionStorage.getItem('gm-pending-mates291')||'{}');
  return data.moves?.length===1&&data.moves[0]==='h5f7';
});
async function savedGuest(page:Page,info:TestInfo) {
  await home(page,staging().origin);
  await solve(page,!!info.project.use.hasTouch);
  const card=page.locator('#inline240 .mateInvite291');
  const consent=card.getByRole('checkbox');
  const button=card.locator('.save323');
  await expect(consent).not.toBeChecked();
  await expect(button).toHaveText(/Save medal.*13\+/);
  await consent.check();
  await expect(button).toBeEnabled();
  const [write]=await Promise.all([firstMates(page,'POST'),button.click()]);
  expect(write.ok(),'Guest write acknowledged').toBe(true);
  await expect(button).toHaveText('Medal saved');
  expect(await hasPending(page),'Pending move before reload').toBe(true);
  await page.reload({waitUntil:'domcontentloaded'});
  await expect(page.locator('#mateBoard[data-ground233]')).toBeVisible();
  expect(await hasPending(page),'Pending move on same-tab reload').toBe(true);
  await join(page,'13');
  await expect(page.locator('#registerPlayer')).toBeVisible();
  await expect(page.locator('#playerPassword')).toBeHidden();
  await expect(page.locator('#registration81')).toContainText('Confirm your email first');
}
async function verifyMember(page:Page) {
  const label=page.locator('#firstMedal291 span');
  await expect(label).toHaveText(/First checkmate medal · 1 of 2/,{timeout:30000});
  await expect.poll(()=>hasPending(page)).toBeFalsy();
  const [read]=await Promise.all([firstMates(page,'GET'),page.reload({waitUntil:'domcontentloaded'})]);
  expect(read.ok()).toBe(true);
  const data=await read.json();
  expect(Array.isArray(data)&&data.length===1&&data[0].solution==='h5f7'&&
    !!data[0].medal&&Number.isFinite(Date.parse(data[0].solved_at)),'Exactly one persisted h5f7 medal').toBe(true);
  await expect(label).toHaveText(/First checkmate medal · 1 of 2/,{timeout:30000});
}

test('P0 @stage age 12 blocks enrollment and survives a reload',async({page})=>{
  const attempts:string[]=[];
  page.on('request',r=>{
    if(/\/auth\/v1\/(signup|token|user)|\/rest\/v1\/first_mates/.test(r.url())&&['POST','PUT'].includes(r.method()))
      attempts.push('unexpected write');
  });
  await home(page,staging().origin);
  await join(page,'12');
  await expect(page.locator('#ageNote131')).toContainText('unavailable');
  await expect(page.locator('#email')).toBeHidden();
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#gm-join').click();
  await expect(page.locator('#years131')).toBeDisabled();
  await expect(page.locator('#registerPlayer')).toBeHidden();
  expect(attempts).toEqual([]);
});

test('P0 @stage save, reload, age 13, switch to existing member, durable readback',async({page},info)=>{
  const email=credential('QA_EMAIL',info),password=credential('QA_PASSWORD',info);
  await savedGuest(page,info);
  const [write]=await Promise.all([firstMates(page,'POST'),signIn(page,email,password,true)]);
  expect(write.ok(),'Member write acknowledged').toBe(true);
  await verifyMember(page);
});

test('P0 @stage @confirm optional new-account conversion with supervised email verification',async({page},info)=>{
  test.skip(process.env.QA_CONFIRM!=='mail-sink','Requires a headed run and private staging mail sink');
  test.setTimeout(300000);
  const email=credential('QA_NEW_EMAIL',info),handle=credential('QA_HANDLE',info);
  await savedGuest(page,info);
  await page.locator('#email').fill(email);
  await page.locator('#registerPlayer').click();
  await expect(page.locator('#cloudInfo')).toContainText('Open the confirmation email');
  // Use only the staging mailbox. The operator follows its link in this same tab.
  // Do not log, persist, scrape or paste a confirmation URL into an environment variable.
  await page.locator('#setPassword291').waitFor({state:'visible',timeout:180000});
  await page.locator('#setPassword291').getByRole('button',{name:'Continue without a password'}).click();
  await page.locator('#name81').fill(handle);
  await page.locator('#profile81 input[name=skill][value="800"]').check();
  await page.locator('#profile81 input[name=age13]').check();
  await page.locator('#profile81 button[type=submit]').click();
  await verifyMember(page);
});

test('P1 @stage uncached seven-ply member Game Review with Stockfish 19 Lite',async({page},info)=>{
  test.setTimeout(150000);
  const {origin}=staging();
  const email=credential('QA_REVIEW_EMAIL',info),password=credential('QA_REVIEW_PASSWORD',info);
  await home(page,origin);
  await signIn(page,email,password);
  await page.goto(origin+'/?go=gameReview',{waitUntil:'domcontentloaded'});
  await expect(page.locator('#gameReview')).toBeVisible({timeout:30000});
  if(await page.locator('#edit70').isVisible()&&!await page.locator('#reviewPGN').isVisible())
    await page.locator('#edit70').click();
  await page.locator('#reviewPGN').fill('[Result "1-0"]\n\n1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7# 1-0');
  await page.locator('#reviewEngine132').selectOption('lite');
  await page.locator('#depth').selectOption('8');
  await page.locator('#trainingSide').selectOption('w');
  await measureReview(page,info,true);
});

test('P0 @stage committed guest response lost, retry once, one durable medal',async({page},info)=>{
  const {origin,api}=staging();
  const email=credential('QA_RETRY_EMAIL',info),password=credential('QA_RETRY_PASSWORD',info);
  await home(page,origin);
  await solve(page,!!info.project.use.hasTouch);
  const card=page.locator('#inline240 .mateInvite291'), button=card.locator('.save323');
  await card.getByRole('checkbox').check();
  let acknowledged=false;
  const endpoint=api+'/rest/v1/first_mates';
  await page.route(endpoint,async r=>{
    if(r.request().method()!=='POST'||acknowledged)return r.fallback();
    const response=await r.fetch({maxRedirects:0,timeout:7500,maxRetries:0});
    acknowledged=response.ok();
    await response.dispose();
    await r.abort('connectionreset');
  });
  await button.click();
  await expect(button).toContainText('Retry save');
  expect(acknowledged,'First staging insert must have succeeded before its reply was dropped').toBe(true);
  expect(await hasPending(page)).toBe(true);
  const [second]=await Promise.all([firstMates(page,'POST'),button.click()]);
  expect(second.ok()).toBe(true);
  await expect(button).toHaveText('Medal saved');
  await join(page,'13');
  await signIn(page,email,password,true);
  await verifyMember(page);
});

for (const owner of ['A','B']) test('P0 @stage @isolation preseeded member '+owner+' sees only own medal',async({page},info)=>{
  const email=credential('QA_'+owner+'_EMAIL',info),password=credential('QA_'+owner+'_PASSWORD',info);
  await home(page,staging().origin);
  const [read]=await Promise.all([firstMates(page,'GET'),signIn(page,email,password)]);
  expect(read.ok()).toBe(true);
  const data=await read.json();
  expect(Array.isArray(data)&&data.length===1&&data[0].solution===(owner==='A'?'h5f7':'e1e8'),
    'Expected only the assigned synthetic solve').toBe(true);
  await expect(page.locator('#firstMedal291 span')).toContainText('1 of 2');
});
