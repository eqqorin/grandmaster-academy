// Synthetic keys only. Neither the worker nor these tests fall back to global fetch.
import assert from 'node:assert/strict';
import {mailJob265,rawMail265} from '../mailer265.mjs';
import {campaignCopy} from '../campaigns265.mjs';

const env={
  GMA_MAIL_SENDER:'academy@example.invalid',
  SUPABASE_URL:'https://fixture.supabase.co',SUPABASE_SERVICE_ROLE_KEY:'fixture-service-secret',
  GMA_MAIL_JOB_TOKEN:'job-test-placeholder-'.repeat(2),GMA_MAIL_ARMED:'yes',
  GMA_MAIL_CLIENT_ID:'fixture-client-id',GMA_MAIL_CLIENT_SECRET:'fixture-client-secret',
  GMA_MAIL_REFRESH_TOKEN:'fixture-refresh-value'
};
const id='00000000-0000-4000-8000-000000000001';
const token='00000000-0000-4000-8000-000000000002';
const row={id,kind:'welcome',recipient:'learner+example@example.invalid',token};
const sender=env.GMA_MAIL_SENDER;
const api={
  token:'https://oauth2.googleapis.com/token',
  user:'https://openidconnect.googleapis.com/v1/userinfo',
  send:'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',
  rpc:env.SUPABASE_URL+'/rest/v1/rpc/academy_mail_worker265'
};
const decoded=raw=>{
  assert.match(raw,/^[a-zA-Z0-9_-]+$/);
  const [head,body]=Buffer.from(raw,'base64url').toString('utf8').split('\r\n\r\n');
  assert.ok(body.split('\r\n').every(line=>line.length<=76));
  return {head,body:Buffer.from(body,'base64').toString('utf8')};
};
for(const kind of ['welcome','game','due','weekly','parent']){
  const copy=campaignCopy(kind);
  const {head,body}=decoded(rawMail265({...row,kind,from:'other@example.invalid'},sender));
  assert.equal(head.split('\r\n').filter(h=>h.startsWith('From:')).length,1);
  assert.ok(head.startsWith('From: GM Academy <'+sender+'>\r\n'));
  assert.ok(head.includes('To: <'+row.recipient+'>\r\n'));
  assert.ok(head.includes('Subject: '+copy.subject+'\r\n'));
  assert.doesNotMatch(head,/\n(?:Bcc|Cc|Reply-To):/i);
  assert.ok(body.startsWith(copy.body+'\r\n'));
  assert.deepEqual(body.match(/https:\/\/\S+/g),['https://gmacademy.app'+copy.path,
    'https://gmacademy.app/email-preferences/#'+token]);
  assert.ok(!body.includes(id)&&!body.includes(row.recipient));
}
for(const recipient of ['', 'a@example.invalid\r\nBcc: x@example.invalid','x@acme.invalid,other@acme.invalid',
    'a@b.invalid;other@x.invalid','a@@example.org','display <a@b.org>','a..b@test.invalid','a@-x.test','a@host','a@test.invalid\n']){
  assert.throws(()=>rawMail265({...row,recipient},sender));
}
for(const override of [{kind:'other'},{token:'not-a-token'},{token:token+'?tracking=1'}])assert.throws(()=>rawMail265({...row,...override},sender));

async function run(opts={}){
  const calls=[],scopes=[],rpc=[],mails=[];
  const config={...env,...opts.env};
  const request=new Request('https://mail.test.invalid/',{
    method:opts.method||'POST',headers:{authorization:'Bearer fixture-gateway',
      'x-mail-job':'Bearer '+env.GMA_MAIL_JOB_TOKEN,...opts.headers}
  });
  const fake=async(url,init)=>{
    calls.push(url);scopes.push({url,init});
    if(url===api.rpc){
      const d=JSON.parse(init.body);
      rpc.push(d);
      if(d.op==='take')return Response.json(opts.empty?null:{id});
      if(d.op==='confirm')return Response.json(opts.cancel?null:{...row,...opts.row});
      if(d.op==='finish')return Response.json({ok:!opts.lostFinish});
    }
    if(url===api.token)return Response.json({access_token:'fixture-google-access',token_type:'Bearer'},
      {status:opts.denyToken?401:200});
    if(url===api.user)return Response.json({email:sender.toLowerCase(),email_verified:true,...opts.user});
    if(url===api.send){
      mails.push(JSON.parse(init.body));
      if(opts.timeout)throw new Error('connection interrupted');
      return Response.json(opts.payload??{id:'fixture-response'}, {status:opts.http||200});
    }
    throw new Error('Unknown URL');
  };
  const answer=await mailJob265(request,key=>config[key],fake);
  assert.equal(await answer.text(),'');
  assert.equal(answer.headers.get('Cache-Control'),'no-store');
  assert.ok(mails.length<=1);
  for(const {url,init} of scopes){
    assert.ok(Object.values(api).includes(url));
    assert.equal(init.redirect,'error');
    assert.equal(init.credentials,'omit');
    assert.ok(init.signal);
    const wire=JSON.stringify(init);
    assert.ok(!wire.includes('fixture-gateway')&&!wire.includes(env.GMA_MAIL_JOB_TOKEN));
    if(url===api.rpc){
      assert.equal(init.headers.apikey,env.SUPABASE_SERVICE_ROLE_KEY);
      assert.equal(init.headers.Authorization,'Bearer '+env.SUPABASE_SERVICE_ROLE_KEY);
      assert.ok(!wire.includes('fixture-google-access'));
      assert.ok(!wire.includes(row.recipient));
    }else{
      assert.ok(!wire.includes(env.SUPABASE_SERVICE_ROLE_KEY));
      assert.ok(!init.headers.apikey);
      if(url===api.token){
        const p=new URLSearchParams(init.body);
        assert.equal(p.get('grant_type'),'refresh_token');
        assert.equal(p.get('refresh_token'),env.GMA_MAIL_REFRESH_TOKEN);
        assert.equal(p.get('client_secret'),env.GMA_MAIL_CLIENT_SECRET);
        assert.equal(p.get('client_id'),env.GMA_MAIL_CLIENT_ID);
      }else{
        assert.equal(init.headers.Authorization,'Bearer fixture-google-access');
        assert.ok(!wire.includes(env.GMA_MAIL_REFRESH_TOKEN)&&!wire.includes(env.GMA_MAIL_CLIENT_SECRET));
      }
    }
  }
  return {calls,mails,rpc,status:answer.status};
}
for(const opts of [
  {method:'GET'},{headers:{authorization:''}},{headers:{'x-mail-job':''}},{headers:{'x-mail-job':'Bearer '+'x'.repeat(42)}},
  {env:{GMA_MAIL_ARMED:undefined}},{env:{GMA_MAIL_ARMED:'true'}},{env:{GMA_MAIL_JOB_TOKEN:undefined}},
  {env:{GMA_MAIL_REFRESH_TOKEN:''}},{env:{SUPABASE_URL:'https://gmail.googleapis.com'}},
  {env:{SUPABASE_SERVICE_ROLE_KEY:undefined}},{env:{GMA_MAIL_CLIENT_SECRET:env.SUPABASE_SERVICE_ROLE_KEY}}
]){
  const r=await run(opts);
  assert.ok(r.status>=400);assert.deepEqual(r.calls,[]);
}
for(const opts of [{user:{email:'other@example.invalid'}},{user:{email_verified:false}},{denyToken:true}]){
  const r=await run(opts);
  assert.equal(r.mails.length,0);assert.equal(r.rpc.length,0);
}
for(const opts of [{empty:true},{cancel:true}]){
  const r=await run(opts);
  assert.equal(r.mails.length,0);assert.equal(r.status,204);
}
for(const opts of [{id:token},{token:'broken'},{recipient:'a@example.invalid,other@example.invalid'},{kind:'unapproved'}]){
  const r=await run({row:opts});
  assert.equal(r.mails.length,0);
  assert.deepEqual(r.rpc.at(-1),{op:'finish',args:{id,state:'failed'}});
}
for(const [opts,state] of [
  [{},'sent'],[{http:400,payload:{error:{message:'550 5.1.1 mailbox unavailable'}}},'blocked'],
  [{http:400,payload:{error:{errors:[{reason:'invalidRecipient'}]}}},'blocked'],
  [{http:400,payload:{error:{message:'Invalid data'}}},'failed'],
  [{http:429},'failed'],[{http:403},'failed'],[{http:500},'unknown'],[{http:408},'unknown'],
  [{timeout:true},'unknown'],[{payload:{}},'unknown'],[{lostFinish:true},'sent']
]){
  const r=await run(opts);
  assert.deepEqual(r.calls,[api.token,api.user,api.rpc,api.rpc,api.send,api.rpc]);
  assert.deepEqual(r.rpc,[{op:'take',args:{}},{op:'confirm',args:{id}},{op:'finish',args:{id,state}}]);
  assert.equal(r.status,opts.lostFinish?503:204);
  assert.equal(r.mails.length,1);
  assert.deepEqual(Object.keys(r.mails[0]),['raw']);
  assert.ok(decoded(r.mails[0].raw).head.includes(sender));
}
console.log('Mock mail worker passed. Gating, sender identity, MIME, suppression, credential isolation and uncertain outcomes verified.');
