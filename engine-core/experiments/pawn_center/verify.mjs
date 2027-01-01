// Replay the native reports independently with chess.js and the matching SIMD build.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Chess} from '../../../assets/chess.mjs';

const text = name => readFileSync(new URL(name, import.meta.url),'utf8').trim();
const json = name => JSON.parse(text(name+'.json'));
const [mode, directory] = process.argv.slice(2);
assert(['initial','final'].includes(mode));
const initial = mode==='initial';
const wasm = await import(pathToFileURL(resolve(directory,'gma_engine.js')));
await wasm.default({module_or_path:readFileSync(resolve(directory,'gma_engine_bg.wasm'))});
assert(wasm.nnue_loaded());
const original = json('baseline');
const engine = json(initial?'candidate':'final');
const prior = original.sha256, trial = engine.sha256;
const reference = json(initial?'reference':'all-choices');
const sf = reference.sha256;
assert.equal(sf,json('../forcing/checks').sha256.at(-1));
assert.equal(new Set([prior,trial,sf]).size,3);
const sample = json(initial?'positions':'extra');
const all = [...json('positions'),...json('extra'),...original.records];
assert.equal(sample.length,64);
assert.equal(new Set(all.map(r=>r.fen.split(' ').slice(0,4).join(' '))).size,130);
let searches = 0;
function start(row) {
  const b = new Chess(), history = [];
  for (const move of row.moves.split(' ')) {
    history.push(b.fen());
    b.move(move);
  }
  assert.equal(b.fen(),row.fen);
  const n = Number(row.fen.split(' ')[4]);
  return {b,history:n ? history.slice(-n) : []};
}
function verify(row,n,choice) {
  const {b,history} = start(row);
  const r = wasm.search_worker(row.fen,history,64,10000,n,0,false,'',undefined,false,0);
  assert.equal(r.mateIn!=null,choice.score.includes('#'));
  assert.equal(r.mateIn??r.scoreCp, Number(choice.score.replace('#','')));
  assert.deepEqual([r.bestMove,r.depth,r.nodes,r.pv.join(' ')],
                   [choice.move,choice.depth,choice.nodes,choice.pv],row.fen);
  assert.equal(b.move(r.bestMove).san,choice.san);
  for (const token of r.pv.slice(1)) b.move(token);
  searches++;
}
for (const [i,r] of engine.records.entries()) {
  const old = original.records[i];
  assert.equal(r.fen,old.fen);
  assert.equal(r.original,old.original);
  assert.equal(old.steps.find(v=>v.budget===old.original).san,r.played);
  assert.equal(r.steps.find(v=>v.budget===r.original).san,r.target);
  const probe = reference.probes[i];
  assert.equal(probe.fen,r.fen);
  assert.equal(probe.best,r.target);
  for (const v of r.steps) verify(r,v.budget,v);
}
const trap = json(initial?'trap':'defended');
assert.equal(trap.sha256,trial);
for (const r of trap.rows) {
  for (const [n,choice] of Object.entries(r.budgets)) verify(r,Number(n),choice);
}
if (!initial) {
  assert.notEqual(trap.rows[0].budgets[20000].san,'e6');
  assert.equal(trap.rows[1].budgets[20000].san,'g4');
  assert.equal(trap.rows[3].budgets[20000].san,'f3');
}
const screen = json(initial?'heldout':'extra-review');
assert.equal(screen.records.length,48);
assert.deepEqual(screen.sha256,[prior,trial,sf]);
assert.deepEqual(screen.settings,reference.settings);
let changed = 0, better = 0, worse = 0;
for (const [i,r] of screen.records.entries()) {
  assert.equal(r.index,i);
  verify(sample[i],screen.nodes,r.trial);
  assert.equal(Boolean(r.reference),r.default.move!==r.trial.move);
  if (!r.reference) continue;
  changed++;
  better += Number(r.reference.delta>0);
  worse += Number(r.reference.delta<0);
  assert.equal(Boolean(r.deeper),Math.abs(r.reference.delta)>=50);
  for (const probe of [r.reference,r.deeper].filter(Boolean)) {
    assert.equal(probe.delta,probe.trial.cp-probe.default.cp);
    for (const label of ['trial','default']) {
      const b = new Chess(sample[i].fen);
      for (const token of probe[label].line.replace(/\d+\.+/g,' ').trim().split(/\s+/)) b.move(token);
      assert.equal(b.history({verbose:true})[0].lan,r[label].move);
    }
  }
}
console.log({mode,searches,changed,better,worse});
if (!initial) {
  const report = json('losses'), games = json('unseeded').games;
  assert.deepEqual(report.sha256,[prior,trial,sf]);
  assert.deepEqual(report.settings,reference.settings);
  for (const r of report.decisions) {
    const {b} = start(r);
    assert.equal(b.history().length+1,r.ply);
    const [label,n] = r.source.split(' ');
    if (label==='game') {
      const game = games[Number(n)-1], tokens = game.moves.split(' ');
      assert.equal(r.moves,tokens.slice(0,r.ply-1).join(' '));
      assert.equal(r.budget,game.search[r.ply-1][0]);
      assert.equal(b.move(tokens[r.ply-1]).san,r.played);
    } else {
      assert.equal(label,'opening');
      assert.equal(r.moves,sample[Number(n)].moves);
      assert.equal(r.played,screen.records[Number(n)].trial.san);
    }
    assert.equal(r.sweep.find(t=>t.nodes===r.budget).trial.san,r.played);
    for (const t of r.sweep) {
      verify(r,t.nodes,t.trial);
      if (!r.active) assert.deepEqual(t.default,t.trial);
    }
    for (const [san,value] of Object.entries(r.forced)) {
      const line = new Chess(r.fen);
      for (const token of value.line.replace(/\d+\.+/g,' ').trim().split(/\s+/)) line.move(token);
      assert.equal(line.history()[0],san);
    }
  }
  console.log({includingLosses:searches});
}
let total = 0, plies = 0;
for (const [kind,name] of Object.entries(initial?
    {pairs:'internal',training:'training',timed:'normal'}:
    {pairs:'followup',training:'retry',timed:'unseeded',repeat:'timing'})) {
  const report = json(name);
  const pairs = kind==='pairs', timed = kind==='timed'||kind==='repeat';
  const pgn = text(name+'.pgn').split(/\n\s*\n(?=\[Event )/);
  const games = pairs ? report.rows.flatMap(r=>r.games) : report.games;
  assert.deepEqual(report.sha256,pairs?[trial,prior]:timed?[trial,sf]:[prior,trial,sf]);
  if (!pairs) assert.deepEqual(report.settings,reference.settings);
  assert.equal(games.length,pairs?32:timed?2:4);
  assert.equal(pgn.length,games.length);
  let points=0;
  for (const [i,g] of games.entries()) {
    const b = new Chess();
    b.loadPgn(pgn[i]);
    const tags = b.getHeaders();
    const group = Math.floor(i/2);
    const startRow = pairs ? sample[48+group] : timed ? null : engine.records[group];
    const prefix = startRow ? startRow.moves.split(' ') : [];
    const moves = g.moves.split(' ');
    assert.deepEqual(b.history({verbose:true}).map(m=>m.lan),prefix.concat(moves));
    assert.equal(Number(tags.ReplayedPlies),prefix.length);
    const label = pairs||timed ? 'trial' : (i%2?'trial':'default');
    assert.equal(tags[g.white?'Black':'White'],'Crownforge '+label);
    assert.equal(tags[g.white?'White':'Black'],pairs?'Crownforge default':'Stockfish 19');
    if (pairs) {
      assert.equal(g.white,(group+i)%2);
      assert.equal(report.rows[group].opening,startRow.moves);
      assert.equal(Number(tags.NodesPerMove),10000);
      assert(g.search.every(([n])=>n>0&&n<=10000));
    } else if (timed) {
      assert.equal(tags.MillisecondsPerMove,kind==='repeat'?'250':'150');
      assert.equal(g.white,i);
    } else {
      assert.equal(g.first,i%2?startRow.target:startRow.played);
      assert.equal(Number(tags.NodesPerMove),startRow.original);
      assert.equal(g.white,1);
    }
    assert.equal(g.search.length,moves.length);
    assert(b.isGameOver());
    assert.equal(tags.Termination,g.termination);
    const result = b.isCheckmate()?(b.turn()==='w'?'0-1':'1-0'):'1/2-1/2';
    assert.equal(tags.Result,result);
    assert.equal(g.score,result==='1/2-1/2'?0.5:Number(result===(g.white?'0-1':'1-0')));
    points+=g.score;
    plies+=moves.length;
    total++;
  }
  if (pairs) assert.equal(report.summary.points,points);
  console.log(name,games.length,points);
}
for (const budget of [10000,20000]) {
  const stats = json((initial?'':'final-')+budget);
  assert.equal(stats.nodes,budget);
  assert.deepEqual(stats.sha256,[prior,trial]);
  assert.equal(stats.other.count+stats.center.count,1279);
  assert.equal(stats.other.signatures_changed,0);
}
console.log({total,plies});

if (!initial) {
  const {zero_search:zero} = json('timing');
  for (const name of ['normal','unseeded','timing']) {
    const found = [];
    for (const [i,g] of json(name).games.entries()) {
      const b = new Chess();
      for (const [j,move] of g.moves.split(' ').entries()) {
        const [nodes,depth] = g.search[j], side = g.white ^ (j%2);
        const empty = nodes===0 || depth===0;
        const legal = empty ? b.moves().length : 0;
        const {san} = b.move(move);
        if (empty) found.push({game:i+1,ply:j+1,player:side?'reference':'trial',move:san,
                               legal,nodes,depth,elapsed_ms:g.elapsed_ms[side][Math.floor(j/2)]});
      }
    }
    assert.deepEqual(found,zero[name]);
  }
}
