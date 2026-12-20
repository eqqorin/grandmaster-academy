import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {courses,sections,examPositions} from "../courses.js";
import {Chess} from "../assets/chess.mjs";
const pool=JSON.parse(readFileSync("assets/problems.json"));
const old=["First steps","Develop with purpose","Meet a mating threat","Box in the king","Rook and king","Promote with check","Escape check","En passant","Take the opposition","Légal’s trap","Create counterplay","Cut off the king","Avoid stalemate","Calculate a forcing finish","Philidor defense","Break a blockade"];
assert.deepEqual(courses.slice(0,18).map(r=>r[1]),[...old.slice(0,11),"A pawn race","The square of the pawn",...old.slice(11)]);
const units=[],examSet=new Set(),sources=courses.map(r=>r[5]?.id).filter(Boolean);
for(const {tier,groups} of sections){
  for(const [,ids] of groups)for(const i of ids){
    units.push(i);
    const [level,title,task,fen,line,meta]=courses[i];
    assert.equal(level,tier);
    const g=new Chess(fen||undefined);
    assert.ok(!new Chess(g.fen().replace(/ ([wb]) /,(_,side)=>side==='w'?' b ':' w ').replace(/ [a-h][36] /,' - ')).isCheck(),title);
    const moves=line.split(" ").map(san=>{
      assert.ok(!g.isGameOver(),title);
      const move=g.move(san);assert.equal(move.san,san);return move.lan;
    });
    assert.ok(moves.length%2===1,title);
    if(meta?.id)assert.deepEqual([meta.id,fen,moves,meta.rating],pool.find(p=>p[0]===meta.id).slice(0,4));
    if([3,4,18,19,20,21,22,23,24,25,26,27,31].includes(i))assert.ok(g.isCheckmate(),title);
  }
  const positions=examPositions(pool,tier);
  assert.equal(positions.length,30);
  for(const [id,,moves,r] of positions){
    assert.ok(!examSet.has(id)&&!sources.includes(id));
    examSet.add(id);
    if(tier==="Beginner")assert.ok(moves.length===1&&r<=900);
    if(tier==="Intermediate")assert.ok([3,5].includes(moves.length)&&r>=1200&&r<=1750);
    if(tier==="Advanced")assert.ok(moves.length>=7&&r>=2450);
  }
  console.log("PASS",tier,groups.flatMap(g=>g[1]).length,"lessons and",positions.length,"exam positions",positions[0][3],positions.at(-1)[3]);
}
assert.deepEqual(units.sort((a,b)=>a-b),courses.map((_,i)=>i));
console.log("PASS stable lesson IDs, legal lines, correct mates, conserved theme data, unique exams");
