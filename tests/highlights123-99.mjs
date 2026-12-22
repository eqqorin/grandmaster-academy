import test from "node:test";
import assert from "node:assert/strict";
import { Chess,DEFAULT_POSITION } from "../assets/chess.mjs";
import { coaching123,closingTip123,puzzle123,win123 } from "../highlights123.js";

function analyzed(){
  const board=new Chess(), rows=[], cards=[];
  for(const [san,bestU,loss] of [["f3","e2e4",1],["e5","e7e5",0],["g4","e2e4",6],["Nc6","d8h4",100]]){
    const fen=board.fen(),side=board.turn(),best=new Chess(fen).move(bestU).san;
    const row={fen,side,san,played:board.move(san).lan,bestU,best,loss,line:[best,"not supplied"]};
    rows.push(row);
    if(loss)cards.push({source:"sample",bestU,best,san,fen,loss,theme:san==="g4"?"Prevent checkmate":""});
  }
  return {source:"sample",all:rows,rows,cards};
}
test("Post-game coaching follows the selected side and preserves the exact saved drill",()=>{
  const fixture=analyzed();
  const white=coaching123(fixture,"w");
  assert.deepEqual(white.map(x=>x.at),[2,0]);
  assert.equal(white[0].card,fixture.cards[1]);
  assert.match(white[0].prompt,/Qh4#/);
  assert.equal(white[0].line,"e4");
  const black=coaching123(fixture,"b");
  assert.equal(black.length,1);
  assert.equal(black[0].at,3);
  assert.equal(black[0].line,"Qh4#");
  assert.match(black[0].prompt,/mate in one/);
  assert.doesNotMatch(black[0].prompt,/Qh4/);
});
test("Unrelated or malformed analysis cannot become a practice recommendation",()=>{
  const fixture=analyzed();
  assert.deepEqual(coaching123({...fixture,source:"other"},"w"),[]);
  assert.deepEqual(coaching123({...fixture,all:[]},"w"),[]);
  fixture.rows[3].played="g8f6";
  assert.deepEqual(coaching123(fixture,"b"),[]);
  fixture.rows[3].played="d8d7";
  assert.deepEqual(coaching123(fixture,"b"),[]);
});
test("Immediate feedback identifies the mating piece on the actual board",()=>{
  const g=new Chess();
  assert.equal(closingTip123(g,"w","Checkmate"),"");
  for(const move of ["f3","e5","g4","Qh4#"])g.move(move);
  assert.match(closingTip123(g,"w","Checkmate"),/queen on h4.*e1/);
  assert.match(closingTip123(g,"b","Checkmate"),/queen on h4 delivered mate/);
});
test("Only the winner can receive a victory card and free text is excluded",()=>{
  const args={fen:DEFAULT_POSITION,color:"w",result:"1-0",mode:"online",reason:"PRIVATE player ID",
    opponent:"PRIVATE",url:"https://example.invalid/?token=PRIVATE",pgn:"PRIVATE"};
  assert.doesNotMatch(JSON.stringify(win123(args)),/PRIVATE/);
  assert.equal(win123({...args,result:"0-1"}),undefined);
  assert.equal(win123({...args,mode:"private"}),undefined);
  assert.equal(win123({...args,result:null}),undefined);
  assert.equal(win123({...args,fen:undefined}),undefined);
});
test("Puzzle cards show only the starting diagram and solver move count",()=>{
  const card=puzzle123({fen:DEFAULT_POSITION,plies:5,title:"PRIVATE",answer:"e4"});
  assert.equal(card.detail,"White to move · 3 moves");
  assert.equal(card.fen,DEFAULT_POSITION);
  assert.doesNotMatch(JSON.stringify(card),/PRIVATE|e4/);
  assert.equal(puzzle123({fen:"invalid",plies:1}),undefined);
  assert.equal(puzzle123({fen:DEFAULT_POSITION,plies:0}),undefined);
});
