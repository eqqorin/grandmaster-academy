import test from "node:test";
import assert from "node:assert/strict";
import {Chess} from "../assets/chess.mjs";
import {compare,inspect,moments,schedule} from "../trainer.js";

test("critical choices, legal branches and alternatives",()=>{
  const g=new Chess();
  g.move("f3");g.move("e5");
  const r={fen:g.fen(),side:"w",before:0,after:-100,best:"e4",line:["e4","Nc6"],candidates:["e4 Nc6","d3 d5"],san:"g4",played:"g2g4",refutation:"d8h4"};
  assert.equal(moments([{...r,after:-1},r],"w")[0].i,1);
  assert.equal(moments([r],"b").length,0);
  assert.equal(compare(r,["g2g4"]).line[1],"Qh4#");
  assert.equal(compare(r,["e2e4","d7d5"]).divergence,1);
  assert.equal(compare(r,["d2d3"]).top,false);
  assert.equal(compare(r,["a2a3"]).line,undefined);
  assert.throws(()=>compare(r,["a2a5"]));
  assert.match(inspect(r.fen)[0],/39 material/);
});
test("same day retries cannot skip retention intervals",()=>{
  const first=schedule(null,false,0);
  assert.equal(first.due,86400000);
  assert.deepEqual(schedule(first,true,5),first);
  const next=schedule(first,true,first.due);
  assert.equal(next.stage,1);
  assert.equal(schedule(next,false,next.due).stage,0);
});
