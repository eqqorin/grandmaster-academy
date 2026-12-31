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
 await db.exec('alter table academy.fair_checks126 add column engine_version text');
 const start=latest.indexOf('create or replace function academy.fair_dashboard126');
 const end=latest.indexOf('-- Require the exact build on both halves');
 assert.ok(start>=0&&end>start);
 await db.exec(latest.slice(start,end));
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
 await reject('scan',{id:game,engine:'legacy',depth:9,white:stats,black:stats});
 await reject('scan',{id:game,engine:'stockfish-19.0.2-lite-single',depth:9,white:{...stats,matched:8},black:stats});
 if(process.env.FAIR_BROWSER==='1'){
  const {chromium}=await import('playwright');
  const browser=await chromium.launch();
  try{
   for(const width of [390,1366]){
    const page=await browser.newPage({viewport:{width,height:850}});
    page.setDefaultTimeout(6000);
    page.on('pageerror',error=>console.error(error.message));
    await page.exposeFunction('callFixture',call);
    const files={
     '/':'<details id="panel" open><button id="openFair126">Open</button></details><dialog id="fair126"></dialog><script type="module" src="/fair126.js"></script>',
     '/bindings218.js':'export const onDashboard=fn=>fn(document.querySelector("#panel"))',
     '/gallery.js':'export const rpc=(_,args)=>window.callFixture(args.op,args.payload);export const renderBoard=()=>{}',
     '/account.js':'export const signedIn=()=>true'
    };
    for(const path of ['fair126.js','fair-report186.js','assets/chess.mjs'])files['/'+path]=readFileSync(path,'utf8');
    await page.route('**/*',route=>{
     const path=new URL(route.request().url()).pathname;
     return Object.hasOwn(files,path)?route.fulfill({body:files[path],contentType:path==='/'?'text/html':'text/javascript'}):route.abort();
    });
    await page.goto('https://fixture.invalid/');
    await page.locator('#openFair126').click();
    if(width===390){
     await page.locator('details.game126 summary').first().click();
     await page.getByRole('button',{name:'Mark reviewed',exact:true}).click();
     await page.getByText('Marked reviewed. No penalty applied.',{exact:true}).waitFor();
    }
    await page.getByLabel('Filter rated games').selectOption('reviewed');
    await page.locator('details.game126 summary').filter({hasText:'Fixture0 vs Fixture1'}).waitFor();
    await page.getByLabel('Close fair play').click();
    await page.locator('#fair126').waitFor({state:'hidden'});
    await page.close();
    console.log('PASS review UI width',width);
   }
  }finally{await browser.close()}
 }else assert.equal((await call('review',{id:game})).ok,true);
 assert.equal((await call('dashboard',{filter:'pending',page:0})).pending,0);
 await new Promise(r=>setTimeout(r,10));
 assert.equal((await call('scan',{id:game,engine:'stockfish-19.0.2-lite-single',depth:9,white:stats,black:stats})).ok,true);
 assert.equal((await call('dashboard',{filter:'pending',page:0})).pending,1);
 await db.exec('reset role');
 const saved=(await db.query('select reporter,subject from academy.fair_reports126')).rows;
 assert.deepEqual(saved,[{reporter:'u:'+users[0],subject:'u:'+users[1]}]);
 assert.deepEqual((await db.query('select rating from academy.players order by id')).rows.map(x=>x.rating),[800,800,800]);
 console.log('PASS actual fair-play RPC: participant-only report, duplicate protection, session check, admin access, bounded scans, re-review and no rating penalties.');
}finally{await db.close()}
