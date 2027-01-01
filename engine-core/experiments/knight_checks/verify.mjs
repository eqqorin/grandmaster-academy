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
  const path = resolve(process.argv[2],label==='trial'?'opening':'default');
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

const roots = read('positions'), data = read('final'), initial = read('independent');
const [control, broad, sf] = initial.sha256;
const results = [data.default.sha256[1], data.opening.sha256[1], sf];
assert.equal(data.default.sha256[0], control);
assert.equal(data.opening.sha256[0], read('combined').sha256[0]);
assert.deepEqual(read('speed').sha256, data.default.sha256);
const counts = read('count');
assert.equal(counts.sha256, results[0]);
for (const k of ['calls','visited','full']) {
  assert.equal(counts.rows.reduce((sum,r)=>sum+r[k],0),counts.totals[k]);
}
assert(counts.totals.visited < counts.totals.full);
assert.equal(roots.length,44);
assert.equal(new Set(roots.map(r=>r.fen.split(' ').slice(0,4).join(' '))).size,roots.length);
assert.equal(data.histories.length, roots.length);
assert.equal(data.probe.sweep.length,13);
for (const step of data.probe.sweep) {
  verify(data.probe,step,step.nodes);
  for (const label of versions) assert.equal(step[label].move,data.probe.target);
}
const changed = [];
for (const [i,r] of initial.records.entries()) {
  assert.equal(r.index,i);
  verify(roots[i], data.histories[i], initial.nodes);
  assert.deepEqual(data.histories[i].default,r.default);
  if (!data.histories[i].previous_opening) assert.deepEqual(data.histories[i].trial,r.default);
  if (r.default.move!==r.trial.move) changed.push(i);
  for (const key of ['reference','deeper']) {
    const grade = r[key];
    assert.equal(!!grade,r.default.move!==r.trial.move);
    if (!grade) continue;
    assert.equal(grade.delta,grade.trial.cp-grade.default.cp);
    for (const v of versions) line(roots[i].fen,r[v].san,grade[v]);
  }
}
assert.equal(changed.length,5);

const review = read('review');
assert.deepEqual(review.sha256,results);
for (const name of ['continuations','repeat']) {
  const replay = name==='continuations', report = read(name), games = report.games;
  assert.deepEqual(report.sha256,replay?[control,broad,sf]:results);
  assert.deepEqual(report.settings,initial.settings);
  const records = text(name+'.pgn').split(/\n\s*\n(?=\[Event )/);
  assert.equal(games.length,replay?10:4);
  assert.equal(records.length,games.length);
  let plies=0,zeroDepth=0,maxReferenceNodes=0;
  const points = {default:0,trial:0};
  for (const [i,g] of games.entries()) {
    const b = new Chess();
    b.loadPgn(records[i]);
    const tags = b.getHeaders(), tokens = g.moves.split(' ');
    const prefix = replay?roots[g.source].moves.split(' '):[];
    assert.deepEqual(b.history({verbose:true}).map(m=>m.lan),prefix.concat(tokens));
    assert.equal(Number(tags.ReplayedPlies),prefix.length);
    assert.equal(tags[g.white?'Black':'White'],'Crownforge '+g.version);
    assert.equal(tags[g.white?'White':'Black'],'Stockfish 19');
    assert.equal(g.search.length,tokens.length);
    const totals = [0,0], turns = [0,0];
    for (const [j,[n,depth]] of g.search.entries()) {
      const engine = (j+prefix.length+g.white)%2;
      assert(Number.isInteger(n) && n>=0 && Number.isInteger(depth) && depth>=0);
      if (engine===0 && !depth) zeroDepth++;
      if (engine===1) maxReferenceNodes=Math.max(n,maxReferenceNodes);
      turns[engine]++;
      totals[engine]+=n;
    }
    assert.deepEqual(totals,g.nodes);
    assert.deepEqual(turns,g.elapsed_ms.map(v=>v.length));
    if (replay) {
      assert.equal(g.source,changed[i>>1]);
      assert.equal(g.fen,roots[g.source].fen);
      assert.equal(g.white,prefix.length%2);
      assert.equal(g.version,versions[i%2]);
      assert.equal(tokens[0],initial.records[g.source][g.version].move);
      assert.equal(g.first,initial.records[g.source][g.version].san);
      assert.equal(Number(tags.NodesPerMove),10000);
      // Both were sent the same UCI node limit. Stockfish can exceed it.
      assert.equal(g.budget,report.nodes);
      for (const [j,[n]] of g.search.entries()) {
        assert(n>0);
        if (j%2===0) assert(n<=report.nodes);
      }
    } else {
      assert.equal(Number(tags.MillisecondsPerMove),report.milliseconds_per_move);
      assert.equal(g.white,i%2);
      assert.equal(g.version,i===0||i===3?'default':'trial');
      const game = review.games[i];
      assert.equal(game.game,i+1);
      assert.equal(game.version,g.version);
      for (const r of game.checks) {
        const root = new Chess();
        for (const m of tokens.slice(0,r.ply-1)) root.move(m);
        assert.equal(root.fen(),r.fen);
        assert.equal(root.move(tokens[r.ply-1]).san,r.played);
        assert.deepEqual(g.search[r.ply-1],[r.nodes,r.depth]);
        assert.equal(r.recheck.loss,r.recheck.candidate-r.recheck.played);
        for (const step of [r,r.recheck]) {
          line(r.fen,r.best,step);
          line(r.fen,r.played,{line:step.reply});
        }
      }
    }
    assert(b.isGameOver());
    const score = b.isCheckmate()?(b.turn()==='w'?'0-1':'1-0'):'1/2-1/2';
    assert.equal(tags.Result,score);
    assert.equal(tags.Termination,g.termination);
    assert.equal(g.score,score==='1/2-1/2'?0.5:Number(score===(g.white?'0-1':'1-0')));
    points[g.version]+=g.score;
    plies+=tokens.length;
  }
  console.log(name,{games:games.length,plies,points,zeroDepth,maxReferenceNodes});
}

const cold = read('recheck');
assert.deepEqual(cold.sha256,results.slice(0,2));
assert.equal(cold.records.length,4);
for (const row of cold.records) {
  const src = read('repeat').games[row.game-1];
  const moves = src.moves.split(' ');
  assert.equal(row.moves,moves.slice(0,row.ply-1).join(' '));
  assert.equal(row.original,src.search[row.ply-1][0]);
  const original = row.steps.find(s=>s.nodes===row.original);
  assert.equal(original[src.version].move,moves[row.ply-1]);
  for (const step of row.steps) verify(row,step,step.nodes);
}
console.log({searches,changed});
