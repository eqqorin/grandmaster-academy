import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Chess} from "../assets/chess.mjs";
const code = readFileSync(new URL("../review.js",import.meta.url),"utf8");
new Function(code);
const section = code.slice(code.indexOf("  function spokenMove"),code.indexOf("  function setup(open)"));
const rows = new Chess();
rows.loadPgn("1. e4 e5 2. Nf3 Nc6");
const moves = rows.history({verbose:true}).map(m=>({
  fen:m.before,played:m.lan,side:m.color,turn:m.before.split(" ")[5],label:"Good"
}));
const buttons={}, events={}, spoken=[], timers=new Map();
let counter=0, cancels=0;
const doc = {hidden:false,createElement:()=>({setAttribute(){}}),addEventListener:(k,f)=>events[k]=f};
const win = {addEventListener:doc.addEventListener,SpeechSynthesisUtterance:class{constructor(t){this.text=t}},
  speechSynthesis:{speak:s=>spoken.push(s),cancel:()=>cancels++}};
const make = new Function("window","document","ChessRules","rows","setTimeout","clearTimeout", "buttons",`
  const temporary=false,complete=true,mode="played",branch=-1;
  let chosen=0;
  const E=()=>({value:"w",after(){},classList:{contains:()=>false},addEventListener(){}});
  const add=(_,tag,name)=>buttons[name]={setAttribute(){}};
  const matches=r=>!r.skip;
  function select(i){chosen=i;refreshVoice()}
  ${section}
  return {select,commentary,index:()=>chosen};
`);
const {select,commentary,index}=make(win,doc,Chess,moves,(fn,delay)=>{
  timers.set(++counter,{fn,delay});return counter;
},id=>timers.delete(id),buttons);
const say=(row,view="played",at=-1,side="w")=>commentary(row,view,at,side,Chess);
assert.match(say(moves[0]),/You moved the pawn.*center/);
assert.match(say(moves[1]),/Your opponent moved/);
assert.match(say(moves[1],"played",-1,"b"),/You moved/);
assert.match(say(moves[2]),/knight.*back rank/);
assert.match(say(moves[0],"before"),/Your turn/);
const mistake={...moves[0],played:"f2f3",label:"Mistake",needsReview:true,refutation:"e7e5",bestU:"e2e4",line:["e4","e5","Nf3"]};
assert.match(say(mistake),/Mistake.*opponent.*E 5.*instead.*E 4.*knight/);
assert.match(say(mistake,"reply"),/possible reply.*E 5/);
assert.match(say(mistake,"best",2),/knight.*F 3/);
assert.match(say({...moves[0],fen:"4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1",played:"e1c1"}),/castled queenside/);
assert.match(say({...moves[0],fen:"4k3/P7/8/8/8/8/8/4K3 w - - 0 1",played:"a7a8q"}),/promoting to a queen.*Check/);
assert.match(say({...moves[0],fen:"4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1",played:"e5d6"}),/taking the pawn en passant/);
const play=buttons["Play review"].onclick, stop=buttons["Stop voice"].onclick;
const latest=()=>spoken.at(-1);
assert.equal(spoken.length,0);
buttons["Hear move"].onclick();
latest().onend();
assert.equal(timers.size,0);
moves[1].skip=true;
play();
latest().onend();
const next=()=>[...timers.values()].find(t=>t.delay===500).fn;
const stale=next();
select(3);
stale();
assert.equal(index(),3);
play();
const old=latest();
stop();
play();
old.onend();
assert.equal(timers.size,1);
latest().onend(); next()();
assert.equal(index(),2);
assert.match(latest().text,/knight/);
doc.hidden=true;
events.visibilitychange();
assert.ok(cancels>=3);
assert.equal(timers.size,0);
doc.hidden=false;
play(); events.liveStart();
assert.equal(timers.size,0);
play(); latest().onerror();
assert.match(buttons[""].textContent,/unavailable/);
play(); events.visit({detail:"home"});
assert.equal(timers.size,0);
console.log("Review voice tests passed");
