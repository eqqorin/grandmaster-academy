import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Chess} from "../assets/chess.mjs";
const sql=readFileSync(new URL("../database/league265.sql",import.meta.url),"utf8");
const templates=JSON.parse(sql.split("$boards$")[1]);
assert.equal(templates.length,5);
const positions=new Set();
for(const [slot,[prompt,base,piece,from,to,white,black]] of templates.entries()){
 const starts=from.split(" "),goals=to.split(" ");
 assert.equal(starts.length,goals.length);
 for(const [i,src] of starts.entries())for(const wp of white.split(" "))for(const bp of black.split(" ")){
  const squares=[...base.split(" "),piece+src,"P"+wp,"p"+bp];
  if(slot===2)squares.push("r"+goals[i]);
  for(let flip=0;flip<4;flip++){
   const sq=s=>(flip%2?"hgfedcba":"abcdefgh")[s.charCodeAt(0)-97]+(flip<2?s[1]:9-Number(s[1]));
   const us=flip<2?"w":"b",enemy=us==="w"?"b":"w";
   const g=new Chess("8/8/8/8/8/8/8/8 "+us+" - - 0 1",{skipValidation:true});
   for(const unit of squares){
    const cell=sq(unit.slice(1));
    assert.ok(!g.get(cell));
    assert.ok(g.put({type:unit[0].toLowerCase(),color:unit[0].toUpperCase()===unit[0]?us:enemy},cell));
   }
   assert.ok(!g.isCheck()&&!g.isAttacked(g.findPiece({type:"k",color:enemy})[0],us));
   const fen=g.fen();
   assert.ok(!positions.has(fen));positions.add(fen);
   const mate=b=>b.moves().some(m=>m.endsWith("#"));
   if(slot===4)assert.ok(mate(new Chess(fen.replace(" "+us+" "," "+enemy+" "))));
   const solutions=g.moves({verbose:true}).filter(m=>{
    if(slot===0||slot===3)return m.san.endsWith("#");
    if(slot===1)return m.piece==="n"&&m.san.includes("+")&&new Chess(m.after).attackers(sq("d8"),us).includes(m.to);
    if(slot===2)return m.piece==="b"&&m.captured==="r"&&!new Chess(m.after).isAttacked(m.to,enemy);
    return m.piece==="n"&&!mate(new Chess(m.after));
   });
   assert.deepEqual(solutions.map(m=>m.lan),[sq(src)+sq(goals[i])],prompt+" "+fen);
  }
 }
}
console.log("Passed",positions.size,"unique weekly challenge positions with exactly one solution each.");
