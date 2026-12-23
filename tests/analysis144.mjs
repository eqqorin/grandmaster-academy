import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';
import {Chess} from '../assets/chess.mjs';
import {analysisInfo,verifyGroup,scoreLabel,searchLines} from '../multi-engine144.js';
import {nextBoardIndex,boardTiles} from '../board-access144.js';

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
