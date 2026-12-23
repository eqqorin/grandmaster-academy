// Test every independently verified alternate mate against the real RPC.
// Isolated PGlite only. Do not use real profiles or rankings.
import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {Chess} from '../assets/chess.mjs';
const rows=JSON.parse(readFileSync('assets/problems.json','utf8'));
const sql=readFileSync('supabase/migrations/20261223061901_rush_fair183.sql','utf8');
test('all alternate mates score, duplicate positions cannot recur, and private solution data is inaccessible',async()=>{
 const db=new PGlite();
 try{
  await db.exec("create schema auth;create schema academy;create role anon;create role authenticated;create table auth.users(id uuid primary key default gen_random_uuid(),email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql as 'select id from auth.users limit 1';create table academy.players(id text primary key,handle text,rating int);create table academy.player_regions(user_id uuid,code text);insert into auth.users(email_confirmed_at) values(now());insert into academy.players select 'u:'||id,'Fixture',800 from auth.users;");
  await db.exec(readFileSync('supabase/migrations/202612190005_rush.sql','utf8'));
  await db.exec(execFileSync('node',['tools/rush-bank.mjs'],{encoding:'utf8',maxBuffer:8*1024*1024}));
  await db.exec(readFileSync('supabase/migrations/202612190006_phases.sql','utf8'));
  await db.exec(sql);
  const expected=[];
  for(const [puzzle_id,root_fen,solution] of rows){
    const g=new Chess(root_fen);
    for(let ply=0;ply<solution.length;ply++){
      if(ply%2===0)for(const move of g.moves({verbose:true}))if(move.san.endsWith('#')&&move.lan!==solution[ply])expected.push({puzzle_id,ply,move_uci:move.lan,root_fen,solution});
      g.move(solution[ply]);
    }
  }
  const actual=(await db.query('select puzzle_id,ply,move_uci,root_fen,solution from academy.rush_alt_mates183')).rows;
  const order=(a,b)=>a.puzzle_id.localeCompare(b.puzzle_id)||a.ply-b.ply||a.move_uci.localeCompare(b.move_uci);
  assert.deepEqual(actual.sort(order),expected.sort(order));assert.equal(actual.length,38);
  await db.exec('set role authenticated');
  await assert.rejects(db.query('select move_uci from academy.rush_alt_mates183'),/permission/);
  await assert.rejects(db.query("update academy.rush_alt_mates183 set move_uci='a1a2'"),/permission/);
  await db.exec('reset role;set role anon');
  await assert.rejects(db.query("select public.rush_play('start','3')"),/permission/);
  await db.exec('reset role');
  async function call(action,r={},move=null){
    await db.exec('set role authenticated');
    try{return (await db.query('select public.rush_play($1,$2,$3,$4,$5) v',[action,'survival:mixed',r.id??null,r.seq??null,move])).rows[0].v}
    finally{await db.exec('reset role')}
  }
  for(const a of actual){
    const r=await call('start');
    // Fixture-only set-up of the exact puzzle/ply; the scored move itself
    // is submitted by an authenticated player through the unmodified RPC.
    await db.query("update academy.rush_runs set seen=array[$2]::text[],ply=$3,touched=now()-interval '1 second' where id=$1",[r.id,a.puzzle_id,a.ply]);
    const scored=await call('move',r,a.move_uci);
    assert.equal(scored.score,1,a.puzzle_id+' '+a.move_uci);assert.equal(scored.strikes,0);assert.equal(scored.result,'solved');
    assert.match((await call('move',r,a.move_uci)).error,/Run changed/);
    assert.equal((await call('finish',scored)).status,'done');
    await db.query("update academy.rush_runs set started=now()-interval '2 minutes' where id=$1",[r.id]);
  }
  const dupe=(await db.query('select array_agg(id order by id) ids from academy.rush_bank group by position_key183 having count(*)>1')).rows;
  assert.equal(dupe.length,1);assert.equal(dupe[0].ids.length,2);
  const [current,remaining]=dupe[0].ids,seq=rows.find(r=>r[0]===current);
  const g=new Chess(seq[1]),wrong=g.moves({verbose:true}).find(m=>m.lan!==seq[2][0]&&!m.san.endsWith('#'));
  assert.ok(wrong);
  const r=await call('start');
  const seen=rows.map(p=>p[0]).filter(id=>id!==remaining&&id!==current).concat(current);
  await db.query("update academy.rush_runs set seen=$2::text[],ply=0,touched=now()-interval '1 second' where id=$1",[r.id,seen]);
  const done=await call('move',r,wrong.lan);
  assert.equal(done.status,'done');assert.equal(done.strikes,1);
  assert.equal((await db.query('select rating from academy.players')).rows[0].rating,800);
  console.log('PASS 38 alternate mates at exact legal plies; repeated position cannot be dealt again; original ratings and access boundaries preserved');
 }finally{await db.close()}
});
