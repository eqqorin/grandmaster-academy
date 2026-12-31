import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildLookup} from '../lib/openings.mjs';
import {Chess} from '../assets/chess.mjs';
import {games} from '../lib/public-games.mjs';
import {share} from '../lib/review-tools.mjs';

test('catalog matches the current ply and keeps the deepest known name',()=>{
  const entries=[...'abcde'].flatMap(letter=>readFileSync('assets/'+letter+'.tsv','utf8').trim().split(/\r?\n/).slice(1).map(row=>{
    const [eco,name,pgn]=row.split('\t');
    return {eco,name,pgn};
  }));
  const lookup=buildLookup(entries);
  const c=new Chess(),start=c.fen();
  const moves=['d4','d5','c4','e6','a3'].map(s=>c.move(s));
  assert.match(lookup(moves,start),/D30 · Queen's Gambit Declined/);
  assert.doesNotMatch(lookup(moves,start,3),/Declined/);
  assert.equal(lookup(moves,c.fen()),'');
  c.reset();
  assert.equal(lookup([c.move('e4'),c.move('c6')],start),'B10 · Caro-Kann Defense');
});

test('Chess.com fills ten games across archive boundaries in descending order',async t=>{
  const calls=[];
  t.mock.method(globalThis,'fetch',async url=>{
    calls.push(url);
    if(url.endsWith('archives')) return Response.json({archives:['/2026/09','/2026/10','/2026/11']});
    return Response.json({games:Array.from({length:8},(_,i)=>({
      rules:i?'chess':'bughouse',white:{username:'A',result:'win'},black:{username:'B'},
      end_time:100*Number(url.slice(-2))+i,pgn:'1. e4'
    }))});
  });
  const result=await games('chess','Player');
  assert.equal(calls.length,3);
  assert.equal(result.length,10);
  assert.equal(result[0].date,1107000);
  assert.equal(result[9].date,1005000);
  await assert.rejects(games('chess','a/b'));
});

test('Lichess NDJSON filters nonstandard games and requests PGN',async t=>{
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    assert.equal(options.headers.Accept,'application/x-ndjson');
    assert.match(url,/pgnInJson=true/);
    const g={variant:'standard',players:{white:{user:{name:'A'}},black:{}},pgn:'1. d4',status:'resign',winner:'white'};
    return new Response(JSON.stringify(g)+'\n'+JSON.stringify({...g,variant:'atomic'})+'\n');
  });
  const result=await games('lichess','User');
  assert.equal(result.length,1);
  assert.equal(result[0].result,'1-0');
  assert.equal(result[0].pgn,'1. d4');
});

test('share preserves all six FEN fields including black to move',async()=>{
  const fen=new Chess().move('e4').after;
  const button={};
  let link;
  Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async s=>{link=new URL(s)}}});
  try {
    share(button,fen);
    await button.onclick();
    assert.equal(link.origin+link.pathname,'https://gmacademy.app/comeback');
    assert.equal(link.searchParams.get('fen'),fen);
  } finally {delete navigator.clipboard}
});
