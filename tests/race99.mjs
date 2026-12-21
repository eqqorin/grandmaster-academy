import test from "node:test";
import assert from "node:assert/strict";
import {parseRace99,raceURL99} from "../race99.js";
import {readFileSync} from "node:fs";
test("Friend links isolate the puzzle and scores from the user's URL",()=>{
  const first={ms:10528,misses:1},second={ms:12015,misses:0};
  const base="https://example.invalid/club/?account=1&code=private#access_token=local";
  for(const extra of [null,second]){
    const url=new URL(raceURL99(base,"0000H",first,extra));
    assert.equal(url.href,"https://example.invalid/club/?go=lab&race=0000H.10528.1"+(extra?".12015.0":""));
    assert.deepEqual(parseRace99(url.searchParams.get("race")),{id:"0000H",first,second:extra});
  }
});
test("Invalid and out-of-bounds results are rejected",()=>{
  for(const t of [0,undefined,null,"","12345","12345.1.1.1","0000H.0.0","0000H.0.0.1.0",
    "0000H.-3.0","0000H.4.2.86400001.0","0000H.1.20001","<tag>.1.0","0000H.1.0#fake"])
    assert.equal(parseRace99(t),null);
  assert.throws(()=>raceURL99("https://example.invalid","0000H",{ms:86400001,misses:1}));
});
test("Every challenge pool has playable positions and shareable IDs",()=>{
  const rows=JSON.parse(readFileSync(new URL("../assets/problems.json",import.meta.url)));
  const levels=[0,0,0];
  for(const [id,,line,rating] of rows){
    assert.equal(parseRace99(id+".1.0").id,id);
    assert.equal(line.length%2,1);
    levels[rating<=1000?0:rating<=1600?1:2]++;
  }
  assert.ok(levels.every(n=>n>0));
});
