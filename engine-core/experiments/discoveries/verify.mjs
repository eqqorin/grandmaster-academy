// Independent replay of all PGNs and the exact search roots using the WASM build.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {Chess} from '../../../assets/chess.mjs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').trim();
const json = path => JSON.parse(read(path + '.json'));
const directory = process.argv[2];
const wasm = await import(pathToFileURL(resolve(directory, 'gma_engine.js')));
await wasm.default({module_or_path:readFileSync(resolve(directory, 'gma_engine_bg.wasm'))});
assert(wasm.nnue_loaded());
const archive = json('archive'), review = json('review');
const [prior, trial, sf] = archive.sha256;
assert.notEqual(prior,trial);
const expected = process.argv[3]
  ? createHash('sha256').update(readFileSync(process.argv[3])).digest('hex')
  : json('../development/default-parity').sha256[1];
assert.equal(prior,expected);
assert.equal(sf, json('../development/normal').sha256[1]);
assert.deepEqual(archive.sha256, review.sha256);
assert.equal(review.nodes, 1000000);
const fresh = json('fresh');
assert.deepEqual(fresh.sha256,archive.sha256);
assert.deepEqual(fresh.reference,archive.reference);
assert.equal(archive.nodes,20000);
assert.equal(fresh.nodes,archive.nodes);
assert.equal(archive.groups.discoveries.length,64);
assert.equal(fresh.groups.discoveries.length,64);
const rows = [...archive.groups.discoveries,...fresh.groups.discoveries];
assert.equal(new Set(rows.map(r => r.fen.split(' ').slice(0,4).join(' '))).size,rows.length);
const changed = rows.map((r,i) => i).filter(i => rows[i].prior.move !== rows[i].trial.move);
const repeated = [0,2,3,14,15,18,28,33,43,48,52,63];
const replayed = [...new Set([...repeated,...changed])].sort((a,b) => a-b);
assert.deepEqual(review.probes.map(p => p.source), ['training',...changed]);
for (const budget of [10000,20000]) {
  const data = json(budget);
  assert.equal(data.nodes, budget);
  assert.deepEqual(data.sha256, [prior,trial]);
  assert.equal(data.discoveries.count + data.other.count,1279);
  assert.equal(data.other.signatures_changed,0);
  assert.deepEqual(data.discoveries.gained,[]);
  assert.deepEqual(data.discoveries.lost,[]);
}
let searches = 0;
function start(moves) {
  const b = new Chess(), history = [];
  for (const token of moves) {
    history.push(b.fen());
    b.move(token);
  }
  return {b, history};
}
function search(position, budget, depth=64) {
  const {b,history} = position;
  const reversible = Number(b.fen().split(' ')[4]);
  searches++;
  return wasm.search_worker(b.fen(), reversible ? history.slice(-reversible) : [], depth,
    10000,budget,0,false,'',undefined,false,0);
}
for (const row of rows) {
  const state = start(row.moves.split(' '));
  assert.equal(state.b.fen(), row.fen);
  assert.equal(state.history.length,row.ply);
  let eligible = false;
  for (const san of row.discoveries) {
    const m = state.b.move(san);
    assert.equal(m.captured,undefined);
    assert(state.b.inCheck());
    if (m.piece === 'b' || m.piece === 'n') eligible = true;
    state.b.undo();
  }
  if (!eligible) {
    assert(!row.changed);
    assert(!fresh.groups.discoveries.includes(row));
  }
  const result = search(state,archive.nodes);
  assert.equal(result.bestMove,row.trial.move,row.fen);
  assert.equal(state.b.move(result.bestMove).san,row.trial.san);
}
const stability = json('stability');
assert.deepEqual(stability.sha256, [prior,trial]);
assert.deepEqual(stability.cases.map(r => r.index),changed.filter(i => i >= 64));
for (const item of stability.cases) {
  const row = rows[item.index];
  assert.equal(item.fen,row.fen);
  assert.deepEqual(item.choices['20000'],[row.prior.san,row.trial.san]);
  const pos = start(row.moves.split(' '));
  for (const budget of [10000,50000,100000]) {
    const result = search(pos,budget);
    assert.equal(pos.b.move(result.bestMove).san,item.choices[budget][1]);
    pos.b.undo();
  }
}
const example = review.example;
const training = start(example.moves.split(' '));
assert.equal(training.b.fen(),example.fen);
for (const {budget,trial:choice} of example.trials) {
  const result = search(training,budget);
  assert.deepEqual([result.bestMove,result.depth,result.nodes,result.scoreCp],
    [choice.move,choice.depth,choice.nodes,choice.cp]);
}
const depths = json('depths');
assert.deepEqual(depths.sha256, [prior,trial]);
assert.equal(depths.fen,example.fen);
assert.equal(depths.rows.length,9);
for (const [i,row] of depths.rows.entries()) {
  assert.equal(row.depth,i+1);
  const result = search(training,500000,row.depth);
  assert.deepEqual([result.depth,result.nodes,result.scoreCp],[row.depth,row.trial.nodes,row.trial.score]);
  assert.equal(training.b.move(result.bestMove).san,row.trial.san);
  training.b.undo();
}
for (const probe of review.probes) {
  const row = probe.source === 'training' ? example : rows[probe.source];
  assert.equal(probe.fen,row.fen);
  for (const [token,value] of Object.entries(probe.scores)) {
    const b = new Chess(probe.fen);
    assert.equal(b.move(token).san,value.san);
    b.undo();
    for (const move of value.line.replace(/\d+\.+/g,' ').trim().split(/\s+/)) b.move(move);
  }
  if (probe.source !== 'training') {
    assert.equal(probe.delta, probe.scores[row.trial.move].cp - probe.scores[row.prior.move].cp);
  }
}
function loadGames(name) {
  return read(name + '.pgn').split(/\n\s*\n(?=\[Event )/).map(text => {
    const b = new Chess();
    b.loadPgn(text);
    const tags = b.getHeaders();
    assert(b.isGameOver());
    const result = b.isCheckmate() ? (b.turn() === 'w' ? '0-1' : '1-0') : '1/2-1/2';
    assert.equal(tags.Result,result);
    return {tags, moves:b.history({verbose:true}).map(m => m.lan)};
  });
}
const earlier = loadGames('../minor_endings/line');
let plies = 0, games = 0;
for (const [name,count] of [['training',2],['endings',4],['continuations',replayed.length*2],['confirmation',4],['normal',2]]) {
  const report = json(name), timed = name === 'normal';
  assert.deepEqual(report.sha256, timed ? [trial,sf] : archive.sha256);
  assert.equal(report.games.length,count);
  if (!count) continue;
  assert.deepEqual(report.settings,archive.reference);
  const records = loadGames(name);
  assert.equal(records.length,count);
  for (const [i,g] of report.games.entries()) {
    if (!timed && i%2 === 1) {
      const first = report.games[i-1];
      assert.equal(first.fen,g.fen);
      assert.equal(first.white,g.white);
      assert.deepEqual(first.source,g.source);
    }
    const {tags,moves} = records[i];
    const label = timed || i%2 ? 'trial' : 'prior';
    assert.equal(tags[g.white ? 'Black':'White'],'Crownforge '+label);
    assert.equal(tags[g.white ? 'White':'Black'],'Stockfish 19');
    assert.equal(tags.Termination,g.termination);
    assert.equal(g.score,tags.Result === '1/2-1/2' ? 0.5 : Number(tags.Result === (g.white ? '0-1':'1-0')));
    let prefix = [];
    if (timed) {
      assert.equal(tags.MillisecondsPerMove,'150');
      assert.equal(g.white,i);
    } else {
      assert.equal(g.version,label);
      const group = Math.floor(i/2);
      if (name === 'endings') {
        assert.deepEqual(g.source, group ? [2,94] : [6,90]);
        prefix = earlier[g.source[0]-1].moves.slice(0,g.source[1]);
      } else if (name === 'training') {
        prefix = example.moves.split(' ');
        assert.equal(g.first,example.trials.find(t => t.budget === g.budget)[label].san);
      } else {
        const index = name === 'confirmation' ? [101,103][group] : replayed[group];
        const row = rows[index];
        assert.deepEqual(g.source,[index,row.ply]);
        if (name === 'confirmation') {
          const first = json('continuations').games[2*replayed.indexOf(index)+i%2];
          for (const key of ['version','moves','score','search','termination']) {
            assert.deepEqual(g[key],first[key]);
          }
        }
        prefix = row.moves.split(' ');
        assert.equal(g.first,row[label].san);
      }
      assert.equal(g.budget,name === 'training' ? 61312 : 20000);
      assert.equal(Number(tags.NodesPerMove),g.budget);
      const pos = start(prefix);
      assert.equal(pos.b.fen(),g.fen);
      if (label === 'trial') {
        const result = search(pos,g.budget);
        assert.equal(result.bestMove,g.moves.split(' ')[0]);
        assert.deepEqual([result.nodes,result.depth],g.search[0]);
      }
    }
    assert.equal(Number(tags.ReplayedPlies),prefix.length);
    assert.deepEqual(moves,[...prefix,...g.moves.split(' ')]);
    assert.equal(g.search.length,moves.length-prefix.length);
    games++;
    plies+=g.search.length;
  }
}
const pairs = json('continuations').games;
for (const [label,first,last] of [['archive',0,64],['fresh',64,128]]) {
  const scores = [0,0], outcomes = [0,0,0];
  for (const [i,index] of replayed.entries()) {
    if (index < first || index >= last) continue;
    const a = pairs[2*i].score, b = pairs[2*i+1].score;
    scores[0] += a;
    scores[1] += b;
    outcomes[1+Math.sign(b-a)]++;
  }
  console.log(label,{scores, outcomes});
}
console.log({searches, games, plies, changed, replayed});
