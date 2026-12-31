// Fixed-sample UCI comparison for two local GMA executables.
// Independent opening draws, two colors per opening, one pair per observation.
import { spawn } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';
import { randomInt } from 'node:crypto';
import { Chess } from '../assets/chess.mjs';

const {values:opt} = parseArgs({options:{
  baseline:{type:'string'}, candidate:{type:'string'}, pairs:{type:'string'}, ms:{type:'string',default:'650'},
  margin:{type:'string',default:'0'}, smoke:{type:'boolean'}, replay:{type:'string'}
}});
const n = Number(opt.pairs), ms = Number(opt.ms), margin = Number(opt.margin);
if (!opt.baseline || !opt.candidate || !Number.isSafeInteger(n) || n < 1 ||
    !Number.isSafeInteger(ms) || ms < 1 || ms > 60000 || !Number.isFinite(margin) || margin < 0) {
  throw Error('Use --baseline PATH --candidate PATH --pairs N [--ms 650] [--margin 0] [--smoke]');
}
const paths = [opt.baseline,opt.candidate].map(p=>realpathSync(p));
if (paths[0] === paths[1]) throw Error('Supply different executables');

function engine(path) {
  const child = spawn(path,[],{stdio:['pipe','pipe','inherit']});
  const lines = createInterface({input:child.stdout})[Symbol.asyncIterator]();
  const send = s => child.stdin.write(s+'\n');
  async function wait(prefix) {
    const timer = setTimeout(()=>child.kill('SIGKILL'),ms+5000);
    try {
      for (;;) {
        const {value,done}=await lines.next();
        if (done) throw Error(path+' timed out or stopped');
        if (/^info string (error|invalid|illegal|missing|bad )/i.test(value)) throw Error(value);
        if (value.startsWith(prefix)) return value;
      }
    } finally { clearTimeout(timer); }
  }
  return {send,wait,close(){ if (child.exitCode === null && !child.killed) child.stdin.end('quit\n'); }};
}

// Existing attributed Lichess broadcast sample. Use the first 12 plies.
const book = JSON.parse(readFileSync(new URL('../assets/masters142/games-1.json',import.meta.url),'utf8'))
  .map(([line])=>line.split(' ').slice(0,12)).filter(moves=>moves.length===12);
// Fixed replays are diagnostic only. Never apply a population bound to them.
let replay;
if (opt.replay) {
  if (!opt.smoke) throw Error('Fixed openings require --smoke');
  replay=readFileSync(opt.replay,'utf8').trim().split(/\r?\n/).map(line=>{
    const game=new Chess(), moves=line.trim().split(/\s+/);
    if (moves.length!==12) throw Error('Expected twelve plies');
    return moves.map(move=>game.move(move).san);
  });
  if (replay.length!==n) throw Error('Choose exactly one pair per opening');
}
const engines=paths.map(engine);
async function play(opening, white) {
  const game=new Chess(), moves=[], elapsed=[[],[]];
  for (const san of opening) moves.push(game.move(san).lan);
  for (const e of engines) {
    e.send('ucinewgame\nisready');
    await e.wait('readyok');
  }
  const prefix=moves.join(' ');
  while (!game.isGameOver() && moves.length<312) {
    const side=game.turn()==='w'?white:1-white;
    const e=engines[side];
    const started=performance.now();
    e.send('position startpos moves '+moves.join(' ')+'\ngo movetime '+ms);
    const reply=(await e.wait('bestmove ')).split(' ')[1];
    elapsed[side].push(Math.round(performance.now()-started));
    if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(reply) || game.move(reply).lan !== reply) {
      throw Error('Illegal UCI response '+reply);
    }
    moves.push(reply);
  }
  const winner=game.isCheckmate()?(game.turn()==='w'?1-white:white):null;
  const score=winner===null?0.5:winner===1?1:0;
  console.log(JSON.stringify({opening:prefix,white: white?'candidate':'baseline',score,
    plies:moves.length,moves:moves.slice(12),baselineMs:elapsed[0],candidateMs:elapsed[1],termination:game.isCheckmate()?'mate':game.isDraw()?'draw':'ply cap'}));
  return score;
}

try {
  for (const e of engines) { e.send('uci'); await e.wait('uciok'); }
  let points=0;
  for (let i=0;i<n;i++) {
    const opening=replay?.[i] ?? book[randomInt(book.length)];
    for (const white of [i%2,1-i%2]) points+=await play(opening,white);
  }
  const mean=points/(2*n);
  // One-sided 95% Hoeffding bound for independent pair scores in [0,1].
  const lower=Math.max(0,mean-Math.sqrt(Math.log(20)/(2*n)));
  const elo=p=>400*Math.log10(p/(1-p));
  const passed=elo(lower)>=-margin;
  if (opt.smoke) console.log('Candidate',points,'/',2*n,'SMOKE ONLY');
  else console.log('Candidate',points,'/',2*n,'relative Elo',elo(mean).toFixed(1),
    'lower 95% bound',elo(lower).toFixed(1),passed?'PASS':'NOT ESTABLISHED');
  if (!opt.smoke && !passed) process.exitCode=2;
} finally {
  for (const e of engines) e.close();
}
