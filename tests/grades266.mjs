import test from "node:test";
import assert from "node:assert/strict";
import { Chess } from "../assets/chess.mjs";
import { grade266 } from "../grades266.mjs";

const evaluation = (score, u, mate = null) => ({score, mate, u, depth:14});
const simple = (before, after, options={}) => grade266({
  prev:{...evaluation(before,"e2e4"),best:"e4"},
  next:evaluation(after,"d2d4"),played:"d2d4",legalCount:20,...options
});

test("same-root scores are mover-relative for both colors, with bounded accuracy", () => {
  const rows = [0.06, 0.3, 0.75, 1.4, 3].map(loss => {
    const white = simple(0,-loss,{move:{color:"w"}});
    assert.deepEqual(white,simple(0,-loss,{move:{color:"b"}}));
    assert.ok(Number.isInteger(white.quality) && white.quality >= 0 && white.quality <= 100);
    return white;
  });
  assert.deepEqual(rows.map(r=>r.label),["Excellent","Good","Inaccuracy","Mistake","Blunder"]);
  assert.ok(rows.every((r,i)=>!i || r.quality < rows[i-1].quality));
  assert.equal(simple(0,0.3).quality,100);
  assert.equal(simple(0,-0.2,{book:true}).label,"Opening theory");
  assert.equal(simple(0,-3,{book:true}).label,"Blunder");
  assert.throws(()=>simple(0,0,{next:{score:1,depth:13}}),/depth/);
  assert.throws(()=>simple(0,NaN),/scores/);
});

test("equal raw losses matter less when either side is already winning easily", () => {
  const equal = simple(0,-3);
  for (const row of [simple(10,7),simple(-7,-10)]) {
    assert.ok(row.quality > equal.quality);
    assert.notEqual(row.label,"Blunder");
  }
  const prev=Object.freeze({...evaluation(3,"e2e4"),loss:77});
  const next=Object.freeze(evaluation(0,"d2d4"));
  assert.equal(simple(0,0,{prev,next}).label,"Miss");
  assert.equal(prev.loss,77);
  assert.equal(prev.score - next.score,3);
  assert.equal(simple(3,-1.5).label,"Blunder");
});

test("a single legal reply is neutral, including forced terminal moves", () => {
  for (const end of [{},{checkmate:true},{stalemate:true},{draw:true}]) {
    const result = simple(4,0,{legalCount:1,...end});
    assert.equal(result.label,"Forced");
    assert.equal(result.quality,null);
    assert.match(result.reason,/only legal move/);
  }
  const game = new Chess("k7/8/2KQ4/8/8/8/8/8 w - - 0 1");
  const move = game.move("d6c7");
  assert.ok(game.isStalemate());
  const result = simple(6,6,{move,played:move.lan,stalemate:true});
  assert.equal(result.label,"Miss");
  assert.match(result.reason,/Stalemate/);
  assert.equal(result.quality,simple(6,0).quality);
  assert.equal(simple(0,-6,{draw:true}).quality,100);
});

test("mate length is separate from preserving the win or allowing mate", () => {
  const prev={...evaluation(100,"e2e4",3),best:"e4"};
  for(const n of [2,3,5]) {
    const row=simple(0,0,{prev,next:evaluation(100,"d2d4",n)});
    assert.equal(row.quality,100);
    assert.equal(row.label,n>3?"Excellent":"Best move");
    assert.match(row.reason,/mate in/);
  }
  const winning=simple(0,10,{prev});
  assert.equal(winning.label,"Excellent");
  assert.match(winning.reason,/kept a winning advantage/);
  assert.equal(simple(0,3,{prev}).label,"Good");
  const miss=simple(0,0,{prev});
  assert.equal(miss.label,"Miss");
  assert.match(miss.reason,/e4 forced mate in 3/);
  assert.equal(simple(0,-2,{prev}).label,"Blunder");
  const next=evaluation(-100,"d2d4",-2);
  assert.equal(simple(0,0,{next}).label,"Blunder");
  assert.equal(simple(0,0,{prev:evaluation(-100,"e2e4",-5),next}).quality,100);
  assert.equal(simple(0,0,{prev,checkmate:true,highlight:"checkmate"}).label,"Best move");
});

test("critical move credit needs verified rank two at the same depth", () => {
  const best={...evaluation(0,"e2e4"),lines:["e4 e5","d4 d5"]};
  const runner=evaluation(-2.5,"d2d4");
  const top=prev=>simple(0,0,{prev,next:prev,played:prev.u});
  assert.equal(top({...best,runner}).label,"Great move");
  for (const other of [{},{runner:{...runner,depth:13}},{runner:{...runner,u:best.u}},
    {runner,lines:[]},{runner:{...runner,score:-0.2}},{runner:{...runner,score:NaN}}])
    assert.equal(top({...best,...other}).label,"Best move");
});

test("verified smothered mating sacrifices work from both sides", () => {
  for(const [fen,pv] of [
    ["5r1k/6pp/7N/8/2Q5/8/8/K7 w - - 0 1","c4g8 f8g8 h6f7"],
    ["k7/8/8/2q5/8/7n/6PP/5R1K b - - 0 1","c5g1 f1g1 h3f2"]
  ]){
    const game=new Chess(fen), legalCount=game.moves().length;
    const [move]=pv.split(" ").map(lan=>game.move(lan));
    assert.ok(game.isCheckmate());
    const prev={...evaluation(100,move.lan,2),pv,best:move.san};
    const row={prev,next:prev,move,played:move.lan,legalCount};
    const grade=grade266(row);
    assert.equal(grade.label,"Brilliant");
    assert.match(grade.reason,/queen/);
    assert.equal(grade.quality,100);
    assert.equal(grade266({...row,prev:{...prev,pv:move.lan}}).label,"Great move");
    assert.equal(grade266({...row,prev:{...prev,pv:move.lan+" a1a8 a8a1"}}).label,"Great move");
    assert.equal(grade266({...row,prev:{...prev,u:"a2a3"}}).label,"Best move");
    assert.equal(grade266({...row,checkmate:true}).label,"Best move");
    assert.equal(grade266({...row,prev:{...prev,runner:evaluation(100,"a2a3",3)}}).label,"Best move");
  }
});

test("equal exchanges and unverified praise do not earn a sacrifice award", () => {
  const board=new Chess("3r2k1/8/8/3r4/8/8/8/3R2K1 w - - 0 1");
  const pv="d1d5 d8d5 g1f2";
  const [move]=pv.split(" ").map(m=>board.move(m));
  const prev={...evaluation(2,"d1d5"),pv,runner:evaluation(-1,"g1f2"),lines:["Rxd5 Rxd5 Kf2","Kf2"]};
  const row={prev,next:prev,played:move.lan,move,highlight:"A beautiful sacrifice",legalCount:15};
  assert.equal(grade266(row).label,"Great move");
  assert.equal(grade266({...row,prev:{...prev,runner:null}}).label,"Best move");
});
