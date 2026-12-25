import {test} from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from '../assets/chess.mjs';
import {gameSaves} from '../handoff280.js';
import {practiceSnapshot,restorePractice} from '../practice-history177.js';
function fixture(){
 const rows=new Map();
 let offline=false,lost=false;
 const call=async({game_id:id,previous,ticket,position_data:board})=>{
  if(offline)throw Error('offline');
  if(rows.get(id)?.rev===ticket)return {ack:ticket};
  if((rows.get(id)?.rev||null)!==previous)return {conflict:true};
  if(board)rows.set(id,{id,board,rev:ticket});else rows.delete(id);
  if(lost){lost=false;throw Error('reply lost')}
  return {ack:ticket};
 };
 function device(owner='a',map=new Map()){
  const store={get length(){return map.size},key:i=>[...map.keys()][i],setItem:(k,v)=>map.set(k,v),getItem:k=>map.get(k),removeItem:k=>map.delete(k)};
  return {...gameSaves({owner,store,call,active:()=>true}),map};
 }
 return {device,rows,setOffline:v=>offline=v,lose:()=>lost=true};
}
const noop=()=>{};
function position(...sans){
 const g=new Chess();for(const san of sans)g.move(san);
 return practiceSnapshot(g.fen(),g.history({verbose:true}));
}
test('offline restart and dropped receipt keep the latest moves private and idempotent',async()=>{
 const f=fixture(),pc=f.device(),key=pc.writer();
 f.lose();await pc.save(key,position('e4'),noop);
 f.setOffline(true);await pc.save(key,position('e4','c5'),noop);
 f.setOffline(false);await f.device('b',pc.map).drain();assert.equal(pc.map.size,1);
 await f.device('a',pc.map).drain();assert.equal(pc.map.size,0);assert.equal(f.rows.size,1);
 const row=[...f.rows.values()][0],phone=f.device();
 assert.deepEqual(restorePractice(Chess,row.board).history(),['e4','c5']);
 await phone.save(phone.writer(row),null,noop);assert.equal(f.rows.size,0);
});
test('simultaneous moves from a shared revision are kept on separate boards',async()=>{
 const f=fixture(),pc=f.device(),mobile=f.device(),key=pc.writer();
 await pc.save(key,position('d4'),noop);
 const other=mobile.writer([...f.rows.values()][0]);
 await mobile.save(other,position('d4','Nf6'),noop);
 await pc.save(key,position('d4','d5'),noop);
 assert.equal(f.rows.size,2);
 assert.deepEqual([...f.rows.values()].map(r=>r.board.moves[1]).sort(),['d7d5','g8f6']);
});
test('castling, en passant, promotion and repetition history survive transfer',()=>{
 for(const moves of [['e4','e5','Nf3','Nc6','Bc4','Bc5','O-O'],['e4','a6','e5','d5','exd6'],['Nf3','Nf6','Ng1','Ng8','Nf3','Nf6','Ng1','Ng8']]){
   const data=position(...moves),board=restorePractice(Chess,data);
   assert.deepEqual(board.history(),moves);
   if(moves.length===8)assert.ok(board.isThreefoldRepetition());
   assert.throws(()=>restorePractice(Chess,{...data,fen:'incorrect'}));
 }
 const g=new Chess('7k/P7/8/8/8/8/8/5K2 w - - 0 1');g.move('a8=N');
 assert.equal(restorePractice(Chess,practiceSnapshot(g.fen(),g.history({verbose:true}))).get('a8').type,'n');
});