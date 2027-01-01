// Verify saved results with chess.js and independent SIMD WebAssembly searches.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Chess} from '../../../assets/chess.mjs';

const final = process.argv[3]==='final';
const text = name => readFileSync(new URL(name,import.meta.url),'utf8').trim();
const json = name => JSON.parse(text(name+'.json'));
const base = json('baseline'), timed = json('duel'), roots = json('positions');
const [prior, control] = base.sha256, [current, candidate, reference] = timed.sha256;
assert.equal(control,current);
assert.equal(reference,json('../pawn_center/losses').sha256.at(-1));
assert.equal(new Set([prior,control,candidate,reference]).size,4);
assert.equal(roots.length,64);
assert.equal(new Set(roots.map(r=>r.fen.split(' ').slice(0,4).join(' '))).size,64);
const browser = {};
for (const label of ['default','trial']) {
  const dir = resolve(process.argv[2],label);
  const api = await import(pathToFileURL(resolve(dir,'gma_engine.js')));
  await api.default({module_or_path:readFileSync(resolve(dir,'gma_engine_bg.wasm'))});
  assert(api.nnue_loaded());
  browser[label]=api;
}

function position(r) {
  const b=new Chess(), path=[];
  for (const token of r.moves.split(' ')) {
    path.push(b.fen());
    b.move(token);
  }
  assert.equal(b.fen(),r.fen);
  const n=Number(r.fen.split(' ')[4]);
  return [b,n?path.slice(-n):[]];
}

let searches=0;
function verify(label,r,n,v) {
  const [b,path]=position(r);
  const a=browser[label].search_worker(r.fen,path,64,10000,n,0,false,'',undefined,false,0);
  assert.equal(a.mateIn!=null,v.score.includes('#'));
  assert.deepEqual([a.bestMove,a.pv.join(' '),a.scoreCp??a.mateIn,a.nodes,a.depth],
                   [v.move,v.pv,Number(v.score.replace('#','')),v.nodes,v.depth],r.fen);
  assert.equal(b.move(a.bestMove).san,v.san);
  for (const token of a.pv.slice(1)) b.move(token);
  searches++;
}

function line(fen,info,san) {
  const b=new Chess(fen);
  for (const token of info.line.replace(/\d+\.+/g,' ').trim().split(/\s+/)) b.move(token);
  assert.equal(b.history()[0],san);
}

for (const r of base.cases) {
  for (const step of r.searches) {
    if (!final || step.budget>1) verify('default',r,step.budget,step.new);
    if (step.budget>1) assert.deepEqual(step.old,step.new);
    else assert.equal(step.new.depth,0);
  }
}
const confirmed=final?json('confirm'):null;
if (final) {
  const steps=json('fallback');
  assert.deepEqual(steps.sha256.slice(0,2),base.sha256);
  assert.equal(steps.sha256.at(-1),reference);
  assert.equal(confirmed.sha256.at(-1),reference);
  assert.deepEqual(confirmed.settings,timed.settings);
  assert.equal(steps.rows.length,22);
  assert.equal(confirmed.rows.length,22);
  let better=0,worse=0,same=0;
  for (const [i,r] of steps.rows.entries()) {
    const entry=confirmed.rows[i];
    assert.equal(i,entry.index);
    const source=i<6?base.cases[i]:roots[i+42];
    assert.deepEqual([r.fen,r.moves],[source.fen,source.moves]);
    assert.equal(entry.final.move,entry.experimental.move);
    verify('default',r,1,entry.final);
    verify('trial',r,1,entry.experimental);
    for (const choice of r.choices) line(r.fen,r.reference[choice.san],choice.san);
    line(r.fen,entry.reference,entry.final.san);
    if (i>=6) {
      const gain=entry.reference.cp-r.reference[r.choices[0].san].cp;
      if (gain>0) better++; else if (gain<0) worse++; else same++;
    }
  }
  assert.equal(confirmed.rows[2].final.san,'Rc8');
  console.log({better,worse,same});
  const interrupted=json('interruptions');
  assert.deepEqual(interrupted.sha256,[prior,confirmed.sha256[0]]);
  const seen=new Set();
  let hits=0;
  for (const [,fen,solution,,theme] of json('../../../assets/problems')) {
    if (theme==='mateIn1'||seen.has(fen)) continue;
    seen.add(fen);
    const v=browser.default.search_worker(fen,[],64,10000,1,0,false,'',undefined,false,0);
    assert.equal(v.depth,0);
    assert.equal(v.nodes,1);
    assert.equal(v.pv.length,1);
    if (v.bestMove===solution[0]) hits++;
  }
  assert.equal(seen.size,interrupted.count);
  assert.equal(hits,interrupted.final);
  console.log({interrupted:seen.size,hits});
}
const clocks=json(final?'repeat_clock':'short_clock');
assert.deepEqual(clocks.sha256,final?[prior,confirmed.sha256[0]]:base.sha256);
assert.deepEqual(clocks.fens,base.cases.map(r=>r.fen));
for (const g of clocks.groups) {
  assert.equal(g.rows.length,72);
  for (const index of [0,1]) {
    const rows=g.rows.map(r=>r[2+index]);
    assert.equal(rows.filter(r=>!r[1]).length,g.stats[index].zero_nodes);
    assert.equal(rows.filter(r=>!r[2]).length,g.stats[index].zero_depth);
    assert.equal(g.rows.filter(r=>r[1]===index).length,36);
    for (const [i,v] of rows.entries()) new Chess(clocks.fens[g.rows[i][0]]).move(v[3]);
  }
}
const dev=json('decisions'), independent=json('independent'), emergency=json('emergency');
for (const report of [dev,independent,emergency]) {
  assert.deepEqual(report.settings,timed.settings);
  assert.deepEqual(report.sha256, report===emergency?[prior,control,reference]:timed.sha256);
}
for (const r of dev.decisions) {
  const orig=r.sweep.find(v=>v.nodes===r.budget);
  assert.equal(orig.default.san,r.default);
  assert.equal(orig.trial.san,r.target);
  for (const step of r.sweep) {
    for (const label of ['default','trial']) verify(label,r,step.nodes,step[label]);
  }
  for (const [san,v] of Object.entries(r.reference)) line(r.fen,v,san);
}
assert.equal(independent.records.length,48);
for (const rows of [independent.records,emergency.rows]) {
  for (const [i,r] of rows.entries()) {
    const fresh=rows===independent.records;
    const root=fresh?roots[i]:base.cases[i];
    assert.equal(i,r.index);
    if (fresh) {
      for (const label of ['default','trial']) verify(label,root,independent.nodes,r[label]);
      assert.equal(Boolean(r.deeper),Math.abs(r.reference?.delta??0)>=50);
    } else {
      assert.deepEqual(r.default,root.searches[0].old);
      assert.deepEqual(r.trial,root.searches[0].new);
    }
    assert.equal(Boolean(r.reference),r.default.move!==r.trial.move);
    for (const x of [r.reference,r.deeper].filter(Boolean)) {
      assert.equal(x.delta,x.trial.cp-x.default.cp);
      for (const label of ['default','trial']) line(root.fen,x[label],r[label].san);
    }
  }
}
console.log({searches});
let plies=0;
for (const name of final?['repeat']:['pairs','duel']) {
  const report=json(name), pairs=name==='pairs';
  if (pairs) assert.deepEqual(report.sha256,[candidate,control]);
  if (final) {
    assert.deepEqual(report.sha256,confirmed.sha256);
    assert.deepEqual(report.settings,timed.settings);
  }
  const games=pairs?report.rows.flatMap(r=>r.games):report.games;
  const records=text(name+'.pgn').split(/\n\s*\n(?=\[Event )/);
  assert.equal(records.length,pairs?32:4);
  assert.equal(records.length,games.length);
  let points=0;
  for (const [i,g] of games.entries()) {
    const b=new Chess();
    b.loadPgn(records[i]);
    const tags=b.getHeaders(), prefix=pairs?roots[48+(i>>1)].moves.split(' '):[];
    const tokens=g.moves.split(' ');
    assert.equal(Number(tags.ReplayedPlies),prefix.length);
    assert.deepEqual(b.history({verbose:true}).map(m=>m.lan),prefix.concat(tokens));
    assert.equal(tags[g.white?'Black':'White'],'Crownforge '+(pairs?'trial':g.version));
    assert.equal(tags[g.white?'White':'Black'],pairs?'Crownforge default':'Stockfish 19');
    assert.equal(g.search.length,tokens.length);
    if (pairs) {
      assert.equal(g.white,((i>>1)+i)%2);
      assert.equal(tags.NodesPerMove,'10000');
      assert(g.search.every(([n])=>n>0&&n<=10000));
    } else {
      assert.equal(tags.MillisecondsPerMove,final?'150':'250');
      assert.equal(g.white,i%2);
      assert.equal(g.version,(i===0||i===3)?'default':'trial');
    }
    assert(b.isGameOver());
    const score=b.isCheckmate()?(b.turn()==='w'?'0-1':'1-0'):'1/2-1/2';
    assert.equal(tags.Result,score);
    assert.equal(tags.Termination,g.termination);
    assert.equal(g.score,score==='1/2-1/2'?0.5:Number(score===(g.white?'0-1':'1-0')));
    points+=g.score;
    plies+=tokens.length;
  }
  if (pairs) assert.equal(points,report.summary.points);
  console.log(name,games.length,points);
}
console.log({plies});

if (final) {
  const report=json('observed'), games=json('repeat').games;
  assert.deepEqual(report.sha256,[prior,...confirmed.sha256]);
  assert.deepEqual(report.settings,timed.settings);
  const empty=games.flatMap((g,i)=>g.search.flatMap(([n,d],j)=>
    !d && j%2===g.white?[[i+1,j+1,n]]:[]));
  assert.deepEqual(report.records.map(r=>[r.game,r.ply,r.nodes]),empty);
  for (const r of report.records) {
    const g=games[r.game-1], tokens=g.moves.split(' ');
    assert.equal(r.moves,tokens.slice(0,r.ply-1).join(' '));
    assert.equal(position(r)[0].move(tokens[r.ply-1]).san,r.played);
    verify(g.version,r,1,r.fallback);
    if (!r.nodes) assert.equal(r.played,r.fallback.san);
    for (const [san,v] of Object.entries(r.forced)) line(r.fen,v,san);
  }
  console.log({totalSearches:searches,observed:report.records.length});
}
