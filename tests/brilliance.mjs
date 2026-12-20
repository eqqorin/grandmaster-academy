import {readFileSync} from "node:fs";
import vm from "node:vm";
import {Chess} from "../assets/chess.mjs";
import assert from "node:assert/strict";
const window={};
vm.runInNewContext(readFileSync("mate.js","utf8"),{window});
function check(fen,line,expected){
  const game=new Chess(fen);
  for(const move of line.split(" ")){
    assert.equal(window.academyBrilliance(game.history({verbose:true})),"");
    game.move(move);
  }
  const before=game.fen();
  assert.equal(window.academyBrilliance(game.history({verbose:true})),expected);
  assert.equal(before,game.fen());
}
check(undefined,"e4 e5 Nf3 d6 Bc4 Bg4 Nc3 g6 Nxe5 Bxd1 Bxf7+ Ke7 Nd5#","Queen sacrifice leads to mate");
check(undefined,"e4 e5 Qh5 Nc6 Bc4 Nf6 Qxf7#","");
check("6rk/6pp/7N/8/8/8/8/K7 w - - 0 1","Nf7#","Smothered mate");
check("5r1k/6pp/7N/3Q4/8/8/8/K7 w - - 0 1","Qg8+ Rxg8 Nf7#","Queen sacrifice leads to mate");
check("4k3/8/8/3N4/3q4/8/8/1K6 w - - 0 1","Nc7+ Kd7","");
check("4k3/8/8/3N4/8/8/8/K7 w - - 0 1","Nc7+","");
check("q3k3/8/8/3N4/8/8/8/1K6 w - - 0 1","Nc7+ Kd7 Nxa8","Knight fork wins the queen");
console.log("PASS resolved knight fork, queen sacrifices, smothered mate and ordinary moves without alerts");
