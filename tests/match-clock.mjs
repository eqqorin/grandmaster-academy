import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";

const src = readFileSync(new URL("../online.js", import.meta.url), "utf8");
const code = src.slice(src.indexOf("function matchTime("), src.indexOf("let lastFlag"));
function output() {
  const flags = new Set();
  return { flags, dataset: {}, hasAttribute: () => true,
    classList: { toggle: (key, active) => active ? flags.add(key) : flags.delete(key) } };
}

test("match clock preserves positive time and preserves daily deadlines", () => {
  const { matchTime } = vm.runInNewContext(code + "\n({matchTime})");
  for (const [ms, value] of [[-1,"0:00"],[0,"0:00"],[1,"0:00.1"],[101,"0:00.1"],
    [4999,"0:04.9"],[9999,"0:09.9"],[10000,"0:10"],[10001,"0:11"],[60000,"1:00"]])
    assert.equal(matchTime(ms, false), value);
  assert.equal(matchTime(9870, false, false), "0:10");
  assert.equal(matchTime(90000000, true), "1d 1h 0m");
});

test("warnings follow the running side and clear on move confirmation", () => {
  const myTime = output(), opTime = output();
  const state = { visible:true, document:{hidden:false}, updateConnection(){}, preview:false,
    game:{white_ms:30000, black_ms:4100, side:"w", seconds:60, id:"test"},
    performance:{now:()=>0}, displayedAt:0, live:()=>true, board:{turn:()=>"w"},
    el:id=>({myTime,opTime})[id], navigator:{onLine:false}, window:{} };
  vm.runInNewContext(code, state);
  for (const ms of [30000,29999,10001,10000,5000,4999,0,31000]) {
    state.game.white_ms = ms;
    state.tick();
    assert.equal(myTime.flags.has("warning85"), ms>0 && ms<30000);
    assert.equal(myTime.flags.has("low"), ms<=10000);
    assert.equal(myTime.flags.has("criticalTime"), ms>0 && ms<5000);
    assert.equal(opTime.flags.size, 0);
  }
  state.board.turn = () => "b";
  state.tick();
  assert.ok(opTime.flags.has("criticalTime"));
  assert.equal(myTime.flags.size, 0);
});
