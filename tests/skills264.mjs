// node tests/skills264.mjs (all assets required in CI)
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {Chess} from "../assets/chess.mjs";
import {dailyBank264,selectDaily,topicMotifs264,motifNames264} from "../daily254.mjs";
import {drills264} from "../drills264.mjs";
import {finals264,finalKey264,openFinal264,markFinal264,drillCues264} from "../skills264.mjs";

const path=name=>new URL("../"+name,import.meta.url);
const read=name=>readFileSync(path(name),"utf8");
const core=JSON.parse(read("assets/problems.json"));
const bank=dailyBank264(core),lookup=new Map(bank.map(r=>[r[0],r]));
assert.equal(lookup.size,bank.length);
assert.equal(drills264.length,243);
const boards=new Set();
const mates=g=>g.moves().some(s=>s.endsWith("#"));
const other=s=>s==="w"?"b":"w";
for(const [id,fen,line,rating,theme] of drills264){
 assert.match(id,/^d264_[a-zA-Z0-9]{5}$/);
 assert.ok(!boards.has(fen.split(" ")[0]),id);
 boards.add(fen.split(" ")[0]);
 assert.ok(rating>=100&&rating<=4000&&line.length%2===1&&drillCues264[theme]&&motifNames264[theme],id);
 const g=new Chess(fen),us=g.turn(),enemy=other(us);
 assert.ok(!g.isAttacked(g.findPiece({type:"k",color:enemy})[0],us),id);
 const threatened=g.isAttacked(line[0].slice(0,2),enemy);
 const m=g.move(line[0]);
 assert.equal(m.lan,line[0],id);
 switch(theme){
  case "preventMate":{
   const fields=fen.split(" ");
   // Analyze the mating threat if the defending side were to pass.
   fields[1]=enemy;fields[3]="-";
   assert.ok(mates(new Chess(fields.join(" "))),id+" lacks a mating threat");
   assert.ok(!mates(g)&&!g.isCheckmate(),id+" must defend, not deliver mate");
   if(line.length===1){
    const before=new Chess(fen);
    const safe=before.moves({verbose:true}).filter(move=>!mates(new Chess(move.after)));
    assert.deepEqual(safe.map(move=>move.lan),line,id+" must have exactly one defense");
   }
   break;
  }
  case "knightFork":
   assert.equal(m.piece,"n",id);
   assert.ok(g.board().flat().filter(p=>p&&p.color===enemy&&"qkr".includes(p.type)
    &&g.attackers(p.square,us).includes(m.to)).length>=2,id);
   break;
  case "promotion":assert.ok(m.promotion,id);break;
  case "capture":assert.ok(m.captured,id);break;
  case "forcingCheck":assert.ok(g.isCheck()&&!g.isCheckmate(),id);break;
  case "endgame":assert.ok(new Chess(fen).board().flat().filter(Boolean).length<=9,id);break;
  case "quietMove":assert.ok(!m.captured&&!m.promotion&&!g.isCheck()&&!new Chess(fen).isCheck(),id);break;
  case "pieceSafety":assert.ok(threatened&&"qrbn".includes(m.piece)&&!g.isAttacked(m.to,enemy),id);break;
  case "openingTactic":assert.ok(new Chess(fen).moveNumber()<=10,id);break;
  default:assert.fail(theme);
 }
 for(const move of line.slice(1)){
  assert.ok(!g.isGameOver(),id);
  assert.equal(g.move(move).lan,move,id);
 }
}
for(const [,fen,line,,theme] of core.filter(r=>r[4]==="mateIn1")){
 const g=new Chess(fen);
 assert.equal(line.length,1,theme);
 g.move(line[0]);assert.ok(g.isCheckmate());
}
const topics={"Prevent checkmate":"preventMate","Missed checkmate":"mateIn1","Knight fork":"knightFork",
 Promotion:"promotion","Find the capture":"capture","Find a forcing check":"forcingCheck",
 "Endgame technique":"endgame","Improve the position":"quietMove"};
const settings={bank,rating:1200,history:{games:[]},day:20792,defaultTopic:"Tactics",primary:"fork",secondary:"pin"};
for(const [weeklyTopic,motif] of Object.entries(topics)){
 assert.equal(topicMotifs264[weeklyTopic],motif);
 const supportTopic=motif==="knightFork"?"Prevent checkmate":"Knight fork";
 for(const rating of [400,1200,1700,2400]){
  const plan=selectDaily({...settings,rating,weeklyTopic,supportTopic});
  assert.equal(plan.first,motif);
  assert.equal(plan.secondary,topics[supportTopic]);
  assert.equal(new Set(plan.ids).size,5);
  for(const [i,id] of plan.ids.entries()){
   const expected=i<plan.share?motif:topics[supportTopic];
   const count=i<plan.share?plan.share:5-plan.share;
   const nearest=bank.filter(r=>r[4]===expected).map(r=>Math.abs(r[3]-rating)).sort((a,b)=>a-b);
   assert.equal(lookup.get(id)[4],expected);
   assert.ok(Math.abs(lookup.get(id)[3]-rating)<=Math.max(150,nearest[count-1]),id);
  }
 }
}
const week={...settings,weeklyTopic:"Prevent checkmate",supportTopic:"Knight fork"};
const chosen=selectDaily(week);
const trials=chosen.ids.map(id=>({id,day:week.day,ok:true,at:Date.now()}));
const next=selectDaily({...week,day:week.day+1,history:{games:[],trials}});
assert.ok(!next.ids.some(id=>chosen.ids.includes(id)));
const saved={...chosen,started:true,done:[chosen.ids[1]]};
const locked=selectDaily({...week,weeklyTopic:"Promotion",saved});
assert.deepEqual(locked.ids,chosen.ids);
assert.deepEqual(locked.done,saved.done);
assert.equal(locked.upcoming,"Promotion");
const previous=selectDaily({...settings,weeklyTopic:"Missed checkmate"});
const old={...previous,focus:"Prevent checkmate",started:true};
const resumed=selectDaily({...week,history:{games:[],workout:old}});
assert.deepEqual(resumed.ids,previous.ids);
assert.equal(resumed.topic,"Saved practice");
assert.equal(resumed.first,"mateIn1");
console.log("Passed all coaching objectives, legal continuations, level fit, freshness and set recovery.");

// Exhaustive bounded mate proof. Use the bundled chess.js move generator
// directly to skip formatting SAN for the large number of discarded branches.
// Attacker needs one success, defender needs one escape to refute a key.
function force(g,plies,attacking=true){
 if(!plies)return g.isCheckmate();
 const moves=g._moves();
 if(!moves.length)return !attacking&&g.isCheck();
 for(const m of moves){
  g._makeMove(m);
  const won=force(g,plies-1,!attacking);
  g._undoMove();
  if(won===attacking)return attacking;
 }
 return !attacking;
}
assert.equal(finals264.length,5);
const heldOut=new Set();
const {catalog}=await import("../decisions264.mjs");
const reviewLayouts=new Set(catalog.map(c=>c.fen.split(" ")[0]));
for(const [family,fen,line] of finals264){
 const g=new Chess(fen);
 assert.ok(!g.isCheck()&&!g.isAttacked(g.findPiece({type:"k",color:other(g.turn())})[0],g.turn()));
 const layout=fen.split(" ")[0];
 assert.ok(!heldOut.has(layout));
 heldOut.add(layout);
 const moves=line.split(" ");
 assert.equal(moves.length,5);
 for(let i=0;i<moves.length;i++){
  if(i%2===0){
   if(i<4)assert.ok(!force(g,3-i),family+" must not have a shorter mate");
   const winning=g.moves({verbose:true}).filter(m=>force(new Chess(m.after),4-i,false));
   assert.deepEqual(winning.map(m=>m.lan),[moves[i]],family+" must have a unique key");
   if(i===0)assert.ok(!winning[0].captured&&!winning[0].san.includes("+"));
  }
  assert.equal(g.move(moves[i]).lan,moves[i]);
 }
 assert.ok(g.isCheckmate());
}
const s={tries:{},wins:{"climb204-x0":"legacy"}};
for(let i=0;i<5;i++){
 const key=finalKey264(i);
 assert.equal(openFinal264(s,key),true);
 markFinal264(s,key,true,i%2===0);
 assert.equal(openFinal264(JSON.parse(JSON.stringify(s)),key),false);
 markFinal264(s,key,false,i%2!==0);
 assert.equal(s.tries[key].firstLook,i%2===0?"solved":"missed");
}
assert.equal(openFinal264(s,"unit1"),null);
const abandoned={tries:{},wins:{}};
assert.equal(openFinal264(abandoned,finalKey264(2)),true);
assert.equal(openFinal264(abandoned,finalKey264(2)),false);
assert.equal(abandoned.tries[finalKey264(2)].firstLook,"opened");
assert.equal(s.wins["climb204-x0"],"legacy");

const partial=!process.env.CI&&process.argv.includes("--partial");
const packs=JSON.parse(read("assets/packs97/index.json")).sets;
let checked=0;
for(const file of ["assets/problems.json","drills264.mjs","curriculum-bank142.js","courses.js",
 ...packs.map(p=>"assets/packs97/"+p.name+".json")]){
 if(partial&&!existsSync(path(file)))continue;
 const source=read(file);
 for(const layout of heldOut)assert.ok(!source.includes(layout+" "),file+" overlaps final exam");
 for(const layout of reviewLayouts)assert.ok(!source.includes(layout+" "),file+" overlaps review position "+layout);
 checked++;
}
console.log("Proved all five quiet keys, defensive branches, first-attempt accounting and disjoint positions across",checked,"files.");
