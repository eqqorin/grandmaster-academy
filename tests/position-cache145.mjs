import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
import {createPositionCache,playUci} from '../supabase/functions/academy-public/position-cache145.js';
import {command} from '../supabase/functions/academy-public/rules.js';
const id='00000000-0000-4000-8000-000000000145';
function old(history,side,move){
  const board=new Chess();
  for(const u of history)board.move(u);
  if(board.turn()!==side)throw Error('Wait for your turn');
  const m=board.moves({verbose:true,square:move.slice(0,2)}).find(x=>x.lan===move);
  if(!m)throw Error('Invalid move');
  board.move(m);
  if(board.isCheckmate())return {outcome:side==='w'?'1-0':'0-1',reason:'Checkmate'};
  if(board.isDraw())return {outcome:'1/2-1/2',reason:board.isStalemate()?'Stalemate':
    board.isThreefoldRepetition()?'Threefold repetition':board.isInsufficientMaterial()?'Insufficient material':'Fifty moves'};
  return {};
}
function lineOf(sans){
  const g=new Chess();return sans.map(s=>g.move(s).lan);
}
test('canonical prefix reuse preserves exact original adjudication',()=>{
  const lines=[
    lineOf(['e4','e5','Qh5','Nc6','Bc4','Nf6','Qxf7#']),
    lineOf(['Nf3','Nf6','Ng1','Ng8','Nf3','Nf6','Ng1','Ng8']),
    lineOf(['e4','a6','e5','d5','exd6','exd6']),
    lineOf(['e4','e5','Nf3','Nc6','Bc4','Bc5','O-O','Nf6']),
    lineOf(['a4','h5','a5','h4','a6','h3','axb7','hxg2','bxa8=N','gxh1=Q']),
  ];
  const cache=createPositionCache();
  for(const [n,line] of lines.entries()){
    for(let i=0;i<line.length;i++){
      const history=line.slice(0,i),side=i%2?'b':'w';
      const actual=cache.validate(Chess,String(n),history,side,line[i]);
      assert.deepEqual(actual,old(history,side,line[i]));
      // A retried uncommitted move must start from the same exact position.
      assert.deepEqual(cache.validate(Chess,String(n),history,side,line[i]),actual);
    }
  }
  assert.throws(()=>cache.validate(Chess,'wrong',[],'b','e7e5'),/Wait/);
  assert.throws(()=>cache.validate(Chess,'wrong',[],'w','e2e5'),/Invalid/);
  assert.throws(()=>cache.validate(Chess,'wrong',[],'w','e2e4q'),/Invalid/);
  assert.deepEqual(cache.validate(Chess,'wrong',[],'w','e2e4'),{});
});
test('rewound or divergent canonical histories never reuse a mismatched board',()=>{
  const cache=createPositionCache();
  for(const [history,side,move] of [
    [['e2e4','e7e5'],'w','g1f3'],
    [['d2d4','d7d5'],'w','c2c4'],
    [['e2e4'],'b','c7c5'],
    [[], 'w','g1f3'],
    [['d2d4','d7d5','c2c4'],'b','d5c4'],
  ])assert.deepEqual(cache.validate(Chess,id,history,side,move),old(history,side,move));
});
test('bounded cache expires and evicts without changing legal results',()=>{
  let now=0;
  const cache=createPositionCache({maxGames:2,maxPlies:3,ttl:5,now:()=>now});
  cache.validate(Chess,'a',['e2e4'],'b','e7e5');cache.validate(Chess,'b',['d2d4'],'b','d7d5');
  cache.validate(Chess,'c',['e2e4','e7e5'],'w','g1f3');
  assert.deepEqual(cache.stats(),{games:2,plies:3});
  now=6;assert.deepEqual(cache.validate(Chess,'b',['d2d4'],'b','c7c5'),{});
  assert.ok(cache.stats().games<=2&&cache.stats().plies<=3);
});
test('authorization, stale writes and rejected commits still belong to the RPC',async()=>{
  const state={id,version:7,waiting:false,result:null,moves:[],side:'w'};
  let reads=0,writes=0,reject=true;
  const rpc=async(actor,op,args)=>{
    reads+=op==='read'?1:0;
    if(actor!=='u:owner')throw Error('Game unavailable');
    if(op==='read')return {...state,moves:[...state.moves]};
    writes++;
    if(reject)throw Error('Stale game');
    assert.deepEqual(args,{id,version:7,move:'e2e4'});
    return 'committed';
  };
  const input={op:'move',id,version:7,move:'e2e4',outcome:'1-0',fen:'fake',moves:['d2d4']};
  await assert.rejects(command(Chess,rpc,'u:owner',input),/Stale/);
  await assert.rejects(command(Chess,rpc,'u:other',input),/Game unavailable/);
  await assert.rejects(command(Chess,rpc,'u:owner',{...input,version:6}),/Stale/);
  reject=false;assert.equal(await command(Chess,rpc,'u:owner',input),'committed');
  assert.equal(reads,4);assert.equal(writes,2);
});
test('deterministic legal midgames match legacy validator and preserve all moves',()=>{
  let seed=145;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223)|0)>>>0;
  const cache=createPositionCache();
  for(let j=0;j<8;j++){
    const g=new Chess(),moves=[];
    for(let i=0;i<85&&!g.isGameOver();i++){
      const options=g.moves({verbose:true}),m=options[rand()%options.length];
      assert.deepEqual(cache.validate(Chess,'sample:'+j,moves,g.turn(),m.lan),old(moves,g.turn(),m.lan));
      playUci(g,m.lan);moves.push(m.lan);
    }
  }
});

test('identical opening decisions reuse only legal results and cannot carry between lines or engines',()=>{
 let t=0,constructed=0;
 class Counted extends Chess{constructor(){super();constructed++}}
 const cache=createPositionCache({now:()=>t,ttl:20});
 const check=(id,line,side,move)=>cache.validate(Counted,id,line,side,move);
 const first=check('a',[],'w','e2e4');
 first.outcome='1-0';
 assert.deepEqual(check('b',[],'w','e2e4'),{});
 assert.equal(constructed,1);
 assert.throws(()=>check('c',[],'b','e2e4'),/Wait/);
 assert.throws(()=>check('d',['e2e4','e7e5'],'w','e2e4'),/Invalid/);
 class Other extends Chess{constructor(){super();throw Error('different engine')}}
 assert.throws(()=>cache.validate(Other,'e',[],'w','e2e4'),/different engine/);
 t=21;
 const before=constructed;
 assert.deepEqual(check('f',[],'w','e2e4'),{});
 assert.equal(constructed,before+1);
 const draw=['g1f3','g8f6','f3g1','f6g8','g1f3','g8f6','f3g1'];
 assert.equal(check('g',draw,'b','f6g8').reason,'Threefold repetition');
 assert.deepEqual(check('h',draw.slice(0,3),'b','f6g8'),{});
});
