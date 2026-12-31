import { on } from 'node:events';
// Offline Stockfish self-play. Seed games with a short opening from the
// attributed broadcast collection in assets/masters142 (see sources.json).
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { availableParallelism } from 'node:os';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { mkdirSync, readFileSync, existsSync, openSync, closeSync, writeFileSync,
  fsyncSync, linkSync, unlinkSync } from 'node:fs';
import { dirname } from 'node:path';
import { Chess } from '../../assets/chess.mjs';

const local = path => fileURLToPath(new URL(path,import.meta.url));
const bundled = local('../../assets/sf19/stockfish-19-lite-single.js');

async function play({depth, stockfish}) {
  const sf = stockfish ? spawn(stockfish,[]) : spawn(process.execPath,[bundled]);
  sf.stderr.pipe(process.stderr);
  const stream = createInterface({input:sf.stdout})[Symbol.asyncIterator]();
  const send = cmd => sf.stdin.write(cmd+'\n');
  async function until(prefix, info) {
    const timer = setTimeout(()=>sf.kill('SIGKILL'),120000);
    try {
      for (;;) {
        const {value,done} = await stream.next();
        if (done) throw Error('Stockfish stopped or timed out');
        if (value.startsWith(prefix)) return value;
        if (info && value.startsWith('info depth ')) info(value);
      }
    } finally { clearTimeout(timer); }
  }
  try {
    send('uci');
    await until('uciok');
    send('setoption name Threads value 1\nsetoption name Hash value 16');
    for await (const [opening] of on(parentPort,'message')) {
      if (opening === null) break;
      const game = new Chess(), moves = [], rows = [];
      for (const san of opening) moves.push(game.move(san).lan);
      send('ucinewgame\nisready');
      await until('readyok');
      while (!game.isGameOver() && moves.length < 160) {
        const fen = game.fen(), turn = game.turn(), checked = game.isCheck();
        send('position startpos moves '+moves.join(' ')+'\ngo depth '+depth);
        let label;
        const reply = await until('bestmove ',line=>{
          const match = /depth (\d+) .*?score cp (-?\d+) .*?pv (\S+)/.exec(line);
          label = match && Number(match[1]) >= depth && !/bound/.test(line)
            ? {cp:Number(match[2]),move:match[3]} : null;
        });
        const uci = reply.split(' ')[1];
        const move = game.move({from:uci.slice(0,2),to:uci.slice(2,4),promotion:uci[4]});
        if (move.lan !== uci) throw Error('Invalid Stockfish move '+uci);
        moves.push(uci);
        if (!checked && !move.captured && !move.isEnPassant() && !move.promotion &&
            label?.move === uci && Math.abs(label.cp) <= 800) {
          rows.push([fen,turn === 'w' ? label.cp : -label.cp]);
        }
      }
      const result = game.isCheckmate() ? (game.turn()==='w'?'0-1':'1-0') :
        game.isDraw() ? '1/2-1/2' : '*';
      parentPort.postMessage({rows,result});
    }
  } finally { sf.stdin.end('quit\n'); }
}

function* openings() {
  for (let n=0;n<120;n++) {
    const path = local('../../assets/masters142/games-'+n+'.json');
    const games = JSON.parse(readFileSync(path,'utf8'));
    for (const [line] of games) {
      const moves = line.split(' ').slice(0,12);
      if (moves.length===12) yield moves;
    }
  }
}

function generate() {
  const {values:v}=parseArgs({options:{
    count:{type:'string',default:'100000'}, depth:{type:'string',default:'5'},
    jobs:{type:'string',default:String(Math.min(8,availableParallelism()))},
    stockfish:{type:'string'}, out:{type:'string',default:local('../data/selfplay.epd')}
  }});
  const count=Number(v.count), depth=Number(v.depth), jobs=Number(v.jobs);
  if (![count,depth,jobs].every(Number.isSafeInteger) || count<6 || count>500000 ||
      depth<1 || depth>30 || jobs<1 || jobs>64) throw Error('Expected --count 6..500000 --depth 1..30 --jobs 1..64');
  mkdirSync(dirname(v.out),{recursive:true,mode:0o700});
  if (existsSync(v.out)) throw Error('Output exists. Choose a new --out path.');
  const tmp=v.out+'.partial', fd=openSync(tmp,'wx',0o600);
  const book=openings(), workers=[], seen=new Set(), totals=[0,0];
  let games=0, finished=false, report=0;
  function finish(error) {
    if (finished) return;
    finished=true;
    for (const w of workers) w.postMessage(null);
    fsyncSync(fd);
    closeSync(fd);
    if (error) {
      console.error(error);
      process.exitCode=1;
    } else {
      linkSync(tmp,v.out);
      console.error('Saved',seen.size,'positions to',v.out,'from',games,'games at depth',depth);
    }
    unlinkSync(tmp);
  }
  function next(w) {
    const opening=book.next();
    if (opening.done) return finish(Error('Opening pool exhausted'));
    w.postMessage(opening.value);
  }
  for(let i=0;i<jobs;i++) {
    const worker=new Worker(new URL(import.meta.url),{workerData:{depth,stockfish:v.stockfish}});
    workers.push(worker);
    worker.on('error',finish);
    worker.on('exit',()=>{if(!finished) finish(Error('Worker exited early'));});
    worker.on('message',({rows,result})=>{
      if(finished) return;
      games++;
      let chunk='';
      for (const [fen,cp] of rows) {
        const key=fen.split(' ',4).join(' '), side=Number(key.includes(' b '));
        if (totals[side]>=Math.floor((count+1-side)/2) || seen.has(key)) continue;
        totals[side]++;
        seen.add(key);
        chunk+=fen+' | '+cp+' | '+result+'\n';
      }
      writeFileSync(fd,chunk);
      if (seen.size>=report) {
        console.error(new Date().toISOString(),seen.size+'/'+count,'after',games,'games');
        report+=5000;
      }
      if (seen.size===count) finish();
      else next(worker);
    });
    next(worker);
  }
}
if (isMainThread) generate();
else await play(workerData);
