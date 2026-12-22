import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Chess} from "../assets/chess.mjs";

globalThis.window={academyLocalProfile:"local-coach"};
const {activity124,focus124,pick124}=await import("../coach124.js");
const now=Date.UTC(2026,11,21,18), day=Math.floor(now/86400000);
const last={id:"1",rated:false,white:false,result:"1-0",stamp:new Date(now-1000).toISOString(),reason:"Checkmate",opponent:"Knight"};
const check={score:2,goal:1};
const archive={entries:[{time:now,title:"Pawn Endgame",mistakes:2,solved:false}]};
const review={source:"game.1",side:"w",day,all:{n:20,score:70},blunders:1,coach99:{mate:[2,1]}};

test("coach respects real outcomes, local weakness, selected goal and review sample",()=>{
  assert.equal(focus124({now,goal:3}).key,"endings");
  assert.equal(focus124({now,goal:3,check}).key,"fork");
  assert.equal(focus124({now,goal:3,check,archive}).key,"endings");
  assert.equal(focus124({now,goal:3,check,archive,played:[{day,loose:1}]}).key,"safety");
  assert.equal(focus124({now,goal:3,check,archive,history:[last]}).key,"defense");
  assert.equal(focus124({now,goal:3,check,archive,history:[{...last,white:true}]}).key,"endings");
  const choice=focus124({now,goal:3,check,archive,history:[last],reviews:[review,review]});
  assert.equal(choice.key,"mate");
  assert.match(choice.why,/1 game review · 1 missed mate in one/);
  assert.equal(focus124({now:now+8*86400000,goal:4,archive,history:[last],reviews:[review]}).key,"opening");
});

test("home facts exclude bots, cancellations, unfinished and stale Sprint results",()=>{
  const sprint={day:"2026-12-21",solved:1,missed:2};
  assert.equal(activity124([{...last,bot:true},{...last,aborted:true},last],sprint,sprint.day),
    "2 missed in Daily Sprint · Loss vs Knight");
  assert.equal(activity124([{...last,white:true}],sprint,"2026-12-22"),"Win vs Knight");
  assert.equal(activity124([{...last,result:"1/2-1/2"}],null,sprint.day),"Draw vs Knight");
  assert.equal(activity124([{...last,result:"*"}],{...sprint,missed:3},sprint.day),"");
});

test("every focus yields three distinct legal Academy puzzles, prioritizing fresh positions",()=>{
  const read=file=>readFileSync(new URL("../"+file,import.meta.url),"utf8");
  const safety=JSON.parse(read("insights85.js").match(/const safetyIds=(\[.*?\]);/)[1]);
  const bank=JSON.parse(read("assets/problems.json"));
  for(const key of ["defense","safety","mate","attack","capture","check","fork","line","endings","opening"]){
    const pick=wins=>pick124(bank,key,800,wins,day,safety);
    const rows=pick({});
    assert.equal(rows.length,3,key);
    assert.equal(new Set(rows.map(r=>r[1])).size,3);
    for(const [id,fen,line] of rows){
      const c=new Chess(fen);
      for(const move of line)assert.ok(c.move(move));
      if(key==="safety")assert.ok(safety.includes(id));
    }
    assert.ok(pick({[rows[0][0]]:day}).every(r=>r[0]!==rows[0][0]));
  }
});
