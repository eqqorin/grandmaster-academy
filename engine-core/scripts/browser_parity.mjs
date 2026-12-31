// Compare complete UCI and browser search results. No network or time-based adjudication.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createInterface} from 'node:readline';
import {pathToFileURL} from 'node:url';

const [binary, directory, requested = 10000] = process.argv.slice(2);
const nodes = Number(requested);
if (!directory || !Number.isSafeInteger(nodes) || nodes < 1 || nodes > 8000000) {
  throw Error('Usage: node browser_parity.mjs path/to/uci path/to/wasm [nodes]');
}
const wasm = await import(pathToFileURL(resolve(directory,'gma_engine.js')));
await wasm.default({module_or_path:readFileSync(join(directory,'gma_engine_bg.wasm'))});
assert(wasm.nnue_loaded());
const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
assert.equal(wasm.perft_bench(start,4),197281n);
const examples = JSON.parse(readFileSync(new URL('../../assets/problems.json',import.meta.url)));
const cases = new Set(examples.filter(row => row[4] !== 'mateIn1').map(row => row[1]));
assert(cases.size > 0);
const proc = spawn(resolve(binary),[],{stdio:['pipe','pipe','inherit']});
const replies = createInterface({input:proc.stdout})[Symbol.asyncIterator]();
async function command(input, finished) {
  const timer = setTimeout(() => proc.kill(),60000);
  const rows = [];
  try {
    proc.stdin.write(input+'\n');
    for (;;) {
      const line = await replies.next();
      if (line.done) throw Error('UCI process stopped before '+finished);
      rows.push(line.value);
      if (line.value.startsWith(finished)) return rows;
    }
  } finally {
    clearTimeout(timer);
  }
}

try {
  await command('uci','uciok');
  for (const fen of cases) {
    assert(!/[\r\n]/.test(fen));
    const lines = await command(`ucinewgame\nposition fen ${fen}\ngo nodes ${nodes}`,'bestmove ');
    const match = /^info depth (\d+) score (mate|cp) (-?\d+) nodes (\d+) .* pv (.+)$/.exec(lines.at(-2));
    assert(match,fen);
    const [,depth,type,score,visited,path] = match;
    const pv = path.split(' ');
    assert.equal(lines.at(-1),'bestmove '+pv[0],fen);
    const result = wasm.search_worker(fen,[],64,10000,nodes,0,false,'',undefined,false,0);
    const webScore = result.mateIn == null ? ['cp',result.scoreCp] : ['mate',result.mateIn];
    assert.deepEqual([result.bestMove,result.depth,result.nodes,...webScore,result.pv],
      [pv[0],Number(depth),Number(visited),type,Number(score),pv],fen);
  }
  console.log(cases.size,'positions matched at',nodes,'nodes. Perft 4 passed.');
} finally {
  if (!proc.killed) proc.stdin.end('quit\n');
  await replies.return();
}
