import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {Chess} from '../assets/chess.mjs';
import {analysisInfo,verifyGroup,scoreLabel,searchLines} from '../multi-engine144.js';
import {evaluatePosition,submitEvaluation} from '../src/engine/engineAdapter.js';
import {logEvaluation} from '../src/engine/evaluationLog.js';
import {mountAnalysis,variationSteps,comparisonLabel} from '../analysis144.js';
import {nextBoardIndex,boardTiles,squareContent,positionReadout} from '../board-access144.js';

const start=new Chess().fen();
const a='info depth 8 seldepth 11 multipv 1 score cp 47 nodes 100 pv e2e4 e7e5';
const b='info depth 8 multipv 2 score cp 24 pv d2d4 d7d5';
test('positions have complete, unique, same-depth legal engine variations',()=>{
  const rows=[analysisInfo(a,2),analysisInfo(b,2)];
  const valid=verifyGroup(start,rows,2);
  assert.equal(valid.depth,8);assert.deepEqual(valid.lines[0].san,['e4','e5']);
  assert.equal(scoreLabel(valid.lines[0],'w'),'+0.47');
  assert.equal(scoreLabel({kind:'mate',value:-3},'b'),'White mates in 3');
  assert.equal(analysisInfo(a.replace('cp 47','cp 47 lowerbound'),2),null);
  assert.equal(analysisInfo(a.replace('e2e4','bad'),2),null);
  assert.equal(verifyGroup(start,[rows[0],{...rows[1],depth:9}],2),null);
  assert.equal(verifyGroup(start,[rows[0],{...rows[1],pv:['e2e4']}],2),null);
  assert.equal(verifyGroup(start,[rows[0],{...rows[1],pv:['e2e5']}],2),null);
});
class Fake{
  stopped=false;
  constructor(lines,options={}){this.lines=lines;this.name=options.name||'Stockfish 19 Lite WASM';this.sent=[]}
  postMessage(msg){
    this.sent.push(msg);
    if(msg==='uci'){this.send('id name '+this.name);this.send('uciok')}
    else if(msg==='isready')this.send('readyok');
    else if(msg.startsWith('go depth'))for(const line of this.lines)this.send(line);
  }
  send(data){queueMicrotask(()=>this.onmessage?.({data}))}
  terminate(){this.stopped=true}
}
test('compact adapter returns a side-to-move score and a complete, legal UCI line',async()=>{
  const run=(fen,lines,options={})=>evaluatePosition(fen,{depth:8,workerFactory:()=>new Fake(lines),...options});
  assert.deepEqual(await run(start,[a,'bestmove e2e4 ponder e7e5']),{
    bestMove:'e2e4',scoreCp:47,pv:['e2e4','e7e5']
  });
  const game=new Chess();game.move('e4');
  const black='info depth 8 score cp -25 pv e7e5 g1f3';
  assert.deepEqual(await run(game.fen(),[black,'bestmove e7e5']),{
    bestMove:'e7e5',scoreCp:-25,pv:['e7e5','g1f3']
  });
  const mate='7k/5Q2/6K1/8/8/8/8/8 w - - 0 1';
  assert.deepEqual(await run(mate,['info depth 8 score mate 1 pv f7f8','bestmove f7f8']),{
    bestMove:'f7f8',scoreCp:null,pv:['f7f8']
  });
  assert.deepEqual(await run('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1',[]),{bestMove:null,scoreCp:null,pv:[]});
  assert.deepEqual(await run('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1',[]),{bestMove:null,scoreCp:0,pv:[]});
  await assert.rejects(run(start,[a],{timeout:30}),/did not complete/);
  await assert.rejects(run(start,[a.replace('e7e5','e7e3'),'bestmove e2e4']),/verified/);
});

test('only final opted-in labels use authenticated RPC, with no game or actor metadata',async t=>{
  const posts=[];
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    assert.ok(url.endsWith('/rest/v1/rpc/log_engine_evaluation'));
    assert.equal(init.headers.Authorization,'Bearer fixture');
    assert.equal(init.method,'POST');
    posts.push(JSON.parse(init.body));
    return Response.json(true);
  });
  const result=await searchLines(start,{depth:8,count:2,workerFactory:()=>new Fake([a,b,'bestmove e2e4'])});
  const contribute=data=>logEvaluation(data,async()=>'fixture');
  assert.equal(posts.length,0);
  for(const patch of [{timedOut:true},{complete:false},{terminal:'Draw'},{lines:[]}]){
    assert.equal(await submitEvaluation({...result,...patch},contribute),false);
  }
  assert.equal(await logEvaluation(result,async()=>null),false);
  assert.equal(posts.length,0);
  assert.equal(await submitEvaluation({...result,title:'private',gameId:42},contribute),true);
  assert.deepEqual(posts,[{p_fen:start,p_best_move:'e2e4',p_score_cp:47,p_mate_in:null,
    p_pv:['e2e4','e7e5'],p_engine:'Stockfish 19 Lite',p_depth:8,p_multi_pv:2}]);
  const mate='7k/5Q2/6K1/8/8/8/8/8 w - - 0 1';
  const compact=await evaluatePosition(mate,{depth:8,contribute,
    workerFactory:()=>new Fake(['info depth 8 score mate 1 pv f7f8','bestmove f7f8'])});
  assert.equal(compact.scoreCp,null);
  assert.equal(posts[1].p_score_cp,null);
  assert.equal(posts[1].p_mate_in,1);
  assert.equal(await submitEvaluation(result,()=>{throw Error('offline')}),false);
  const failed=await evaluatePosition(start,{depth:8,workerFactory:()=>new Fake([a,'bestmove e2e4']),
    contribute:async()=>{throw Error('offline')}});
  assert.equal(failed.scoreCp,47);
});

test('selects a verified complete set and refuses mixed depths or invalid bestmove',async()=>{
  let worker=new Fake([a,b,a.replace('depth 8','depth 9'),'bestmove e2e4']);
  const r=await searchLines(start,{depth:9,count:2,workerFactory:()=>worker});
  assert.equal(r.complete,false);assert.equal(r.depth,8);assert.equal(r.lines.length,2);
  assert(worker.stopped);assert(worker.sent.includes('setoption name MultiPV value 2'));
  for(const lines of [[a,'bestmove e2e4'],[a,b,'bestmove a2a3'],[a,b.replace('d2d4','e2e4'),'bestmove e2e4']]){
    worker=new Fake(lines);
    await assert.rejects(searchLines(start,{depth:8,count:2,workerFactory:()=>worker}),/No complete verified/);
    assert(worker.stopped);
  }
});
test('abort, timeout and unsupported engine are handled honestly',async()=>{
  let worker=new Fake([a,b]),ctrl=new AbortController();
  const run=searchLines(start,{count:2,signal:ctrl.signal,workerFactory:()=>worker});
  ctrl.abort();await assert.rejects(run,{name:'AbortError'});assert(worker.stopped);
  worker=new Fake([a,b]);
  const r=await searchLines(start,{count:2,depth:12,timeout:20,workerFactory:()=>worker});
  assert.equal(r.timedOut,true);assert.equal(r.complete,false);assert(worker.stopped);
  worker=new Fake([],{name:'Other'});
  await assert.rejects(searchLines(start,{workerFactory:()=>worker}),/Unexpected Stockfish/);
  assert(worker.stopped);
  const result=await searchLines('7k/6Q1/6K1/8/8/8/8/8 b - - 0 1',{workerFactory:()=>assert.fail('terminal should not start worker')});
  assert.equal(result.terminal,'Checkmate');
});
test('worker startup, handshake and dispatch failures settle immediately',async()=>{
  const failed=/Stockfish could not load or communicate/;
  await assert.rejects(searchLines(start,{workerFactory:()=>{throw Error('Worker unavailable')}}),failed);
  for(const command of ['uci','setoption name MultiPV','isready','position fen','go depth']){
    const worker=new Fake([a,b,'bestmove e2e4']);
    const send=worker.postMessage.bind(worker);
    worker.postMessage=msg=>{if(msg.startsWith(command))throw Error('Worker closed');send(msg)};
    await assert.rejects(searchLines(start,{count:2,timeout:500,workerFactory:()=>worker}),failed);
    assert(worker.stopped);assert.equal(worker.onmessage,null);
  }
  const worker=new Fake([a,b,'bestmove e2e4']);
  worker.terminate=()=>{throw Error('Already terminated')};
  const result=await searchLines(start,{count:2,depth:8,workerFactory:()=>worker});
  assert(result.complete);assert.equal(worker.onmessage,null);
});
test('keyboard uses visual board orientation, edges and actual native focus order',()=>{
  assert.equal(nextBoardIndex(52,'ArrowUp'),44);
  assert.equal(nextBoardIndex(44,'ArrowDown'),52);
  assert.equal(nextBoardIndex(0,'ArrowLeft'),0);
  assert.equal(nextBoardIndex(7,'ArrowRight'),7);
  assert.equal(nextBoardIndex(28,'Home'),24);
  assert.equal(nextBoardIndex(28,'End'),31);
  assert.equal(nextBoardIndex(28,'Home',true),0);
  assert.equal(nextBoardIndex(28,'End',true),63);
  assert.equal(nextBoardIndex(28,'Enter'),null);
});
if(process.argv.includes('--real'))test('bundled Stockfish Lite and Full return verified alternatives',async()=>{
  for(const full of [false,true]){
    let ended=false;
    const factory=url=>{
      assert.match(url.pathname,/stockfish-19-(?:lite-)?single\.js$/);
      const processWorker=spawn(process.execPath,[fileURLToPath(url)],{stdio:['pipe','pipe','inherit']});
      const wrapper={postMessage:m=>processWorker.stdin.write(m+'\n'),terminate:()=>{ended=true;processWorker.kill()}};
      createInterface({input:processWorker.stdout}).on('line',data=>wrapper.onmessage?.({data}));
      processWorker.on('error',e=>wrapper.onerror?.(e));
      return wrapper;
    };
    const result=await searchLines(start,{full,depth:6,count:3,workerFactory:factory,timeout:90000});
    assert.equal(result.lines.length,3);assert(result.depth>=6);assert(result.complete);assert(ended);
  }
});

test('move jump uses real FEN turn and move number, with accessible capture and promotion descriptions',()=>{
  const g=new Chess();g.move('e4');
  const steps=variationSteps(g.fen(),['d7d5','e4d5','d8d5']);
  assert.deepEqual(steps.map(s=>s.label),['1... d5','2. exd5','2... Qxd5']);
  assert.match(steps[0].description,/Black pawn d7 to d5/);
  assert.match(steps[1].description,/captures pawn/);
  assert.equal(steps[0].before,g.fen());
  assert.equal(steps[1].before,steps[0].fen);
  const promotion=variationSteps('4k3/P7/8/8/8/8/8/4K3 w - - 0 17',['a7a8q']);
  assert.deepEqual(promotion.map(s=>s.label),['17. a8=Q+']);
  assert.match(promotion[0].description,/promotes to queen, check/);
  const castle=variationSteps('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 22',['e1g1','e8c8']);
  assert.match(castle[0].description,/castles kingside/);
  assert.match(castle[1].description,/castles queenside/);
  assert.throws(()=>variationSteps(g.fen(),['e2e4']));
});

test('analysis jump keeps chosen move and opens coaching at its actual preceding FEN',async()=>{
  class El{
    constructor(tag){this.tag=tag;this.children=[];this.attributes={};this.classList={add(){}};this.value=''}
    append(...kids){this.children.push(...kids)}
    add(child){this.append(child)}
    replaceChildren(){this.children=[]}
    setAttribute(k,v){this.attributes[k]=v}
    get all(){return [this,...this.children.flatMap(k=>k.all||[])]}
    button(name){return this.all.find(e=>e.tag==='button'&&e.textContent===name)}
    field(name){return this.all.find(e=>e.attributes?.['aria-label']===name)}
  }
  globalThis.window=globalThis;
  globalThis.document={createElement:tag=>new El(tag)};
  globalThis.Option=class extends El{constructor(label,value){super('option');this.textContent=label;this.value=value}};
  const input=verifyGroup(start,[analysisInfo(a,2),analysisInfo(b,2)],2);
  let coached,analyzed,access=true;
  const host=new El('div');
  const close=mountAnalysis(host,{fen:start,allowed:async()=>access,onCoach:ctx=>coached=ctx,onAnalyze:ctx=>analyzed=ctx,
    search:async()=>({...input,engine:'Lite',requestedDepth:8,complete:true})});
  const jump=host.field('Go to move');assert.equal(jump.disabled,true);
  await host.button('Start analysis').onclick();
  assert.equal(jump.disabled,false);assert.equal(jump.children.length,3);
  jump.value='2';jump.onchange();
  assert.ok(host.all.some(el=>el.textContent?.includes('Variation 1 · 2 / 2')));
  await host.button('Ask coach about this move').onclick();
  const g=new Chess();g.move('e4');
  assert.equal(coached.fen,g.fen());assert.equal(coached.played,'e5');
  assert.match(coached.title,/1\.\.\. e5/);
  assert.ok(host.all.some(el=>el.textContent?.includes('0.23 pawn evaluation gap')));
  await host.button('Analyze from this position').onclick();
  g.move('e5');assert.equal(analyzed.fen,g.fen());
  assert.match(analyzed.title,/after 1\.\.\. e5/);
  access=false;analyzed=null;
  await host.button('Analyze from this position').onclick();assert.equal(analyzed,null);
  access=true;
  const line2=host.all.find(e=>e.tag==='button'&&e.textContent.startsWith('2. d4'));
  line2.onclick();assert.equal(line2.attributes['aria-pressed'],'true');
  assert.equal(jump.value,'0');assert.ok(jump.children[1].textContent.includes('1. d4'));
  await host.button('Ask coach about this move').onclick();
  assert.equal(coached.fen,start);assert.equal(coached.played,'d4');
  // Guests have no training control. Members must opt in, and a stale
  // permission check or partial result must never reach the logger.
  assert.equal(host.all.some(el=>el.type==='checkbox'),false);
  const member=new El('div'),uploads=[];
  let complete=true;
  const closeMember=mountAnalysis(member,{fen:start,allowed:async()=>access,
    contribute:data=>{uploads.push(data);return true},
    search:async()=>({...input,engine:'Lite',requestedDepth:8,complete})});
  const share=member.all.find(el=>el.type==='checkbox');
  assert.equal(share.checked,false);
  await member.button('Start analysis').onclick();
  assert.equal(uploads.length,0);
  share.checked=true;
  await member.button('Start analysis').onclick();
  assert.equal(uploads.length,1);
  complete=false;
  await member.button('Start analysis').onclick();
  assert.equal(uploads.length,1);
  closeMember();
  // Closing the permission gate before analysis returns must clear stale
  // results and the searching label rather than leave apparent activity.
  access=true;
  const gated=new El('div');
  const closeGated=mountAnalysis(gated,{fen:start,allowed:async()=>access,contribute:data=>uploads.push(data),
    search:async()=>{access=false;return {...input,engine:'Lite',requestedDepth:8,complete:true}}});
  gated.all.find(el=>el.type==='checkbox').checked=true;
  await gated.button('Start analysis').onclick();
  assert.equal(uploads.length,1);
  assert(gated.all.some(el=>el.textContent==='Finish online games to use analysis.'));
  assert.equal(gated.field('Go to move').disabled,true);
  assert.equal(gated.button('Start analysis').disabled,false);
  closeGated();
  close();
  delete globalThis.document;delete globalThis.Option;delete globalThis.window;
});

test('accessible position reader is orientation independent and rejects ambiguous or incomplete tile labels',()=>{
  const g=new Chess();
  const rows=g.board().flat().map((p,i)=>({square:'abcdefgh'[i%8]+(8-(i>>3)),label:'abcdefgh'[i%8]+(8-(i>>3))+(p?' '+p.color+' '+p.type:'')}));
  const white=positionReadout(rows);
  assert.equal(white.white,'White: king e1; queen d1; rooks a1, h1; bishops c1, f1; knights b1, g1; pawns a2, b2, c2, d2, e2, f2, g2, h2.');
  assert.equal(white.black,'Black: king e8; queen d8; rooks a8, h8; bishops c8, f8; knights b8, g8; pawns a7, b7, c7, d7, e7, f7, g7, h7.');
  assert.deepEqual(positionReadout(rows.slice().reverse()),white);
  assert.deepEqual(squareContent('e4','E4 White Pawn'),{square:'e4',color:'white',piece:'pawn'});
  assert.deepEqual(squareContent('e4','e4 empty'),{square:'e4',empty:true});
  assert.equal(squareContent('e4','e5 white pawn'),null);
  assert.equal(positionReadout(rows.slice(1)),null);
  assert.equal(positionReadout([rows[0],...rows.slice(0,63)]),null);
  assert.equal(positionReadout([{...rows[0],label:'Unknown piece'},...rows.slice(1)]),null);
  const after=rows.map(r=>r.square==='e2'?{...r,label:'e2 empty'}:r.square==='e4'?{...r,label:'e4 White pawn'}:r);
  const next=positionReadout(after);assert.notEqual(next.signature,white.signature);
  assert.match(next.white,/pawns a2, b2, c2, d2, e4, f2, g2, h2/);
});


test('comparison labels never invent a centipawn gap for mating scores',()=>{
 const a={rank:1,kind:'cp',value:47};
 assert.equal(comparisonLabel(a,{rank:2,kind:'cp',value:24}),'0.23 pawn evaluation gap from top line');
 assert.match(comparisonLabel(a,{rank:2,kind:'mate',value:-3}),/Different score type/);
 assert.match(comparisonLabel({rank:1,kind:'mate',value:2},{rank:2,kind:'mate',value:5}),/3 move difference/);
 assert.match(comparisonLabel(a,a),/Top engine/);
});

test('one mobile worker, warm reuse, cancellation, stale replies and hidden queue cleanup', async () => {
  const {runInNewContext}=await import('node:vm');
  const {readFileSync}=await import('node:fs');
  const workers=[], events={}, commands=[];
  let active=0, peak=0;
  class FakeWorker {
    constructor(){workers.push(this);peak=Math.max(peak,++active)}
    postMessage(s){commands.push(s)}
    terminate(){active--}
    say(data){this.onmessage({data})}
  }
  const on=(name,cb)=>{events[name]=cb};
  const scope={navigator:{userAgent:'iPhone'},document:{baseURI:'https://academy.test/',hidden:false,addEventListener:on},
    window:{addEventListener:on},location:{origin:'https://academy.test'},Worker:FakeWorker,
    URL,DOMException,queueMicrotask,setTimeout,clearTimeout};
  runInNewContext(readFileSync(new URL('../gm-stockfish.js',import.meta.url),'utf8'),scope);
  const engine=scope.gmStockfish;
  const startJob=()=>{
    const job=engine.open('./assets/sf19/stockfish-19-lite-single.js');
    job.postMessage('uci');
    return job;
  };
  const first=startJob(), second=startJob();
  await Promise.resolve();
  assert.equal(workers.length,1);
  assert.deepEqual(commands,['uci']);
  const w=workers[0], stale=w.onmessage;
  w.say('option name Hash type spin default 16');
  w.say('option name Threads type spin default 1');
  w.say('uciok');
  assert.ok(commands.includes('setoption name Hash value 16'));
  assert.ok(commands.includes('setoption name Threads value 1'));
  first.postMessage('go depth 18 searchmoves h5f7');
  assert.equal(commands.at(-1),'go depth 15 searchmoves h5f7');
  w.say('bestmove h5f7');
  first.terminate();
  await Promise.resolve();
  assert.equal(workers.length,1);
  assert.equal(commands.at(-1),'uci');
  let delivered=0;
  second.onmessage=()=>delivered++;
  stale({data:'bestmove h5f7'});
  assert.equal(delivered,0);
  w.say('option name Hash type spin default 16');
  w.say('uciok');
  assert.equal(delivered,2);
  second.postMessage('go movetime 700');
  assert.equal(commands.at(-1),'go depth 15 movetime 700');
  const third=startJob(), fourth=startJob();
  second.terminate();
  await Promise.resolve();
  assert.equal(workers.length,2);
  assert.equal(peak,1);
  const cancellations=[];
  third.onerror=fourth.onerror=e=>cancellations.push(e.name);
  scope.document.hidden=true;
  events.visibilitychange();
  await Promise.resolve();
  assert.deepEqual(cancellations,['AbortError','AbortError']);
  assert.equal(active,0);
  assert.throws(startJob,{name:'AbortError'});
  scope.document.hidden=false;
  const fresh=startJob();
  await Promise.resolve();
  assert.equal(active,1);
  fresh.terminate();
  assert.equal(active,0);
});
