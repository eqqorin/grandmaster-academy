// Replay saved native decisions through WASM, plus every game through chess.js.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Chess} from '../../../assets/chess.mjs';

const text = file => readFileSync(new URL(file, import.meta.url),'utf8').trim();
const read = name => JSON.parse(text(name + '.json'));
const versions = ['default','trial'];
const wasm = {};
for (const label of [...versions,'intact']) {
  const path = resolve(process.argv[2],label);
  const mod = await import(pathToFileURL(resolve(path,'gma_engine.js')));
  await mod.default({module_or_path:readFileSync(resolve(path,'gma_engine_bg.wasm'))});
  assert(mod.nnue_loaded());
  wasm[label] = mod;
}

function history(row) {
  if (!row.moves) {
    assert.equal(new Chess(row.fen).fen(),row.fen);
    return [];
  }
  const b = new Chess(), fens = [];
  for (const token of row.moves.split(' ')) {
    fens.push(b.fen());
    b.move(token);
  }
  assert.equal(b.fen(),row.fen);
  const half = Number(row.fen.split(' ')[4]);
  return half ? fens.slice(-half) : [];
}

function line(fen,san,info) {
  const b = new Chess(fen);
  for (const token of info.line.replace(/\d+\.+/g,' ').trim().split(/\s+/)) b.move(token);
  assert.equal(b.history()[0],san);
}

let searches = 0;
function verify(source,step,limit,labels=versions) {
  const path = history(source);
  for (const label of labels) {
    const v = step[label];
    const web = wasm[label].search_worker(source.fen,path,64,60000,limit,0,false,'',undefined,false,0);
    assert.equal(web.mateIn != null,v.score.includes('#'));
    assert.deepEqual([web.bestMove,web.scoreCp??web.mateIn,web.depth,web.nodes,web.pv],
      [v.move,Number(v.score.replace('#','')),v.depth,v.nodes,v.pv.split(' ')],source.fen);
    const b = new Chess(source.fen);
    for (const token of web.pv) b.move(token);
    assert.equal(b.history()[0],v.san);
    searches++;
  }
}

const target=read('target'), positions=read('positions'), played=read('played');
const test=read('independent'), observed=read('observed'), reference=read('reference');
const hashes=[...target.sha256,reference.sha256];
const options=process.argv.slice(3);
const run=key=>options.length===0 || options.includes(key);
const same=(a,b)=>assert.deepEqual(a,b);

function grades(source,decision,grade) {
  assert.equal(grade.delta,grade.trial.cp-grade.default.cp);
  for (const k of versions) line(source.fen,decision[k].san,grade[k]);
}

if (run('core')) {
  same(test.sha256,target.sha256);
  same(observed.sha256,hashes);
  same(observed.settings,reference.settings);
  const puzzles=read('puzzles');
  same(puzzles.sha256,target.sha256);
  assert.equal(puzzles.cover.count+puzzles.other.count,1279);
  assert.equal(puzzles.cover.signatures_changed+puzzles.other.signatures_changed,0);
  for (const r of reference.rows) {
    line(r.fen,r.move,r);
    if (r.forced) assert.equal(r.forced,r.move);
  }
  const trace=read('trace');
  const reply=trace.records.find(r=>r[0]===1 && r[1]===7 && r[3]==='f4e3');
  assert.equal(reply[6],3);
  assert.equal(reply[7],0);
  const pilot=read('pilot');
  for (const [i,c] of target.cases.entries()) {
    for (const s of c.steps) {
      verify(c,s,s.nodes);
      if (i===0) {
        assert.equal(s.trial.san,'Rc8');
        const j=pilot.budgets.indexOf(s.nodes);
        if (j>=0) {
          same(pilot.rows.find(r=>r.name==='original').results[j],s.default);
          same(pilot.rows.find(r=>r.name==='extend_sacrifice').results[j],s.trial);
        }
      }
    }
  }
  console.log('target',searches);
  assert.equal(positions.length,224);
  assert.equal(new Set(positions.map(r=>r.moves.split(' ').slice(0,14).join(' '))).size,224);
  assert.equal(new Set(positions.map(r=>r.source+'#'+r.game)).size,224);
  assert.equal(test.records.length,192);
  const report=read('grades');
  same(report.sha256,hashes);
  same(report.settings,reference.settings);
  for (const [i,r] of test.records.entries()) {
    assert.equal(r.index,i);
    verify(positions[i],r,test.nodes);
    const g=report.records.find(g=>g.index===i);
    assert.equal(Boolean(g),r.default.move!==r.trial.move);
    if (g) for (const k of ['reference','deeper']) grades(positions[i],r,g[k]);
  }
  console.log('including independent',searches);
  assert.equal(played.length,observed.records.length);
  for (const [i,row] of observed.records.entries()) {
    assert.equal(i,row.index);
    for (const s of row.steps) {
      verify(played[i],s,s.nodes);
      assert.equal(Boolean(s.deeper),s.default.move!==s.trial.move);
      if (s.deeper) grades(played[i],s,s.deeper);
    }
  }
  console.log('including recorded pushes',searches);
}
if (run('wide')) {
  const wide=read('wide'), report=read('wide_grades');
  same(wide.sha256,target.sha256);
  same(report.sha256,hashes);
  const sum=k=>Object.values(wide.counts).reduce((s,r)=>s+r[k],0);
  assert.equal(sum('total'),7533);
  assert.equal(sum('move'),report.records.length);
  assert.equal(wide.records.filter(r=>r.source.move===r.default.move).length,sum('pushes_before'));
  assert.equal(wide.records.filter(r=>r.source.move===r.trial.move).length,sum('pushes_after'));
  for (const r of wide.records) {
    verify(r.source,r,wide.nodes);
    const item=report.records.find(g=>g.index===r.index);
    assert.equal(Boolean(item),r.default.move!==r.trial.move);
    if (!item) continue;
    grades(r.source,r,item.reference);
    if (item.deeper) grades(r.source,r,item.deeper);
    assert.equal(!!item.deeper,Math.abs(item.reference.delta)>=50 ||
      versions.some(k=>r[k].move===r.source.move));
  }
  console.log('including retained wide sample',searches);
}

function audit(name) {
  const final=name==='intact_games';
  const paired=name==='pairs', continuation=name==='continuations', timed=name==='repeat';
  const report=read(name), games=paired?report.rows.flatMap(row=>row.games):report.games;
  if (final) same(report.sha256,[read('intact').sha256[2],hashes[2]]);
  else same(report.sha256,paired?[hashes[1],hashes[0]]:hashes);
  if (!paired) same(report.settings,reference.settings);
  const pgn=text(name+'.pgn').split(/\n\s*\n(?=\[Event )/);
  assert.equal(pgn.length,games.length);
  assert.equal(games.length,paired?64:continuation?6:final?2:4);
  let plies=0, zero=0, refMax=0;
  const points={default:0,trial:0,intact:0};
  for (const [i,g] of games.entries()) {
    const label=paired?'trial':g.version, prefix=[];
    const b=new Chess();
    b.loadPgn(pgn[i]);
    const tags=b.getHeaders(), moves=g.moves.split(' ');
    assert.equal(tags[g.white?'Black':'White'],'Crownforge '+label);
    assert.equal(tags[g.white?'White':'Black'],paired?'Crownforge default':'Stockfish 19');
    if (paired) {
      const r=report.rows[i>>1];
      assert.equal(r.index,192+(i>>1));
      assert.equal(r.opening,positions[r.index].moves);
      assert.equal(g.white,(r.index+i)%2);
      prefix.push(...r.opening.split(' '));
      assert.equal(r.games[0].moves,r.games[1].moves);
    } else if (continuation) {
      const src=g.source==='original'?target.cases[0]:played[Number(g.source)];
      const rows=g.source==='original'?src.steps:observed.records[Number(g.source)].steps;
      prefix.push(...src.moves.split(' '));
      assert.equal(g.white,prefix.length%2);
      assert.equal(label,versions[i%2]);
      assert.equal(moves[0],rows.find(r=>r.nodes===report.nodes)[label].move);
    } else {
      assert.equal(g.white,i%2);
      assert.equal(label,final?'intact':i===0||i===3?'default':'trial');
    }
    assert.equal(Number(tags.ReplayedPlies),prefix.length);
    if (timed) assert.equal(Number(tags.MillisecondsPerMove),report.milliseconds_per_move);
    else assert.equal(Number(tags.NodesPerMove),report.nodes);
    same(b.history({verbose:true}).map(m=>m.lan),prefix.concat(moves));
    assert.equal(g.search.length,moves.length);
    const totals=[0,0],turns=[0,0];
    for (const [j,[nodes,depth]] of g.search.entries()) {
      const index=(j+prefix.length+g.white)%2;
      assert(Number.isInteger(nodes) && nodes>=0 && Number.isInteger(depth) && depth>=0);
      if (!timed && (paired || !index)) assert(nodes>0 && nodes<=report.nodes);
      if (!index && !depth) zero++;
      if (index && !paired) refMax=Math.max(refMax,nodes);
      totals[index]+=nodes;
      turns[index]++;
    }
    same(totals,g.nodes);
    same(turns,g.elapsed_ms.map(v=>v.length));
    assert(b.isGameOver());
    assert.equal(tags.Termination,g.termination);
    const score=b.isCheckmate()?(b.turn()==='w'?'0-1':'1-0'):'1/2-1/2';
    assert.equal(tags.Result,score);
    assert.equal(g.score,score==='1/2-1/2'?0.5:Number(score===(g.white?'0-1':'1-0')));
    points[label]+=g.score;
    plies+=moves.length;
  }
  if (paired) assert.equal(points.trial,report.summary.points);
  console.log(name,{games:games.length,plies,points,zero,refMax});
}
for (const name of ['pairs','nodes','continuations','repeat','intact_games']) if (run(name)) audit(name);

if (run('intact')) {
  const check=(source,step)=>{
    const b=new Chess(source.fen);
    const side=b.turn(), rank=side==='w'?2:7;
    const king=b.board().flat().find(p=>p?.color===side && p.type==='k');
    const file=king.square.charCodeAt(0);
    const present=[-1,0,1].every(d=>{
      const p=b.get(String.fromCharCode(file+d)+rank);
      return p?.color===side && p.type==='p';
    });
    const v=present?step.trial:step.default;
    verify(source,{intact:v},step.nodes,['intact']);
  };
  const before=searches;
  for (const c of target.cases) for (const s of c.steps) check(c,s);
  for (const r of test.records) if (r.default.pv!==r.trial.pv ||
      r.default.depth!==r.trial.depth || r.default.score!==r.trial.score) check(positions[r.index],r);
  for (const row of observed.records) for (const s of row.steps)
    if (s.nodes===89792 || s.deeper) check(played[row.index],s);
  const w=read('wide');
  for (const r of w.records) check(r.source,{...r,nodes:w.nodes});
  console.log('retained policy checks',searches-before);
}
if (run('retained')) {
  const final=read('intact'), last=read('intact_wide'), puzzles=read('intact_puzzles');
  same(final.sha256.slice(0,2),target.sha256);
  same(last.sha256,[target.sha256[0],final.sha256[2]]);
  same(puzzles.sha256,last.sha256);
  assert.equal(puzzles.other.count+puzzles.cover.count,1279);
  assert.equal(puzzles.other.signatures_changed+puzzles.cover.signatures_changed,0);
  assert.equal(puzzles.other.hits[1]+puzzles.cover.hits[1],1155);
  const sum=k=>Object.values(last.counts).reduce((a,r)=>a+r[k],0);
  assert.equal(sum('total'),7533);
  const flipped=last.records.filter(r=>r.default.move!==r.trial.move);
  assert.equal(flipped.length,sum('move'));
  same(flipped.map(r=>r.index),final.changed_among_retained);
  const original=read('wide');
  for (const r of flipped) {
    const ref=original.records.find(b=>b.index===r.index);
    same(r,ref);
  }
  for (const id of [1251,5270]) {
    const r=original.records.find(r=>r.index===id);
    assert.equal(r.trial.san,'g5');
    assert(!flipped.some(x=>x.index===id));
  }
  const base=read('nodes').games, games=read('intact_games').games;
  for (const [i,g] of games.entries()) {
    assert.equal(g.moves,base[i].moves);
    assert.equal(g.score,0);
  }
  console.log('verified retained results',sum('total'),sum('signature'),sum('move'));
}
