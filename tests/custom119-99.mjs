import test from "node:test";
import assert from "node:assert/strict";
import { Chess,DEFAULT_POSITION } from "../assets/chess.mjs";
import { check119,command119 } from "../custom-rules119.mjs";
const id="f666e0d2-67f8-4558-ab22-c833df6ab234";
const odds=DEFAULT_POSITION.replace("RNBQKBNR","RNB1KBNR");
const start="4k3/8/8/8/8/8/8/R3K2R b KQ - 0 1";

test("Players can add pieces, remove the queen, start with Black, and change castling rights",()=>{
  for(const fen of [DEFAULT_POSITION,odds,start,DEFAULT_POSITION.replace("8/8/8/8","8/8/8/QQQQQQQQ")])
    assert.equal(check119(Chess,fen),fen);
  assert.equal(check119(Chess,start.replace("0 1","50 93")),start);
  for(const bad of ["",start.replace("k","K"),start.replace("4k3","2k1k3"),
    start.replace("4k3","4k1P1"),start.replace("R3K2R","4K2R"),
    start.replace("4k3","k7").replace(" b "," w "),start.replace(" - "," d3 "),
    "8/8/3k4/3K4/8/8/8/8 w - - 0 1","8/5k2/8/8/8/8/8/K7 w - - 0 1",
    "k7/1Q6/2K5/8/8/8/8/8 b - - 0 1","k7/2Q5/2K5/8/8/8/8/8 b - - 0 1"])
    assert.throws(()=>check119(Chess,bad),bad);
});

test("Only an unrated invitation with validated setup fields reaches the server",async()=>{
 const args={op:"invite",handle:"Player1",fen:odds,seconds:600,side:"b"};
 const calls=[];
 const call=async(op,payload)=>{calls.push({op,...payload});return {id}};
 await command119(Chess,call,{...args,actor:"other",rated:true,outcome:"1-0",moves:["a2a4"]});
 for(const invalid of [{fen:"bad"},{seconds:601},{handle:""},{side:"black"},{op:"queue"}])
   assert.ok((await command119(Chess,call,{...args,...invalid})).error);
 assert.deepEqual(calls,[args]);
});

test("Authoritative replay starts on the custom position, honors Black to move and legal checks",async()=>{
 const game={id,fen:start,moves:[],side:"b",status:"active",version:2};
 const writes=[];
 const call=async(op,args)=>{if(op==="read")return game;writes.push(args);return args};
 const play=(move,v=game.version)=>command119(Chess,call,{id,op:"move",version:v,move,fen:DEFAULT_POSITION,outcome:"1-0"});
 assert.equal((await play("e7e5")).error,"illegal");
 assert.equal((await play("e8e7",1)).error,"stale");
 assert.deepEqual(await play("e8e7"),{move:"e8e7",id,version:2});
 game.moves.push("e8e7");game.version++;
 assert.equal((await play("e7e6")).error,"turn");
 game.side="w";
 assert.equal((await play("e1g1")).move,"e1g1");
 assert.equal(writes.length,2);
 game.moves=[];game.fen="7k/8/5KQ1/8/8/8/8/8 w - - 0 1";
 assert.deepEqual(await play("g6g7"),{id,version:3,move:"g6g7",outcome:"1-0",reason:"Checkmate"});
 assert.equal((await play("g6f7")).reason,"Stalemate");
 game.fen="7k/P7/8/8/8/4K3/8/8 w - - 0 1";
 assert.equal((await play("a7a8")).error,"illegal");
 assert.equal((await play("a7a8n")).reason,"Insufficient material");
});
