// Use the real bundled verifier and the same REST contract as Supabase. No network.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {explain_position} from '../supabase/functions/ai-chess-coach/engine.mjs';
const fork='2q3k1/8/8/3N4/8/8/6PP/6K1 w - - 0 14';
const mate='rnbqkbnr/pppp1ppp/8/4p3/6P1/5P2/PPPPP2P/RNBQKBNR b KQkq - 0 2';
const third='3r2k1/8/8/8/8/8/8/Q6K w - - 0 1';
const points=[explain_position(fork,'g2g3'),explain_position(mate,'g8f6'),explain_position(third,'a1d4')];
let configured=true,handler, paid=0, allowed=true, forged=false, anonymous=false;
const records=new Map();
globalThis.Deno={serve(fn){handler=fn},env:{get(name){
  if(name==='OPENAI_API_KEY'&&!configured)return;
  if(name==='SUPABASE_URL')return 'https://db.invalid';
  if(name.endsWith('_KEY'))return 'fixture';
}}};
globalThis.fetch=async(url,opts)=>{
  if(url.endsWith('/user'))return Response.json({id:'member',role:'authenticated',is_anonymous:anonymous});
  const data=JSON.parse(opts.body), key=[data.p_fen,data.p_move,data.p_tier].join(':');
  if(url.endsWith('/coach_quota'))return Response.json(allowed);
  if(url.endsWith('/coach_claim')){
    if(records.has(key))return Response.json(records.get(key));
    records.set(key,{state:'busy'});return Response.json({state:'claimed'});
  }
  if(url.endsWith('/coach_complete')){
    if(data.p_answer)records.set(key,{state:'hit',answer:data.p_answer});
    else records.delete(key);
    return Response.json(true);
  }
  assert.equal(url,'https://api.openai.com/v1/chat/completions');
  paid++;
  assert.equal(data.model,'gpt-4o-mini');
  assert.equal(data.store,false);
  assert.ok(!opts.body.includes('UNTRUSTED'));
  const out={};
  for(const [name,obj] of Object.entries(data.response_format.json_schema.schema.properties))
    out[name]=Object.fromEntries(Object.entries(obj.properties).map(([k,v])=>[k,v.enum[0]]));
  if(forged)out.p0.takeaway='Invented move Qxg7#';
  return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(out)}}]});
};
await import('../supabase/functions/ai-chess-coach/index.ts');
function call(body,auth='Bearer fixture',origin='https://gmacademy.app'){
  return handler(new Request('https://db.invalid/functions/v1/ai-chess-coach',{method:'POST',
    headers:{Authorization:auth,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}));
}
test('authenticated, bounded and verified coaching with shared per-tier cache',async()=>{
  const req={mode:'game_review',skillTier:'Beginner',points};
  assert.equal((await call(req,'')).status,401);
  assert.equal((await call(req,undefined,'https://other.invalid')).status,403);
  anonymous=true;assert.equal((await call(req)).status,403);anonymous=false;
  allowed=false;assert.equal((await call(req)).status,429);allowed=true;
  for(const bad of [{...req,points:[]},{...req,points:Array(6).fill(points[0])},{...req,points:[{fen:fork,playedMove:'a1a8'}]},
    {...req,skillTier:'master'}, {...req,mode:'comeback_hint',fen:fork,level:0}])
    assert.equal((await call(bad)).status,400);
  assert.equal(paid,0);
  const review=await (await call({...req,points:points.map(p=>({...p,pvSan:'UNTRUSTED'}))})).json();
  assert.equal(review.points.length,3);
  assert.deepEqual(review.points[0].pvSan,points[0].pvSan);
  assert.match(review.points[1].takeaway,/Qh4#/);
  assert.deepEqual(await (await call(req)).json(),review);
  assert.equal(paid,1);
  for(const level of [1,2,3]){
    const hint=await (await call({mode:'comeback_hint',skillTier:'Beginner',level,fen:mate})).json();
    assert.equal(hint.level,level);
    if(level<3)assert.doesNotMatch(JSON.stringify(hint),/Qh4|d8h4|pvSan|bestMove/);
    else assert.equal(hint.pvSan,'2... Qh4#');
  }
  assert.equal(paid,2);
  forged=true;
  assert.equal((await call({...req,skillTier:'Advanced'})).status,503);
  forged=false;
  assert.equal((await call({...req,skillTier:'Advanced'})).status,200);
  assert.equal(paid,4);
});

test('Crownforge lessons work without a provider or cache and still require membership',async()=>{
  configured=false;
  const previous=paid,size=records.size;
  const req={mode:'game_review',skillTier:'Beginner',points:[{fen:mate,playedMove:'g8f6'}]};
  assert.equal((await call(req,'')).status,401);
  const result=await (await call(req)).json();
  assert.equal(result.source,'Crownforge');
  assert.match(result.points[0].takeaway,/Crownforge .*Qh4#/);
  const hint=await (await call({mode:'comeback_hint',skillTier:'Intermediate',level:1,fen:mate})).json();
  assert.doesNotMatch(JSON.stringify(hint),/Qh4|d8h4|pvSan/);
  assert.equal(paid,previous);
  assert.equal(records.size,size);
});
