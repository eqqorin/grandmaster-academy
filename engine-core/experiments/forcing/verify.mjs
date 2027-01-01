// Independently check the legal histories, full browser results, and all match scores.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Chess} from '../../../assets/chess.mjs';

const read = path => readFileSync(new URL(path,import.meta.url),'utf8').trim();
const json = name => JSON.parse(read(name + '.json'));
const checks = json('checks');
const [prior,old,guarded,stockfish] = checks.sha256;
assert.equal(new Set([prior,old,guarded,stockfish]).size,4);
assert.equal(stockfish,json('trace').sha256);
const [base,filter] = json('equivalence');
const last = json('final');
assert.equal(base.puzzles.sha256[0],prior);
assert.equal(filter.puzzles.sha256[0],guarded);
assert.equal(last.sha256[0],filter.puzzles.sha256[1]);
for (const test of [base,filter]) {
  assert.equal(test.histories,checks.rows.length);
  assert.equal(test.history_nodes,checks.nodes);
  assert.equal(test.puzzles.other.count+test.puzzles.rooks.count,1279);
  assert.equal(test.puzzles.other.signatures_changed+test.puzzles.rooks.signatures_changed,0);
}
assert.equal(last.histories,checks.rows.length);
for (const budget of [10000,20000]) {
  const stats = json(budget);
  assert.equal(stats.nodes,budget);
  assert.deepEqual(stats.sha256,[prior,guarded]);
  assert.equal(stats.other.signatures_changed,0);
  assert.equal(stats.other.count+stats.discoveries.count,1279);
  for (const section of [stats.other,stats.discoveries]) {
    assert.deepEqual(section.gained,[]);
    assert.deepEqual(section.lost,[]);
  }
}
const records = [...json('../discoveries/archive').groups.discoveries,
                 ...json('../discoveries/fresh').groups.discoveries, ...json('positions')];
assert.equal(checks.archived,128);
assert.equal(checks.nodes,20000);
assert.equal(records.length,checks.rows.length);
assert.equal(new Set(records.map(r => r.fen.split(' ').slice(0,4).join(' '))).size, records.length);
const indices = {repeat:[], fresh:[]};
const builds = ['default','guarded'];
let searches = 0;
for (const [j, label] of builds.entries()) {
  const directory = process.argv[2+j];
  const wasm = await import(pathToFileURL(resolve(directory,'gma_engine.js')));
  await wasm.default({module_or_path:readFileSync(resolve(directory,'gma_engine_bg.wasm'))});
  assert(wasm.nnue_loaded());
  for (const [i,row] of checks.rows.entries()) {
    const r = records[i];
    const b = new Chess(), history = [];
    for (const move of r.moves.split(' ')) {
      history.push(b.fen());
      b.move(move);
    }
    assert.equal(b.fen(),r.fen);
    assert.equal(history.length,r.ply);
    const sources = [...new Set(b.moves({verbose:true}).filter(m=>/[+#]$/.test(m.san)).map(m=>m.from))].sort();
    assert.deepEqual(sources,row.checking);
    assert.equal(row.index,i);
    assert.deepEqual(row.guarded, sources.length > 1 ? row.default : row.before);
    if (i>=checks.archived) assert(sources.length > 1);
    if (j===0 && i>=64 && i<128 && row.before.move!==row.default.move) indices.repeat.push(i);
    if (j===0 && i>=128 && row.before.move!==row.guarded.move) indices.fresh.push(i);
    const reversible = Number(r.fen.split(' ')[4]);
    const result = wasm.search_worker(r.fen,reversible ? history.slice(-reversible) : [],64,
                                      10000,checks.nodes,0,false,'',undefined,false,0);
    const entry = row[label];
    const score = result.mateIn==null ? result.scoreCp : result.mateIn;
    assert.equal(score,Number(entry.score.replace('#','')),r.fen);
    assert.equal(result.mateIn!=null,entry.score.includes('#'));
    assert.deepEqual([result.bestMove,result.depth,result.nodes,result.pv.join(' ')],
                     [entry.move,entry.depth,entry.nodes,entry.pv],r.fen);
    assert.equal(b.move(result.bestMove).san,entry.san);
    searches++;
  }
}
console.log(searches,'complete native and browser searches agreed');
const previous = json('../discoveries/continuations').games;
let plies = 0;
for (const name of ['repeat','fresh','normal']) {
  const report = json(name);
  const timed = name === 'normal';
  assert.deepEqual(report.settings,checks.settings);
  assert.deepEqual(report.sha256,timed ? [base.puzzles.sha256[1],last.sha256[1],stockfish] : checks.sha256);
  const labels = name === 'repeat' ? ['default','before','guarded'] : ['before','guarded'];
  const games = read(name+'.pgn').split(/\n\s*\n(?=\[Event )/);
  assert.equal(games.length,report.games.length);
  assert.equal(games.length,timed ? 4 : indices[name].length*labels.length);
  const points = {};
  for (const [i,g] of report.games.entries()) {
    const b = new Chess();
    b.loadPgn(games[i]);
    const tags = b.getHeaders();
    const prefix = [];
    if (!timed) {
      const index = indices[name][Math.floor(i/labels.length)];
      const r = records[index];
      assert.equal(g.version,labels[i%labels.length]);
      assert.deepEqual(g.source,[index,r.ply]);
      assert.equal(g.fen,r.fen);
      assert.equal(g.first,checks.rows[index][g.version].san);
      assert.equal(Number(tags.NodesPerMove),checks.nodes);
      prefix.push(...r.moves.split(' '));
      if (name==='repeat' && g.version!=='guarded') {
        const old = previous.find(game => game.source[0]===index && game.version===(g.version==='default'?'prior':'trial'));
        for (const key of ['moves','search','score','termination']) assert.deepEqual(old[key],g[key]);
      }
    } else {
      assert.equal(tags.MillisecondsPerMove,'150');
      assert.equal(g.version,builds[Math.floor(i/2)]);
      assert.equal(g.white,i%2);
    }
    assert.equal(Number(tags.ReplayedPlies),prefix.length);
    const tokens = g.moves.split(' ');
    assert.equal(g.search.length,tokens.length);
    assert.deepEqual(b.history({verbose:true}).map(m=>m.lan),prefix.concat(tokens));
    assert.equal(tags[g.white?'Black':'White'],'Crownforge '+g.version);
    assert.equal(tags[g.white?'White':'Black'],'Stockfish 19');
    assert.equal(tags.Termination,g.termination);
    assert(b.isGameOver());
    const result = b.isCheckmate() ? (b.turn()==='w'?'0-1':'1-0') : '1/2-1/2';
    assert.equal(tags.Result,result);
    assert.equal(g.score,result==='1/2-1/2'?0.5:Number(result===(g.white?'0-1':'1-0')));
    plies += tokens.length;
    points[g.version] = (points[g.version]??0)+g.score;
  }
  console.log(name,games.length,points);
}
console.log(plies,'engine-played half-moves verified');
