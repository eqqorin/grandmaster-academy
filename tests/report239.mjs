import test from "node:test";
import assert from "node:assert/strict";
import {Chess} from "../assets/chess.mjs";
import {profile,decisions,analyze} from "../report239.js";

test("coaching uses member rating, side Elo, or explicit fallback and override",()=>{
  assert.deepEqual([799,800,1200,1600,2000].map(x=>profile(x,"2300").index),[0,1,2,3,4]);
  assert.equal(profile(null,"1900").index,3);
  assert.equal(profile(null,"?").source,"Rating unknown");
  assert.equal(profile(2200,"?","0").index,0);
});
test("selected side and actual reply remain separate from the engine branch",()=>{
  const game=new Chess();
  game.loadPgn("1. f3 e5 2. g4 Qh4#");
  const rows=game.history({verbose:true}).map((m,i)=>({
    fen:m.before,side:m.color,san:m.san,number:i<2?"1.":"2.",played:m.lan,
    bestU:m.lan,best:m.san,line:[m.san],loss:0,reply:"",label:"Best move"
  }));
  Object.assign(rows[2],{loss:100,bestU:"e2e4",best:"e4",line:["e4","Nc6"],refutation:"d8h4",reply:"Qh4#",label:"Blunder",afterText:"−M1",bestText:"−0.40",reason:"Test the king."});
  const own=decisions(rows,"w");
  assert.equal(own[0].i,2);
  assert.equal(decisions(rows,"b").length,2);
  assert.equal(decisions(rows.slice(0,1),"b").length,0);
  const report=analyze(rows,own,own[0],0,8,"Lite");
  assert.equal(report.length,11);
  assert.match(JSON.stringify(report[9]),/After e4 the opponent has no mate in one/);
  assert.match(JSON.stringify(report[1]),/New attacks by the moving piece/);
  assert.match(JSON.stringify(report[2]),/Mate in one.*Qh4#/);
  assert.match(JSON.stringify(report[5]),/e4 Nc6.*Actual reply.*Qh4#/);
  assert.notDeepEqual(report[4],analyze(rows,own,own[0],4,8,"Lite")[4]);
  const black=decisions(rows,"b");
  assert.match(JSON.stringify(analyze(rows,black,black[1],3,8,"Lite")[2]),/Checkmate/);
});
