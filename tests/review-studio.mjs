import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
import {ending} from '../review-story.mjs';
import {measure,summarize,guidance,scan,spoken} from '../src/review/analysis.mjs';
import {cast,profile,tune} from '../src/review/avatars.mjs';
import {value} from '../src/review/compare.mjs';
import {searchLines} from '../src/engine/engineAdapter.js';

function rows(pgn) {
  const chess=new Chess();
  chess.loadPgn(pgn);
  return chess.history({verbose:true}).map(m=>({
    fen:m.before,played:m.lan,san:m.san,turn:m.before.split(' ')[5],side:m.color,bestU:m.lan,
    line:[m.san],before:0,after:0,beforeText:'0.00',afterText:'0.00',quality:100
  }));
}

test('balance and clocks use the post-move board, including the final capture',()=>{
  const r=rows('1. e4 d5 2. exd5 Qxd5');
  const data=measure(r,{[r[1].fen]:'[%clk 1:00:00.5]',[r[2].fen]:'[%clk 0:00:25]'},ending);
  assert.deepEqual(data.map(p=>p.balance),[0,0,1,0]);
  assert.deepEqual(data.map(p=>p.seconds),[3600.5,25,undefined,undefined]);
  assert.equal(summarize(data,'b').low,1);
  assert.equal(summarize(data,'w').captures,1);
  assert.equal(summarize(data,'w').clocks,1);
  assert.equal(summarize(data,'w').low,0);
});

test('accuracy and mover loss respect color, forced moves, draws and mate',()=>{
  const r=rows('1. f3 e5 2. g4 Qh4#');
  Object.assign(r[0],{after:-.7,quality:70});
  Object.assign(r[1],{before:-1.3,after:-.75,quality:81});
  Object.assign(r[2],{after:-100,afterText:'−M1',quality:0});
  Object.assign(r[3],{before:-100,after:-100,quality:null,afterText:'0–1'});
  const data=measure(r,{},ending);
  assert.deepEqual(data.map(p=>p.cp),[70,55,null,null]);
  assert.equal(summarize(data,'w').accuracy,35);
  assert.equal(summarize(data,'b').accuracy,81);
  assert.equal(summarize(data,'b').loss,55);
  assert.equal(summarize(data,'b').decisions,1);
  assert.equal(summarize(data.slice(0,1),'b').accuracy,null);
  assert.equal(value({kind:'mate',value:-1},'b'),'+M1');
  assert.equal(value({kind:'cp',value:243},'b'),'−2.43');
  r[0].afterText='½–½';
  assert.equal(measure(r,{},ending)[0].evaluation,0);
});

test('custom starting positions include promotions, en passant, and Black to move',()=>{
  const single=(fen,move)=>measure(rows('[SetUp "1"]\n[FEN "'+fen+'"]\n\n'+move),{},ending)[0];
  assert.equal(single('4k3/P7/8/8/8/8/8/4K3 w - - 0 43','43. a8=Q+').balance,9);
  assert.equal(single('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 18','18. exd6').balance,1);
  const b=single('8/8/5k2/8/4P3/8/4K3/8 b - - 0 43','43... Kg6');
  assert.equal(b.phase,'Endgame');
  assert.equal(b.row.side,'b');
});

test('four coaching styles share verified moves, alternative and mate threat',()=>{
  const r=rows('1. f3 e5 2. g4 Qh4#')[2];
  Object.assign(r,{bestU:'e2e4',best:'e4',refutation:'d8h4',line:['e4','Nc6']});
  const answers=cast.map((_,i)=>guidance(r,i));
  assert.equal(new Set(answers).size,4);
  assert.ok(answers.every(s=>s.includes('Qh4#')&&s.includes('e4')));
  assert.match(scan(r,r.played),/end the game with Qh4#/);
  assert.doesNotMatch(scan(r,r.bestU),/end the game/);
  assert.match(guidance(r,0,'best',1),/Black plays Nc6/);
  assert.match(guidance(r,2,'reply'),/checkmate/);
  assert.match(spoken('Nxd5+ O-O-O a8=Q#'),/knight takes D 5, check.*queenside.*A 8 promotes to queen, checkmate/);
});

test('invalid saved values cannot become avatar markup and unavailable voices fall back',()=>{
  const p=profile({portrait:10,tone:-1,hair:'url()',style:null,voice:1,name:'  Sky  ',speaker:'retired'});
  assert.deepEqual([p.portrait,p.tone,p.hair,p.name],[0,1,0,'Sky']);
  const utterance={};
  tune(utterance,p,{getVoices:()=>[{lang:'fr',voiceURI:'skip'},{voiceURI:'local',localService:true,lang:'en-GB'}]});
  assert.equal(utterance.voice.voiceURI,'local');
  assert.equal(utterance.rate,cast[1].rate);
  assert.equal(utterance.lang,'en-GB');
});

test('alternative search rejects a mismatched PGN before starting the engine',async()=>{
  const opening=new Chess().fen();
  let starts=0;
  await assert.rejects(searchLines(opening,{review:{initialFen:opening,past:['e2e4']},
    workerFactory(){starts++}}),/history did not match/);
  assert.equal(starts,0);
});
