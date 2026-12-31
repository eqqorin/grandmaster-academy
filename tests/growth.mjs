import {test} from 'node:test';
import assert from 'node:assert/strict';
import {publicGames} from '../src/growth/gameImporter.js';
import {parseGame} from '../src/growth/analysis.js';
import {validateSnapshot} from '../src/growth/sharedReview.js';
import {dailyCard} from '../src/growth/shareCards.js';
import {handle} from '../supabase/functions/review-coach/index.ts';
import {readFileSync} from 'node:fs';

const pgn='[White "private"]\n[Black "Opponent"]\n\n1. f3 {private note} e5 2. g4 Qh4# 0-1';

test('Chess.com walks months newest first, deduplicates, limits and reports the searched side',async()=>{
  const calls=[], root='https://api.chess.com/pub/player/player/games/';
  const game=n=>({pgn,rules:'chess',time_control:n===24?'1/86400':'180+2',end_time:n,uuid:String(n),
    white:{username:'Player',rating:600,result:'checkmated'},black:{username:'stranger',rating:700,result:'win'}});
  const request=async (url,options)=>{
    assert.equal(options.credentials,'omit');calls.push(url);
    if (url===root+'archives') return Response.json({archives:['https://example.org/2026/12',root+'2026/10',root+'2026/12',root+'2026/11']});
    return Response.json({games:(url.endsWith('/12')?[23,24,22,24]:[14,13,21,20,19,18,17,16,15]).map(game)});
  };
  const rows=await publicGames('chess',' PLAYer ',{request});
  assert.deepEqual(calls,['archives','2026/12','2026/11'].map(x=>root+x));
  assert.equal(rows.length,10);
  assert.deepEqual(rows.map(r=>r.timestamp),[24,23,22,21,20,19,18,17,16,15]);
  assert.equal(rows[0].time,'1 d/move');assert.equal(rows[1].time,'3+2');
  assert(rows.every(r=>r.side==='w' && r.result==='Loss' && r.opponent==='stranger' && r.rating===700));
});
test('Lichess requests streamed PGNs, skips variants and unfinished games, handles draws',async()=>{
  const game={pgn,players:{black:{user:{name:'Player'}},white:{user:{name:'Other'}}},status:'draw',variant:'standard',daysPerTurn:1};
  const request=async (url,options)=>{
    assert.equal(options.headers.Accept,'application/x-ndjson');
    assert(url.startsWith('https://lichess.org/api/games/user/player?max=10&pgnInJson=true'));
    return new Response([game,{...game,status:'started'},{...game,variant:'atomic'},
      {...game,id:'b',status:'mate',winner:'black',lastMoveAt:3}].map(x=>JSON.stringify(x)).join('\r\n\n'));
  };
  const rows=await publicGames('lichess','Player',{request});
  assert.deepEqual(rows.map(r=>r.result),['Win','Draw']);assert.equal(rows[0].side,'b');
});
test('Bad names, errors, empty archives and cancellation',async()=>{
  await assert.rejects(publicGames('chess','bad/name'),/username/);
  await assert.rejects(publicGames('chess','player',{request:async()=>new Response('',{status:429})}),/Wait/);
  await assert.rejects(publicGames('lichess','player',{request:async()=>new Response('html')}),/Could not read/);
  await assert.rejects(publicGames('lichess','player',{signal:AbortSignal.abort()}),{name:'AbortError'});
  assert.deepEqual(await publicGames('chess','player',{request:async()=>Response.json({archives:[]})}),[]);
});
test('Shared snapshots validate move, color and starting FEN, and strip personal material',()=>{
  const game=parseGame(pgn);assert.doesNotMatch(game.pgn,/private|Opponent/);
  const snapshot={pgn:game.pgn,engine_version:'test',turning_point_fen:game.moves[2].before,
    summary_json:{version:1,side:'w',coach:'test',points:[{ply:2,best:'g2g3',note:'A safe move'}]}};
  assert.equal(validateSnapshot(snapshot).length,4);
  assert.throws(()=>validateSnapshot({...snapshot,turning_point_fen:game.moves[0].before}));
  snapshot.summary_json.points[0].best='g2g7';assert.throws(()=>validateSnapshot(snapshot));
  assert.throws(()=>parseGame('not a game'));
});
test('Only today’s save includes the player’s own move count',()=>{
  const challenge={is_daily:true,player_color:'b',eval_cp:-380,daily_date:'2027-02-10'};
  const moves=Array.from({length:23},(_,i)=>({color:i%2?'b':'w'}));
  assert.match(dailyCard(challenge,moves,'2027-02-10'),/#42 ♟️\nSaved from -3.8 in 11 moves vs. Stockfish 19/);
  assert.equal(dailyCard(challenge,moves,'2027-02-11'),null);
});
test('Coach rejects untrusted text and only returns an allowed topic for each pair',async()=>{
  const original=globalThis.fetch;
  globalThis.Deno={env:{get:name=>name==='SUPABASE_PUBLISHABLE_KEYS' ? '{"default":"fixture"}' : 'fixture'}};
  let topics=['plan'];
  globalThis.fetch=async url=>url.includes('reserve_review_coach') ? Response.json(true):
    Response.json({choices:[{message:{content:JSON.stringify({topics})}}]});
  const run=body=>handle(new Request('https://example.test',{method:'POST',headers:{authorization:'Bearer fixture'},body:JSON.stringify(body)}));
  try {
    assert.equal((await run([['name','d4']])).status,400);
    assert.deepEqual(await (await run([['Nf3','d4']])).json(),{topics:['plan']});
    topics=['fake line'];assert.equal((await run([['Nf3','d4']])).status,502);
  } finally {globalThis.fetch=original;delete globalThis.Deno}
});
test('Every starter guide has its own title, canonical, JSON-LD, board and sitemap entry',()=>{
  const data=JSON.parse(readFileSync('src/growth/guides-data.json'));
  assert(data.length>=5);
  for (const g of data) {
    const page=readFileSync('lessons/'+g.slug+'/index.html','utf8');
    const url='https://gmacademy.app/lessons/'+g.slug+'/';
    assert(page.includes('rel="canonical" href="'+url+'"'));
    assert.equal(JSON.parse(page.match(/application\/ld\+json">(.+?)<\/script>/)[1]).headline,g.title);
    assert(page.includes('data-fen="'+g.fen+'"'));
    assert(readFileSync('sitemap.xml','utf8').includes('<loc>'+url+'</loc>'));
  }
});
