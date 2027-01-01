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
for (const label of versions) {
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
function verify(source,step,limit) {
  const path = history(source);
  for (const label of versions) {
    const v = step[label];
    const web = wasm[label].search_worker(source.fen,path,64,10000,limit,0,false,'',undefined,false,0);
    assert.equal(web.mateIn != null,v.score.includes('#'));
    assert.deepEqual([web.bestMove,web.scoreCp??web.mateIn,web.depth,web.nodes,web.pv],
      [v.move,Number(v.score.replace('#','')),v.depth,v.nodes,v.pv.split(' ')],source.fen);
    const b = new Chess(source.fen);
    for (const token of web.pv) b.move(token);
    assert.equal(b.history()[0],v.san);
    searches++;
  }
}

const roots = read('positions'), dev = read('decisions'), independent = read('independent');
const [control,trial,ref] = dev.sha256;
assert.equal(ref,read('losses').sha256);
assert.deepEqual(independent.sha256,dev.sha256);
assert.deepEqual(independent.settings,dev.settings);
assert.equal(new Set(roots.map(r=>r.fen.split(' ').slice(0,4).join(' '))).size,64);
assert.equal(new Set(roots.map(r=>r.game)).size,64);
for (const [i,r] of roots.entries()) {
  history(r);
  assert.equal(r.fen.split(' ')[1],i%2?'b':'w');
}
for (const r of dev.decisions) {
  for (const s of r.sweep) verify(r,s,s.nodes);
  for (const [san,info] of Object.entries(r.reference)) line(r.fen,san,info);
  const at = r.sweep.find(s=>s.nodes===r.budget);
  const delta = r.reference[at.trial.san].cp - r.reference[at.default.san].cp;
  console.log(r.budget,at.default.san,at.trial.san,{delta,target:r.target,hit:at.trial.san===r.target});
}
assert.equal(independent.records.length,48);
for (const [i,r] of independent.records.entries()) {
  assert.equal(r.index,i);
  verify(roots[i],r,independent.nodes);
  assert.equal(!!r.reference,r.default.move!==r.trial.move);
  assert.equal(!!r.deeper,Math.abs(r.reference?.delta??0)>=50);
  for (const grade of [r.reference,r.deeper].filter(Boolean)) {
    assert.equal(grade.delta,grade.trial.cp-grade.default.cp);
    for (const v of versions) line(roots[i].fen,r[v].san,grade[v]);
  }
}
console.log({searches});
const eq = read('equivalence'), puzzles = read('puzzles');
assert.equal(eq.sha256[1],control);
assert.equal(eq.opening.signatures_changed+eq.other.signatures_changed,0);
assert.deepEqual(puzzles.sha256,[control,trial]);
assert.equal(puzzles.other.signatures_changed,0);
assert.equal(puzzles.opening.count+puzzles.other.count,1279);
assert.equal(eq.opening.hits[0]+eq.other.hits[0],read('web').hits);

if (process.argv.includes('--recheck')) {
  const recheck = read('recheck');
  assert.deepEqual(recheck.sha256,dev.sha256);
  const sources = new Set();
  for (const row of recheck.rows) {
    if (!row.expected) {
      const [source, number] = row.source.split(' ');
      const game = read(source).games[Number(number)-1];
      sources.add(row.source);
      assert.equal(row.moves,game.moves.split(' ').slice(0,3).join(' '));
      assert.equal(row.sweep[0].nodes,game.search[3][0]);
    } else {
      assert.equal(row.sweep[0].default.move,row.expected);
      assert.notEqual(row.sweep[0].trial.move,row.expected);
    }
    for (const s of row.sweep) verify(row,s,s.nodes);
    for (const [san,info] of Object.entries(row.reference)) line(row.fen,san,info);
  }
  assert(sources.has('../king_defense/repeat 2') && sources.has('../king_defense/repeat 4'));
  console.log({includingRechecks:searches});
}

for (const name of process.argv.slice(3).filter(v=>v!=='--recheck')) {
  const paired = name==='pairs', data = read(name);
  assert.deepEqual(data.sha256,paired?[trial,control]:dev.sha256);
  if (!paired) assert.deepEqual(data.settings,dev.settings);
  const games = paired?data.rows.flatMap(r=>r.games):data.games;
  const records = text(name+'.pgn').split(/\n\s*\n(?=\[Event )/);
  assert.equal(games.length,paired?32:4);
  assert.equal(records.length,games.length);
  let points=0,plies=0,zeroDepth=0;
  for (const [i,g] of games.entries()) {
    const b = new Chess();
    b.loadPgn(records[i]);
    const tags = b.getHeaders(), tokens = g.moves.split(' ');
    const prefix = paired?roots[48+(i>>1)].moves.split(' '):[];
    assert.deepEqual(b.history({verbose:true}).map(m=>m.lan),prefix.concat(tokens));
    assert.equal(Number(tags.ReplayedPlies),prefix.length);
    assert.equal(tags[g.white?'Black':'White'],'Crownforge '+(paired?'trial':g.version));
    assert.equal(tags[g.white?'White':'Black'],paired?'Crownforge default':'Stockfish 19');
    assert.equal(g.search.length,tokens.length);
    const totals = [0,0];
    const turns = [0,0];
    for (const [j,[n,depth]] of g.search.entries()) {
      const engine = (j+prefix.length+g.white)%2;
      assert(Number.isInteger(n) && n>=0 && Number.isInteger(depth) && depth>=0);
      if (engine===0 && !depth) zeroDepth++;
      turns[engine]++;
      totals[engine]+=n;
    }
    assert.deepEqual(totals,g.nodes);
    assert.deepEqual(turns,g.elapsed_ms.map(v=>v.length));
    if (paired) {
      assert.equal(g.white,((i>>1)+i)%2);
      assert.equal(Number(tags.NodesPerMove),10000);
      assert(g.search.every(([n])=>n>0&&n<=10000));
    } else {
      assert.equal(Number(tags.MillisecondsPerMove),data.milliseconds_per_move);
      assert.equal(g.white,i%2);
      assert.equal(g.version,i===0||i===3?'default':'trial');
    }
    assert(b.isGameOver());
    const score = b.isCheckmate()?(b.turn()==='w'?'0-1':'1-0'):'1/2-1/2';
    assert.equal(tags.Result,score);
    assert.equal(tags.Termination,g.termination);
    assert.equal(g.score,score==='1/2-1/2'?0.5:Number(score===(g.white?'0-1':'1-0')));
    points+=g.score;
    plies+=tokens.length;
  }
  if (paired) assert.equal(points,data.summary.points);
  console.log(name,{games:games.length,plies,points,zeroDepth});
}
