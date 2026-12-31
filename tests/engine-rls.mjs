// Run only in disposable embedded PostgreSQL. No database connection string.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
const db = new PGlite();
async function query(sql) { return (await db.query(sql)).rows; }
await db.exec(`
create role authenticated;
create role anon;
create schema auth;
create schema academy;
create schema gma_access;
grant usage on schema gma_access to authenticated;
create function auth.uid() returns uuid language sql as $$select '00000000-0000-4000-8000-000000000001'::uuid$$;
create function gma_access.valid_user() returns boolean language sql as $$select current_setting('test.valid')='yes'$$;
create function gma_access.record_admin() returns boolean language sql as $$select current_setting('test.admin')='yes'$$;
create function academy.consume(text,integer,interval) returns boolean language sql as $$select true$$;
create table academy.players(id text primary key, rating int);
insert into academy.players values('u:'||auth.uid(),1480);
create table academy.games(id uuid,w text,b text,kind text,rated boolean,result text,moves text[]);
insert into academy.games
 select ('11111111-2222-4333-8444-00000000000'||i)::uuid,'u:'||auth.uid(),'bot:boss','bot',false,
 (array['1-0','0-1','1/2-1/2'])[i],array_fill('a2a3'::text,array[6]) from generate_series(1,3) i;
`);
const dir = 'supabase/migrations/';
await db.exec(readFileSync(dir+'20261231103611_engine_evaluations.sql','utf8'));
const filenames = readdirSync(dir).filter(n=>/_engine_(active_learning|performance_stats)\.sql$/.test(n)).sort();
assert.equal(filenames.length,2);
for (const name of filenames) await db.exec(readFileSync(dir+name,'utf8'));
const fen='rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
const pair = (f=fen,cp=60) => `select public.collect_engine_pair('${f}',-60,${cp},'1-0','gma-engine-v1.0-nnue','Stockfish 19 Lite',4,16,'c7c5')`;
const bot = (id=1,result='1-0',loss=90,moves=3) => `select public.engine_bot_result('11111111-2222-4333-8444-00000000000${id}',
 'gma-engine-v1.0-nnue','GM Boss','${result}','b',${loss},${moves})`;
const stats = 'select public.admin_engine_stats() data';
const deny = async sql => assert.rejects(query(sql),e=>e.code==='42501');
await db.exec("set test.admin='no'; set test.valid='no'; set role anon;");
for (const sql of [pair(),bot(),stats]) await deny(sql);
await db.exec('set role authenticated');
await deny(pair());
await db.exec("set test.valid='yes'");
for(const t of ['active_learning_queue','engine_evaluations','engine_bot_results','engine_performance_stats']) {
  await deny('select * from academy.'+t);
}
await deny(stats);
await query(pair(fen,59));
await query(pair('7k/8/8/8/3p4/4P3/8/4K3 w - - 0 1'));
await query(pair('7k/8/8/8/8/8/4r3/4K3 w - - 0 1'));
await query(pair(fen+' email'));
await query(pair());
await query(pair(fen.replace('0 1','3 8')));
await deny(bot(4));
await deny(bot(1,"0-1"));
await query(bot());
await query(bot());
await query(bot(2,'0-1',10,1));
await query(bot(3,'1/2-1/2',0,0));
await db.exec("set test.admin='yes'");
const rows = (await query(stats))[0].data;
assert.equal(rows.length,1);
assert.deepEqual([rows[0].games,rows[0].acpl,rows[0].estimated_elo,rows[0].tier_min,rows[0].wins,rows[0].losses,rows[0].draws],[3,25,1450,1400,1,1,1]);
await db.exec("set test.valid='no'");
await deny(stats);
await db.exec('reset role');
assert.deepEqual(await query('select score_cp from academy.engine_evaluations'),[{score_cp:-60}]);
await db.exec('set role gma_trainer');
assert.deepEqual(await query('select reference_eval_cp from academy.active_learning_queue'),[{reference_eval_cp:60}]);
await deny('delete from academy.active_learning_queue');
await deny('select * from academy.engine_bot_results');
await db.close();
console.log('Telemetry migrations, grants, role isolation, deduplication and performance estimates passed.');
