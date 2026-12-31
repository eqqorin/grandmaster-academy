// Execute the actual repository fair-play RPCs against a disposable DB.
// No production credentials, migrations, users, reports, or games are touched.
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const db=new PGlite();
const users=['00000000-0000-4000-8000-000000000111','00000000-0000-4000-8000-000000000112','00000000-0000-4000-8000-000000000113'];
const sessions=['00000000-0000-4000-8000-000000000121','00000000-0000-4000-8000-000000000122','00000000-0000-4000-8000-000000000123'];
const game='00000000-0000-4000-8000-000000000131',live='00000000-0000-4000-8000-000000000132';
const read=name=>readFileSync('supabase/migrations/'+name,'utf8');
const base=read('202612210027_fair126.sql'),latest=read('20261222013300_fair133.sql');
try{
 await db.exec(`
 create role anon;create role authenticated;create role service_role;
 create schema academy;create schema auth;create schema academy_shorts;
 grant usage on schema academy,auth to authenticated;
 create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
 create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
 create table auth.users(id uuid primary key,email_confirmed_at timestamptz,deleted_at timestamptz,is_anonymous boolean,banned_until timestamptz);
 create table auth.sessions(id uuid primary key,user_id uuid references auth.users(id));
 create table academy.dashboard_admins(user_id uuid primary key);
 create table academy.players(id text primary key,handle text,rating int default 800);
 create table academy.games(id uuid primary key,w text,b text,stamp timestamptz default clock_timestamp(),result text,reason text,seconds int,inc int,delta int,moves text[],rated boolean);
 create table academy.fair_play_moves(game_id uuid,ply int,recorded_at timestamptz,white_ms int,black_ms int);
 create table academy.rush_runs(player text,started timestamptz,id uuid,touched timestamptz,revision int,ended timestamptz,deadline timestamptz,score int);
 create table academy_shorts.runs(uid uuid,day date,slot int,ms int,ply int,failed boolean);
 create table academy_shorts.posts(day date,slot int,puzzle text,line text[]);
 `);
 for(let i=0;i<users.length;i++){
  await db.query('insert into auth.users values($1,now(),null,false,null)',[users[i]]);
  await db.query('insert into auth.sessions values($1,$2)',[sessions[i],users[i]]);
  await db.query('insert into academy.players(id,handle) values($1,$2)',['u:'+users[i],'Fixture'+i]);
 }
 await db.query('insert into academy.dashboard_admins values($1)',[users[2]]);
 for(const [id,result] of [[game,'1-0'],[live,null]])await db.query('insert into academy.games(id,w,b,result,reason,seconds,inc,delta,moves,rated) values($1,$2,$3,$4,$5,300,0,16,array_fill(\'e2e4\'::text,array[32]),true)',[id,'u:'+users[0],'u:'+users[1],result,'Checkmate']);
 await db.exec(base);
 const worker=read('202612220028_fair_worker129.sql');
 await db.exec(worker.slice(0,worker.indexOf('create view academy.fair_eligible129')));
 await db.exec(`
   alter table academy.fair_queue129 add column selected_plies int[], add column game_version text;
   create function public.fair_worker129(uuid,jsonb) returns jsonb language sql as $$select null::jsonb$$;
   create table public.support_tickets(category text constraint support_tickets_category_check
     check(category in ('Bug Report','Stockfish / Board Issue','Account Help','General Feedback')));
   insert into public.support_tickets values ('Stockfish / Board Issue');`);
 await db.exec('begin;'+latest+';commit;');
 await db.query("insert into academy.fair_queue129(game_id,claimed,done) values($1,true,1)",[game]);
 await db.exec(read('20261231120146_crownforge_site.sql'));
 assert.deepEqual((await db.query('select claimed,done from academy.fair_queue129')).rows,[{claimed:false,done:0}]);
 await db.exec("insert into public.support_tickets values ('Crownforge / Board Issue')");
 await assert.rejects(db.query("insert into public.support_tickets values ('Unknown category')"));
 assert.equal((await db.query("select has_function_privilege('authenticated','public.fair_worker129(uuid,jsonb,text)','EXECUTE') x")).rows[0].x,false);
 assert.equal((await db.query("select has_function_privilege('service_role','public.fair_worker129(uuid,jsonb,text)','EXECUTE') x")).rows[0].x,true);
 assert.equal((await db.query("select public.fair_worker129(null,null,'stockfish-19.0.2-lite-single') x")).rows[0].x,false);
 await db.query("insert into academy.fair_probe133 values ($1,now()+interval '1 minute')",[game]);
 assert.deepEqual((await db.query("select public.fair_worker129($1,null,'crownforge-v1-d4') x",[game])).rows[0].x,{probe:true});
 const as=async(i,session=sessions[i])=>{
  await db.exec('reset role;set role authenticated');
  await db.query("select set_config('request.jwt.claims',$1,false)",[JSON.stringify({sub:users[i],session_id:session})]);
 };
 const call=async(op,payload)=> (await db.query('select public.academy_fair126($1,$2::jsonb) x',[op,JSON.stringify(payload)])).rows[0].x;
 const reject=async(op,payload)=>assert.rejects(call(op,payload));
 assert.equal((await db.query("select has_function_privilege('anon','public.academy_fair126(text,jsonb)','EXECUTE') x")).rows[0].x,false);
 await as(0);
 await reject('dashboard',{filter:'all',page:0});
 await reject('game',{id:game});
 await reject('review',{id:game});
 await reject('report',{id:live});
 await reject('report',{id:game,subject:users[2]});
 assert.equal((await call('report',{id:game})).ok,true);
 assert.equal((await call('report',{id:game})).ok,true);
 await assert.rejects(db.query('select * from academy.fair_reports126'));
 await as(2);await reject('report',{id:game});
 const first=await call('dashboard',{filter:'pending',page:0});
 assert.equal(first.pending,1);assert.equal(first.games[0].id,game);
 assert.ok(first.games[0].flags.includes('blackReport'));
 await as(0,sessions[1]);await reject('report',{id:game});
 await as(2);
 const stats={checked:6,matched:4,critical:2,criticalMatched:1};
 await reject('scan',{id:game,engine:'crownforge-v1-d4',depth:9,white:stats,black:stats});
 await reject('scan',{id:game,engine:'legacy',depth:4,white:stats,black:stats});
 await reject('scan',{id:game,engine:'crownforge-v1-d4',depth:4,white:{...stats,matched:8},black:stats});
 assert.equal((await call('review',{id:game})).ok,true);
 assert.equal((await call('dashboard',{filter:'pending',page:0})).pending,0);
 await new Promise(r=>setTimeout(r,10));
 assert.equal((await call('scan',{id:game,engine:'crownforge-v1-d4',depth:4,white:stats,black:stats})).ok,true);
 assert.equal((await call('dashboard',{filter:'pending',page:0})).pending,1);
 await db.exec('reset role');
 const saved=(await db.query('select reporter,subject from academy.fair_reports126')).rows;
 assert.deepEqual(saved,[{reporter:'u:'+users[0],subject:'u:'+users[1]}]);
 assert.deepEqual((await db.query('select rating from academy.players order by id')).rows.map(x=>x.rating),[800,800,800]);
 console.log('PASS actual fair-play RPC: participant-only report, duplicate protection, session check, admin access, bounded scans, re-review and no rating penalties.');
}finally{await db.close()}
