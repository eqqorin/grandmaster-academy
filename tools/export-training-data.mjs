// Server-side CLI only. psql authenticates through its usual libpq settings.
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { open, unlink, link } from 'node:fs/promises';
import { parseArgs } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Chess } from '../assets/chess.mjs';

const outcomes = new Map([['1-0','1-0'],['0-1','0-1'],['1/2-1/2','1/2-1/2'],
  ['1','1-0'],['0','0-1'],['0.5','1/2-1/2'],['*','*']]);

export function normalize(row, pov) {
  const {fen, score_cp: cp, best_move: uci, ply} = row;
  if (typeof fen !== 'string' || fen.length > 160 || !Number.isSafeInteger(ply) || ply < 8 ||
      !Number.isInteger(cp) || Math.abs(cp) > 800 || row.mate_in != null ||
      (row.multi_pv != null && row.multi_pv !== 1) ||
      !/^[a-h][1-8][a-h][1-8]$/.test(uci) || typeof uci !== 'string') return;
  const fields = fen.split(' ');
  if (fields.length !== 6 || !/^[0-9]{1,9}$/.test(fields[4]) || Number(fields[4]) >= 100 ||
      !/^[1-9][0-9]{0,8}$/.test(fields[5])) return;
  const fullPly = 2 * (Number(fields[5]) - 1) + Number(fields[1] === 'b');
  if (fullPly < 8) return;
  const result = outcomes.get(String(row.game_result ?? '*'));
  if (!result) return;
  let game;
  try { game = new Chess(fen); } catch { return; }
  const side = game.turn(), other = side === 'w' ? 'b' : 'w';
  if (game.isCheck() || game.isInsufficientMaterial() ||
      game.isAttacked(game.findPiece({type:'k',color:other})[0],side)) return;
  const move = game.moves({square:uci.slice(0,2), verbose:true}).find(m => m.lan === uci);
  if (!move || move.captured || move.promotion || move.isEnPassant()) return;
  const whiteCp = (pov === 'stm' && side === 'b') ? -cp : cp;
  const bucket = (side === 'b' ? 3 : 0) + (whiteCp < -60 ? 0 : whiteCp > 60 ? 2 : 1);
  const canonical = game.fen();
  return {key:canonical.split(' ',4).join(' '), bucket,
    line:canonical + ' | ' + whiteCp + ' | ' + result + '\n'};
}

// Six independent bounded reservoirs, one for each turn and white score band.
// SQL has already selected one label per position. Recheck normalized FENs
// here because an EP target can be present without a legal EP capture.
export async function sample(input, pov, limit) {
  const bins = Array.from({length:6},()=>[]);
  const seen = Array(6).fill(0), selected = new Set();
  let seed = 0x676d6104, read = 0;
  const capacity = Math.ceil(limit / 6);
  for await (const line of createInterface({input,crlfDelay:Infinity})) {
    if (!line.trim()) continue;
    read++;
    const row = normalize(JSON.parse(line),pov);
    if (!row || selected.has(row.key)) continue;
    const i = row.bucket, bin = bins[i];
    seen[i]++;
    let index = bin.length;
    if (index >= capacity) {
      seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
      index = Math.floor((seed/4294967296) * seen[i]);
      if (index >= capacity) continue;
      selected.delete(bin[index].key);
    }
    bin[index] = row;
    selected.add(row.key);
  }
  const quota = Math.min(...bins.map(b=>b.length));
  return {bins, read, seen, count:Math.min(limit,6*quota)};
}

async function save(out, data) {
  if (!data.count) throw new Error('No balanced dataset. All six turn/score groups need quiet positions.');
  // The native tuner consumes stdout directly without persisting DB rows.
  if (out === '-') {
    for (let i=0; i<data.count; i++) {
      if (!process.stdout.write(data.bins[i%6][Math.floor(i/6)].line)) {
        await once(process.stdout,'drain');
      }
    }
    return;
  }
  const temp = out + '.tmp-' + process.pid;
  const file = await open(temp,'wx',0o600);
  try {
    let chunk = '';
    for (let i=0; i<data.count; i++) {
      chunk += data.bins[i%6][Math.floor(i/6)].line;
      if (chunk.length >= 65536) { await file.writeFile(chunk); chunk=''; }
    }
    if (chunk) await file.writeFile(chunk);
    await file.sync();
    await file.close();
    await link(temp,out); // atomic, never replace a previous dataset
  } finally {
    await file.close();
    await unlink(temp);
  }
}

async function main() {
  const {values:v} = parseArgs({ options:{
    source:{type:'string',default:'academy'}, stdin:{type:'boolean'}, out:{type:'string'},
    pov:{type:'string'}, limit:{type:'string',default:'500000'}
  }});
  const limit = Number(v.limit);
  if (!v.out || !['academy','public'].includes(v.source) ||
      !Number.isInteger(limit) || limit < 6 || limit > 500000) {
    throw new Error('Use --out PATH [--limit 6..500000] [--source academy|public] [--stdin]');
  }
  const pov = v.pov ?? (v.source === 'academy' ? 'stm' : undefined);
  if (!['white','stm'].includes(pov) || (!v.stdin && v.source === 'academy' && pov !== 'stm')) {
    throw new Error('Use --pov white or --pov stm for public data. Academy scores are side-to-move.');
  }
  let child, success;
  if (!v.stdin) {
    const sql = v.source === 'academy' ? 'export-training-data.sql' : 'export-evaluated-positions.sql';
    const path = fileURLToPath(new URL('../supabase/queries/'+sql,import.meta.url));
    child = spawn('psql',['-X','-qAt','-v','ON_ERROR_STOP=1','-v','FETCH_COUNT=4096','-f',path],
      {stdio:['ignore','pipe','inherit'],env:{...process.env,PGOPTIONS:'-c default_transaction_read_only=on'}});
    success = new Promise(resolve=>{
      child.once('error',e=>resolve(e));
      child.once('close',code=>resolve(code===0 ? null : new Error('psql failed, export discarded')));
    });
  }
  try {
    const data = await sample(child?.stdout ?? process.stdin,pov,limit);
    const error = await success;
    if (error) throw error;
    console.error(JSON.stringify({candidates:data.read,eligibleByGroup:data.seen,exported:data.count}));
    await save(v.out,data);
  } finally { if (child?.exitCode === null) child.kill(); }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(e=>{ console.error(e.message); process.exitCode=1; });
}
