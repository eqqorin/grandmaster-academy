import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { once } from 'node:events';
const launch=promisify(execFile);
const run=(args)=>launch('k6',args,{timeout:30000,env:{PATH:process.env.PATH,HOME:process.env.HOME,
  K6_NO_USAGE_REPORT:'true',K6_NO_COLOR:'true',NO_PROXY:'127.0.0.1'}});
test('P0 refuse missing staging config and a load run in simulation',async()=>{
  await assert.rejects(run(['inspect','load/academy.js']),/Require isolated/);
  await assert.rejects(run(['inspect','-e','QA_SIM=1','-e','PROFILE=load','load/academy.js']),/Loopback only/);
});
test('P0/P1 synthetic RPC and Edge contracts, including an HTTP 200 with a bad receipt',async()=>{
  let fail=false,note='',counts={};
  const server=http.createServer(async (req,res)=>{
    const chunks=[];for await (const chunk of req)chunks.push(chunk);
    const data=JSON.parse(Buffer.concat(chunks).toString());
    const edge=req.url==='/functions/v1/pgn-feedback',op=edge?'edge':data.op;
    counts[op]=(counts[op]||0)+1;
    const args=edge?data:data.args;
    const good=req.method==='POST'&&req.headers.authorization==='Bearer loopback-only'&&
      (op==='read'?req.url==='/rest/v1/rpc/academy_records245':
        (edge||req.url==='/rest/v1/rpc/academy_sync246')&&args.owner.endsWith('0001')&&!!args.key&&
        (op==='puzzle'?args.data.solved&&args.data.moves[0]==='h5f7':
        args.data.moves.length===7&&args.data.moves.at(-1).san==='Qxf7#'&&
        (!edge||(args.data.feedback.version===1&&args.data.result==='1-0'))));
    if(op==='review'||edge)note=args.data.summary;
    res.writeHead(good?200:422,{'Content-Type':'application/json'});
    res.end(JSON.stringify(op==='read'?{progress:{total_lessons:20},solved:1,due:null,notes:[{advice:note}]}:
      {ack:fail&&op==='puzzle'?'wrong':args.key}));
  });
  server.listen(18746,'127.0.0.1');
  await once(server,'listening');
  try {
    const args=['run','-q','--address=','-e','QA_SIM=1'];
    await run([...args,'load/academy.js']);
    await run([...args,'-e','REVIEW_PATH=edge','load/academy.js']);
    assert.deepEqual(counts,{puzzle:4,review:2,read:4,edge:2});
    fail=true;
    await assert.rejects(run([...args,'load/academy.js']),e=>e.code===99&&/bad_receipt/.test(e.stdout+e.stderr));
  }finally{server.close();}
});

test('P1 inspect 500-VU schedule and fixture cardinality without making any requests',async()=>{
  const { mkdtemp,writeFile,rm }=await import('node:fs/promises');
  const { tmpdir }=await import('node:os');
  const { join }=await import('node:path');
  const dir=await mkdtemp(join(tmpdir(),'academy-dry-'));
  try {
    const fixture=join(dir,'fake.json'), project='x'.repeat(20);
    const users=Array.from({length:500},(_,i)=>({id:'00000000-0000-4000-8000-'+String(i+1).padStart(12,'0'),
      kind:'synthetic-member',access_token:'dummy-for-offline-inspection-only-xxxxxxxxx'+i}));
    await writeFile(fixture,JSON.stringify({project,users}));
    const cmd=['inspect','-e','QA_REF='+project,'-e','PROFILE=load','-e','QA_PUBLISHABLE_KEY=sb_publishable_dummy',
     '-e','RUN_ID=dry-run','-e','QA_WRITES=isolated-fixtures','-e','QA_USERS='+fixture,'load/academy.js'];
    const {stdout}=await run(cmd);
    const opts=JSON.parse(stdout), plan=opts.scenarios.academy;
    assert.equal(plan.executor,'ramping-vus');
    assert.deepEqual(plan.stages.map(s=>s.target),[100,100,250,500,500,0]);
    assert.ok(['5m0s','300s'].includes(plan.stages[4].duration));
    users[100]=users[0];
    await writeFile(fixture,JSON.stringify({project,users}));
    await assert.rejects(run(cmd),/distinct synthetic member/);
  } finally { await rm(dir,{recursive:true,force:true}); }
});
