// ChessFraud, Linich et al., CC BY 4.0, https://huggingface.co/datasets/artemlepin/chess-fraud
// Reconstruct both sides. Keep labels out of the scanner and report aggregates only.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {sample,compare,initialize133} from '../supabase/worker129/engine.mjs';
import {makeWorker} from '../supabase/worker129/stockfish.mjs';
import {Chess} from '../assets/chess.mjs';
const read=file=>JSON.parse(fs.readFileSync(process.env.RUNNER_TEMP+'/'+file));
const save=(file,data)=>fs.writeFileSync(process.env.RUNNER_TEMP+'/'+file,JSON.stringify(data));
const mode=process.argv[2];
if(mode==='prepare'){
 const data=read('rows.json'), grouped=Map.groupBy(data,r=>r.tournament_id+'-'+r.game_id.replace(/_[wb]$/,''));
 assert.equal(grouped.size,505);
 const games=[],labels=[];
 for(const group of grouped.values()){
  group.sort((a,b)=>a.half_move-b.half_move);
  const board=new Chess(), moves=[];
  for(const [i,row] of group.entries()){
   assert.equal(row.half_move,i+1);
   assert.equal(board.turn(),row.player_color[0]);
   assert.equal(board.move(row.move_player).lan,row.move_player);
   moves.push(row.move_player);
  }
  for(const side of ['w','b']){
   const rows=group.filter(r=>r.player_color[0]===side),r=rows[0];
   assert.ok(rows.every(x=>x.player_id===r.player_id&&x.is_cheating_player_game===r.is_cheating_player_game));
   labels.push({game:games.length,side,id:r.tournament_id+'-'+r.player_id,positive:r.is_cheating_player_game,hint:rows.some(x=>x.player_hint_shown||x.is_cheating_move)});
  }
  games.push(moves);
 }
 assert.equal(labels.filter(l=>l.positive).length,407);
 save('moves.json',games);save('labels.json',labels);
 console.log('Validated',games.length,'games and',labels.length,'labels');
}else if(mode==='scan'){
 const worker=makeWorker(), out={}, shard=Number(process.argv[3]);
 try{
  await initialize133(worker);
  for(const [i,moves] of read('moves.json').entries()){
   if(i%4!==shard)continue;
   const zero=()=>({checked:0,matched:0,critical:0,criticalMatched:0});
   const stats=out[i]={w:zero(),b:zero()};
   if(moves.length<32||moves.length>600)continue;
   for(const row of sample(moves)){
    const v=await compare(worker,moves,row);
    if(!v)continue;
    const a=stats[row.side];a.checked++;a.matched+=+v.matched;a.critical+=+v.critical;a.criticalMatched+=+(v.critical&&v.matched);
   }
  }
  save('stats'+shard,out);
 }finally{await worker.terminate()}
}else if(mode==='report'){
 const {PGlite}=await import('@electric-sql/pglite');
 const db=new PGlite(), labels=read('labels.json'), stats=Object.assign({},...[0,1,2,3].map(i=>read('stats'+i)));
 assert.equal(Object.keys(stats).length,505);
 const sql=fs.readFileSync('supabase/migrations/20261222013300_fair133.sql','utf8');
 const trends=sql.split('), trends as (')[1].split('), reports as (')[0];
 const rule=sql.split('), seats as (')[1].match(/coalesce\(t\.scans[\s\S]*?strong_match/)[0];
 const eligible=rule.split('coalesce(')[1].split('t.matched')[0].trim().replace(/and$/,'');
 for(const kind of ['natural','separated','strict']){
  const rows=labels.filter(x=>kind!=='strict'||x.positive||!x.hint).map(x=>({player:kind==='natural'?x.id:x.id+'-'+x.positive,positive:x.positive,stats:stats[x.game][x.side]}));
  const result=await db.query(`with samples as (select *,false as regular,'sf19' as engine from jsonb_to_recordset($1) as x(player text,positive boolean,stats jsonb)), trends as (${trends}), truth as (select player,bool_or(positive) assisted,count(*) n from samples group by player), assessed as (select assisted,n,coalesce(${eligible},false) eligible,${rule} from trends t join truth using(player)) select assisted,sum(n)::int sides,count(*)::int histories,count(*) filter(where eligible)::int eligible,count(*) filter(where strong_match)::int flagged from assessed group by assisted order by assisted`,[JSON.stringify(rows)]);
  console.log('BENCHMARK',kind,JSON.stringify(result.rows));
 }
 await db.close();
}