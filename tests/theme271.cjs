// Inspect the rendered UI with fixture data only. Never sample board or avatar artwork.
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');

function sample(selector) {
  const root = document.querySelector(selector);
  if (!root || !root.getClientRects().length) return {missing:selector};
  const seen = new Set(), drift = [];
  const tag = e => e.id ? '#'+e.id : e.localName+(e.classList.length ? '.'+e.classList[0] : '');
  const record = (e,reason) => {
    if (seen.has(reason) || seen.size >= 18) return;
    seen.add(reason);
    drift.push(tag(e.parentElement)+'>'+tag(e)+' '+reason);
  };
  const legacy = color => {
    const [r,g,b] = color.match(/[\d.]+/g)?.map(Number) || [];
    return b>r+5 && b>=g && b<255 && Math.max(r,g,b)-Math.min(r,g,b)>6;
  };
  for (const e of [root,...root.querySelectorAll('div,section,aside,article,h1,h2,h3,h4,button,a,input,select,label,textarea,p,span,small,b,strong,summary,header,nav,details')]) {
    if (e.closest('svg,[hidden],.sq,.board,[data-square],[data-cell],.mini234,cg-board,.avatar78,[role=img]') || !e.getClientRects().length) continue;
    const c = getComputedStyle(e);
    if (c.visibility==='hidden') continue;
    if (legacy(c.backgroundColor)) record(e,'bg '+c.backgroundColor);
    if (![...e.childNodes].some(n=>n.nodeType===3 && n.textContent.trim()) && !e.matches('input,textarea,select')) continue;
    if (legacy(c.color)) record(e,'text '+c.color);
    if (!/GM268|mono/i.test(c.fontFamily)) record(e,'font '+c.fontFamily.split(',')[0]);
  }
  const title = [...root.querySelectorAll('h1,h2,h3')].find(e=>e.getClientRects().length);
  const bar = document.querySelector('body>header,.rd-top,.academy-install-bar');
  return {bg:getComputedStyle(root).backgroundColor, title:title && getComputedStyle(title).fontFamily.split(',')[0],
    bar:bar?.getClientRects().length ? getComputedStyle(bar).backgroundColor : null,
    width:document.documentElement.scrollWidth-innerWidth, drift};
}

async function inspect(page,selector,label) {
  const row=await page.evaluate(sample,selector);
  const {width}=page.viewportSize();
  if (row.drift?.length || row.missing || row.width>2 || row.title && !/GM268Serif/.test(row.title)) {
    console.log('THEME271',width,label,JSON.stringify(row));
  }
  assert.ok(!row.missing,label+' visible '+selector);
  return row;
}

async function directory(page,w,member) {
  const files=execFileSync('git',['ls-files','-z','*index.html'],{encoding:'utf8'}).split('\0')
    .filter(f=>f.endsWith('/index.html') && !['beta/index.html','puzzle/index.html'].includes(f));
  const state=member?'member':'public';
  const faults=[];
  for (const file of files) {
    const label = state+' '+file;
    const response=await page.goto('https://academy.test/'+file);
    assert.ok(response.ok(),label);
    await page.locator('body.gm-public').waitFor({state:'visible'});
    await require('./footer270.cjs')(page,label);
    const row=await inspect(page,'body',label);
    if(row.width>2 || row.bar!=='rgb(13, 13, 12)' || !/GM268Serif/.test(row.title)) faults.push([file,row]);
  }
  console.log('DIRECTORY271',w,state,files.length,'exceptions',JSON.stringify(faults.slice(0,8)));
  assert.deepEqual(faults,[]);
}

module.exports={inspect,directory};
