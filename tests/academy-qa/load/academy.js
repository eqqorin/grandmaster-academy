// P1 throughput, P0 receipt and ownership evidence. One k6 process. No account creation.
import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';
import { SharedArray } from 'k6/data';
import { Rate, Counter } from 'k6/metrics';

const sim=__ENV.QA_SIM==='1';
const ref=__ENV.QA_REF||'';
const profile=__ENV.PROFILE||'smoke';
const peak={smoke:1,baseline:100,load:500}[profile];
if (![1,100,500].includes(peak)) throw Error('PROFILE must be smoke, baseline or load');
const run=sim?'loopback':__ENV.RUN_ID||'';
const key=sim?'synthetic-only':__ENV.QA_PUBLISHABLE_KEY||'';
if(sim && peak!==1) throw Error('Loopback only supports one synthetic VU');
if(!sim && (!/^[a-z0-9]{20}$/.test(ref)||ref==='oernkxmknkwxsiibtqbn'||
   __ENV.QA_WRITES!=='isolated-fixtures'||!/^sb_publishable_/.test(key)||
   !/^[A-Za-z0-9_-]{4,30}$/.test(run))) throw Error('Require isolated QA_REF, QA_WRITES, QA_PUBLISHABLE_KEY, RUN_ID');
const edge=__ENV.REVIEW_PATH==='edge';
if(!sim && edge && !/^https:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(__ENV.QA_SITE||'')) throw Error('Set QA_SITE to the staging origin for Edge');
if(!sim && edge && /^https:\/\/(www\.)?gmacademy\.app$/.test(__ENV.QA_SITE))throw Error('Use the staging Origin');
const base=sim?'http://127.0.0.1:18746':'https://'+ref+'.supabase.co';
const users=new SharedArray('fixture-users',()=>{
  if(sim)return [{id:'00000000-0000-4000-8000-000000000001',access_token:'loopback-only'}];
  const data=JSON.parse(open(__ENV.QA_USERS||'./users.private.json'));
  if (data.project!==ref||!Array.isArray(data.users)||data.users.length<peak)throw Error('Wrong project or insufficient fixtures');
  const rows=data.users.slice(0,peak);
  if(rows.some(u=>!u||!/^([a-f0-9]{8}-[a-f0-9]{4}-){1}[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(u.id)||
    typeof u.access_token!=='string'||u.access_token.length<40||u.access_token.startsWith('sb_')||u.kind!=='synthetic-member')||
    new Set(rows.map(u=>u.id)).size!==peak||new Set(rows.map(u=>u.access_token)).size!==peak)
    throw Error('Need distinct synthetic member IDs and short-lived member access tokens');
  return rows;
});
const failures=new Rate('operation_failure');
const limited=new Rate('rate_limited');
const badReceipt=new Rate('bad_receipt');
const actors=new Counter('hold_active_users');
const completed=new Counter('cycles_completed');
const holdAt=peak===500?300:peak===100?60:0;
const holdFor=peak===500?300:peak===100?120:60;
const thresholds={
  http_req_failed:[{threshold:'rate<0.01',abortOnFail:true,delayAbortEval:'20s'}],
  operation_failure:['rate<0.01'],bad_receipt:[{threshold:'rate==0',abortOnFail:true}],
  rate_limited:[{threshold:'rate<0.005',abortOnFail:true,delayAbortEval:'20s'}],
  hold_active_users:['count=='+peak],cycles_completed:['count>='+peak],
  'operation_failure{phase:hold}':['rate<0.01']
};
for(const [op,ms] of [['puzzle',250],['review',edge?1000:500],['coach',300]]){
  thresholds['http_req_duration{op:'+op+',phase:hold}']=['p(95)<'+ms,'p(99)<'+(ms*2)];
  thresholds['http_reqs{op:'+op+',phase:hold}']=['count>0'];
  thresholds['operation_failure{op:'+op+',phase:hold}']=['rate<0.01'];
}
const stages=peak===500?
  [{duration:'60s',target:100},{duration:'60s',target:100},{duration:'90s',target:250},
   {duration:'90s',target:500},{duration:'300s',target:500},{duration:'60s',target:0}]:
  [{duration:'60s',target:100},{duration:'120s',target:100},{duration:'30s',target:0}];
export const options={
  scenarios:{academy:peak===1?{executor:'per-vu-iterations',vus:1,iterations:sim?2:1,maxDuration:'60s'}:
    {executor:'ramping-vus',startVUs:0,stages,gracefulRampDown:'30s',gracefulStop:'30s'}},
  maxRedirects:0, thresholds, summaryTrendStats:['med','p(90)','p(95)','p(99)','max'],
  systemTags:['status','method','name','scenario','expected_response','error_code']
};
const rpc='/rest/v1/rpc/';
const start='rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const moves=['e2e4','e7e5','d1h5','b8c6','f1c4','g8f6','h5f7'].map((uci,i)=>
  ({uci,san:['e4','e5','Qh5','Nc6','Bc4','Nf6','Qxf7#'][i]}));
const game='1. e4 e5 2. Qh5 Nc6 3. Bc4 Nf6 4. Qxf7#';
const normalized='[Event "?"]\n[Site "?"]\n[Date "????.??.??"]\n[Round "?"]\n[White "?"]\n[Black "?"]\n[Result "*"]\n\n'+game+' *';
let counted=false;
function phase(){
  const sec=(Date.now()-exec.scenario.startTime)/1000;
  return sec<holdAt?'ramp':sec<holdAt+holdFor?'hold':'cooldown';
}
function post(user,op,path,body,valid){
  const p=phase(),tags={name:op,op,phase:p};
  if(p==='hold'&&!counted){actors.add(1);counted=true;}
  const headers={apikey:key,Authorization:'Bearer '+user.access_token,'Content-Type':'application/json'};
  if(edge&&op==='review')headers.Origin=sim?'http://127.0.0.1:18746':__ENV.QA_SITE;
  const res=http.post(base+path,JSON.stringify(body),{headers,tags,timeout:'10s',redirects:0});
  let ok=false;
  if(res.status===200){try{ok=!!valid(res.json());}catch{/* malformed response */}}
  check(res,{[op+' accepted and verified']:()=>ok},tags);
  failures.add(!ok,tags);limited.add(res.status===429,tags);
  badReceipt.add(res.status===200&&!ok,tags);
  return ok;
}
export default function(){
  const id=exec.vu.idInTest, user=users[id-1], i=exec.vu.iterationInScenario;
  if(!user||id>peak)exec.test.abort('VU outside fixture range');
  const stamp=run+'-'+id+'-'+i;
  const puzzle={owner:user.id,key:'p-'+stamp,data:{
    fen:'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4',
    moves:['h5f7'],title:'QA mate '+stamp,mode:'Practice',rating:800,solved:true,
    mistakes:0,time:Date.now(),retried:false}};
  const solved=post(user,'puzzle',rpc+'academy_sync246',{op:'puzzle',args:puzzle},x=>x.ack===puzzle.key);
  if(peak>1)sleep(1+Math.random()*2);
  const reviewing=peak===1||(i+id)%5===0;
  let saved=true;
  const note='QA '+stamp+' | The bishop on c4 supports Qxf7#.';
  if(reviewing){
    const data={pgn:'[Event "QA '+stamp+'"]\n[Result "1-0"]\n\n'+game+' 1-0',
      moves,side:'white',summary:note};
    if(edge)Object.assign(data,{start,result:'1-0',pgn:normalized,engine:'Stockfish 19 Lite',
      feedback:{version:1,range:'Practice',skill:'Attack',summary:note,drill:'Check f7',moments:[]}});
    const args={owner:user.id,key:'r-'+stamp,data};
    saved=post(user,'review',edge?'/functions/v1/pgn-feedback':rpc+'academy_sync246',
      edge?args:{op:'review',args},x=>x.ack===args.key);
  }
  const read=post(user,'coach',rpc+'academy_records245',{op:'read',args:{}},x=>
    !!x.progress&&Number.isFinite(x.progress.total_lessons)&&Number.isFinite(x.solved)&&
    Object.hasOwn(x,'due')&&(x.due===null||Array.isArray(x.due))&&Object.hasOwn(x,'notes')&&
    (!reviewing||!saved||(Array.isArray(x.notes)&&x.notes.some(n=>n.advice===note))));
  if(solved&&saved&&read)completed.add(1);
  if(peak>1)sleep(9+Math.random()*8);
}
