const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');
const { gzipSync } = require('node:zlib');
const path = require('node:path');

const fen = 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 4 7';
const lucena = '1K6/1P2k3/7p/8/8/8/r7/3R4 w - - 0 1';
const runMs = Number(process.env.BENCH_MS || 1500);
const repeats = Number(process.env.BENCH_RUNS || 5);

async function verify(browser, isolated, failShared = false) {
  const { serve } = await import('../tools/serve-engine.mjs');
  const { server, url } = await serve({ isolated });
  const page = await browser.newPage({ viewport: {width: isolated ? 1440 : 390, height: 850} });
  const errors = [], requests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if (/CORS policy|Content Security Policy|blocked by Cross-Origin/i.test(e.text())) errors.push(e.text()); });
  page.on('request', r => requests.push(r.url()));
  if (failShared) await page.route('**/gma_shared.wasm', r => r.abort());
  // Exercise the cross-origin request through Chromium's policy checks.
  // Optionally point this transport at a locally running Edge function.
  await page.route('**/functions/v1/syzygy-probe?*', async r => {
    const req = new URL(r.request().url());
    assert.equal(req.searchParams.get('fen'), lucena);
    assert.equal(r.request().headers().authorization, undefined);
    if (process.env.PROBE_URL) {
      const answer = await fetch(process.env.PROBE_URL + req.search);
      return r.fulfill({status:answer.status, headers:{
        'access-control-allow-origin':answer.headers.get('access-control-allow-origin') || '',
        'content-type':'application/json'},body:await answer.text()});
    }
    return r.fulfill({ status:200, headers:{'access-control-allow-origin':'*'},
      json:{fen:lucena,category:'win',dtz:5,moves:[{uci:'d1h1',category:'loss',dtz:-4}]} });
  });
  try {
    await page.goto(url);
    assert.equal(await page.evaluate(() => crossOriginIsolated), isolated);
    await page.waitForSelector('cg-board', {state:'attached'});
    assert.equal(await page.locator('#engine-board [data-square]').count(), 64);
    await page.addScriptTag({url:'/sound.js'});
    await page.evaluate(() => {
      window.starts = 0;
      for (const type of [AudioBufferSourceNode, OscillatorNode]) {
        const start = type.prototype.start;
        type.prototype.start = function(...args) { window.starts++; return start.apply(this, args); };
      }
      window.academySound.play('move');
    });
    await page.waitForFunction(() => window.starts > 0, null, {timeout:5000});
    const data = await page.evaluate(async ({fen, lucena, isolated, failShared, runMs, repeats}) => {
      const e = await import('/src/engine/engineAdapter.js');
      const {Chess} = await import('/assets/chess.mjs');
      const summary = [];
      const check = (r) => {
        if (r.bestMove !== r.pv[0] || !r.bestMove || r.engineId !== 'gma-engine-v1.1-smp-tb') throw Error(JSON.stringify(r));
        const game = new Chess(fen);
        for (const move of r.pv) if (game.move(move).lan !== move) throw Error('Illegal PV');
      };
      for (const threads of (isolated && !failShared ? [1,4] : [4])) {
        const init = await e.init({threads});
        const expected = isolated && !failShared ? threads : 1;
        if (init.threads !== expected) throw Error('Wrong pool size ' + JSON.stringify(init));
        const opts = { depth:64, movetime:runMs, useBook:false, tablebase:false };
        const warm = await e.analyzePosition(fen, {...opts, movetime:400});
        check(warm);
        const samples = [];
        for (let i=0; i < (expected === threads ? repeats : 1); i++) {
          const r = await e.analyzePosition(fen, opts);
          check(r);
          if (r.threads !== expected || r.threadNodes.reduce((a,b) => a+b) !== r.nodes) throw Error('Node accounting');
          samples.push({nps:r.nps,depth:r.depth,ms:Math.round(r.elapsedMs),nodes:r.threadNodes});
        }
        const results = await Promise.all([129, 513].map(nodes =>
          e.analyzePosition(fen, {...opts, movetime:2500, nodes})));
        results.forEach((r,i) => {
          check(r);
          if (r.nodes > [129,513][i]) throw Error('Shared node budget exceeded');
        });
        summary.push({threads:init.threads,nnue:init.nnue,samples});
      }
      const hit = await e.analyzePosition(lucena, {movetime:0, depth:3});
      const book = await e.getMoveForRating(new Chess().fen(), 800, {seed:0});
      const perft = await e.perftBench(new Chess().fen(),3);
      e.terminate();
      return {summary, hit, book, perft:String(perft.nodes)};
    }, {fen,lucena,isolated,failShared,runMs,repeats});
    assert.equal(data.perft,'8902');
    assert.equal(data.book.book,true);
    assert.equal(data.hit.tablebase,'syzygy', JSON.stringify(data.hit));
    assert.equal(data.hit.wdl,1);
    assert.ok(data.hit.dtz > 0 && data.hit.nodes === 0);
    assert.equal(requests.filter(s => s.includes('syzygy-probe?')).length, 1);
    assert.equal(requests.some(s => s.includes('gma_shared.wasm')), isolated);
    assert.deepEqual(errors,[]);
    for (const row of data.summary) {
      const rates = row.samples.map(s=>s.nps).sort((a,b)=>a-b);
      row.medianNps = rates[Math.floor(rates.length/2)];
      if (row.threads > 1) assert.ok(row.samples.some(s => s.nodes.every(n=>n>0)), 'No helper activity');
    }
    console.log(JSON.stringify({isolated,failShared, ...data},null,0));
    if (data.summary.length === 2) console.log('4 / 1 median NPS ratio', (data.summary[1].medianNps/data.summary[0].medianNps).toFixed(2));
  } finally {
    await page.close();
    server.close();
  }
}
(async()=>{
  const bytes = ['gma_shared.wasm','gma_engine_bg.wasm'].reduce((n,f) =>
    n + gzipSync(readFileSync(path.join(__dirname,'../src/engine/wasm', f)), {level:9}).length,0);
  assert.ok(bytes < 3000000);
  console.log('Combined gzip WASM bytes',bytes);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
    args:['--disable-gpu','--autoplay-policy=no-user-gesture-required'] });
  try {
    await verify(browser,true);
    await verify(browser,false);
    await verify(browser,true,true);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
