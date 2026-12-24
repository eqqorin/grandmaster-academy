import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
import {lesson253,profile} from '../report239.js';
import {validate,handle} from '../supabase/functions/pgn-feedback/index.ts';
const g=new Chess();
const rows=['f3','e5','g4','Qh4#'].map((san,i)=>{
 const m=g.move(san);
 return {fen:m.before,side:m.color,played:m.lan,san,number:['1.','1…','2.','2…'][i],
  loss:i===2?20:0,bestU:i===2?'e2e4':m.lan,line:i===2?['e4','Nc6']:[san]};
});
const lessons=[700,800,1200,1600,2000].map((rating,i)=>{
 const {index}=profile(rating,'2250');
 assert.equal(index,i);
 const lesson=lesson253(rows,'w',index,12);
 assert.equal(lesson.moments[0].ply,3);
 assert.match(lesson.moments[0].lesson,/Qh4#/);
 return lesson;
});
assert.equal(new Set(lessons.map(l=>l.drill)).size,5);
assert.equal(profile(null,'1720').index,3);
assert.equal(profile(null,'?').index,1);
assert.equal(profile(2050,'700','0').index,0);
assert(lesson253(rows,'b',2,10).moments.every(m=>m.ply%2===0));
assert.equal(lesson253(rows.slice(0,1),'b',2,10),null);
const args={owner:'alice',key:'id',data:{side:'white',result:'0-1',summary:lessons[0].summary,
 start:rows[0].fen,feedback:lessons[0],pgn:g.pgn(),moves:rows.map(r=>({uci:r.played,san:r.san}))}};
assert(validate(args));
for(const patch of [{side:'black'},{pgn:'[White "Private"]'},{result:'*'},{moves:[]}]){
 assert.equal(validate({...args,data:{...args.data,...patch}}),false);
}
globalThis.Deno={env:{get:key=>key==='SUPABASE_URL'?'https://example.test':undefined}};
const request=(body,auth='Bearer test')=>new Request('https://example.test',{method:'POST',headers:{authorization:auth,'Content-Type':'application/json'},body:JSON.stringify(body)});
let saved;
globalThis.fetch=async(url,options)=>{
 if(url.endsWith('/user'))return Response.json({id:'alice',is_anonymous:false});
 saved=JSON.parse(options.body);
 return Response.json({ack:'id'});
};
assert.equal((await handle(request(args,''))).status,401);
assert.equal((await handle(request({...args,owner:'bob'}))).status,403);
assert.equal(saved,undefined);
assert.equal((await handle(request(args))).status,200);
assert.deepEqual(saved,{op:'review',args});
console.log('Rating bands, both sides, checkmate, PGN replay, account isolation and sync passed.');
