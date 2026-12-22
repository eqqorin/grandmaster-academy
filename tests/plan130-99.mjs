import {test} from "node:test";
import assert from "node:assert/strict";
import {prepare} from "../supabase/worker129/plan130.mjs";

test("Reusing a verified sample preserves move comparisons without replaying the board",()=>{
  const moves=Array(32).fill("e2e4");
  moves[24]="c3d5";
  const rows=[{ply:21,side:"w",played:"e2e4",recapture:null},{ply:26,side:"b",played:"e2e4",recapture:"d5"}];
  const initial=prepare({moves,plan:null},()=>rows);
  assert.deepEqual(initial.checkpoint,{plan:[21,-26]});
  const next=prepare({moves,...initial.checkpoint},()=>assert.fail("Repeated replay"));
  assert.deepEqual(next,{rows,checkpoint:{}});
  assert.deepEqual(prepare({moves},()=>rows),{rows,checkpoint:{}});
  for(const plan of [[21,21],[24,23],[20],[33],["25"],[26.5],[-21,99]])
    assert.throws(()=>prepare({moves,plan}),/Invalid/);
  assert.throws(()=>prepare({moves:[...moves,"e2e4\\nquit"],plan:[21]}),/Invalid/);
});
