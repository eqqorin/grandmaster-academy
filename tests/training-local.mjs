import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { Chess } from '../assets/chess.mjs';

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), 'gma-training-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  return dir;
}

test('offline Stockfish self-play writes exactly the requested quiet positions', t => {
  const out = join(scratch(t), 'local.epd');
  const args = ['engine-core/scripts/generate_dataset.mjs', '--jobs', '1', '--depth', '1',
    '--count', '21', '--out', out];
  const run = spawnSync(process.execPath, args, {encoding:'utf8', timeout:90000});
  assert.equal(run.status, 0, run.stderr);
  const data = readFileSync(out, 'utf8');
  const keys = new Set();
  let white = 0;
  for (const line of data.trim().split('\n')) {
    const [fen, cp, result] = line.split(' | ');
    const game = new Chess(fen);
    assert.equal(game.isCheck(), false);
    assert.equal(game.isGameOver(), false);
    assert.ok(Number(fen.split(' ')[5]) >= 7);
    assert.ok(Number.isInteger(Number(cp)) && Math.abs(Number(cp)) <= 800);
    assert.ok(['*','1-0','0-1','1/2-1/2'].includes(result));
    keys.add(fen.split(' ',4).join(' '));
    if (game.turn() === 'w') white++;
  }
  assert.equal(keys.size, 21);
  assert.equal(white, 11);
  assert.notEqual(spawnSync(process.execPath, args).status, 0);
  assert.equal(readFileSync(out, 'utf8'), data);
});

// Stub psql so even the integration test never connects to a database.
test('direct Supabase loading matches EPD training and rejects SQL failure',
  {skip:process.platform === 'win32'}, t => {
    const dir = scratch(t);
    const stub = join(dir,'psql');
    const rows = [], lines = [];
    for (const [i, cp] of [-100,0,100].entries()) {
      for (const side of ['w','b']) {
        const pawn = ['P7','1P6','2P5'][i];
        const fen = '4k3/8/8/8/8/8/'+pawn+'/4K3 '+side+' - - 0 6';
        rows.push({fen, score_cp:side==='w'?cp:-cp, ply:10+Number(side==='b'),
          best_move:side==='w'?'e1e2':'e8e7', game_result:null});
        lines.push(fen+' | '+cp+' | *');
      }
    }
    const file = join(dir,'sample.epd');
    writeFileSync(file,lines.join('\n'));
    writeFileSync(stub,`#!/bin/sh
test "$PGOPTIONS" = "-c default_transaction_read_only=on" || exit 1
case "$*" in *export-training-data.sql) ;; *) exit 1 ;; esac
cat <<'JSON'
${rows.map(r=>JSON.stringify(r)).join('\n')}
JSON
exit "$TEST_STATUS"
`,{mode:0o700});
    const tune = (source,code=0) => spawnSync('cargo',
      ['run','--quiet','--locked','--manifest-path','engine-core/Cargo.toml','--bin','texel_tune',
       '--',source,'--threads','1','--epochs','2'],
      {encoding:'utf8', env:{...process.env, PATH:dir+':'+process.env.PATH, TEST_STATUS:String(code)}});
    const fromFile = tune(file), fromDB = tune('--supabase');
    assert.equal(fromFile.status,0,fromFile.stderr);
    assert.equal(fromDB.status,0,fromDB.stderr);
    assert.match(fromDB.stdout,/pub const PARAMS: EvalParams/);
    assert.equal(fromDB.stdout,fromFile.stdout);
    assert.equal(fromDB.stderr.slice(fromDB.stderr.indexOf('train=')),fromFile.stderr);
    const failed = tune('--supabase',1);
    assert.notEqual(failed.status,0);
    assert.equal(failed.stdout,'');
  });
