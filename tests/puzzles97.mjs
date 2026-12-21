// node --test tests/puzzles97.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PuzzleFlow,positionKey} from "../puzzle-flow97.js";
import {Chess} from "../assets/chess.mjs";

const read = path => JSON.parse(readFileSync(new URL("../" + path, import.meta.url)));
const base = read("assets/problems.json");
const {sets,total} = read("assets/packs97/index.json");
const pack = set => read("assets/packs97/" + set.name + ".json");
const state = () => ({wins:{}, tries:{}, days:{}, rating:1000});

test("A full cycle of skips across reloads never repeats a position", () => {
  const profile = state();
  let q = new PuzzleFlow(base,profile);
  const positions = new Set();
  const options = {target:1000};
  for (let i=0; i<q.rows.length; ++i) {
    const row = q.choose(options);
    assert.ok(row);
    positions.add(positionKey(row[1]));
    q.mark(row);
    if (i===205) q = new PuzzleFlow(base,profile,structuredClone(q.snapshot));
    options.previous = row[0];
  }
  assert.equal(positions.size,1394);
  assert.equal(q.choose(options),undefined);
  q.reset(options);
  assert.notEqual(q.choose(options)[0],options.previous);
  assert.equal(q.report().mastered,0);
});

test("Adaptive targets, motif-specific cycles and clean recovery", () => {
  const profile = state();
  const q = new PuzzleFlow(base,profile);
  const easy = q.choose({target:500});
  const hard = q.choose({target:2300});
  assert.ok(easy[3]<600 && hard[3]>2200);
  const options = {target:1000,theme:"fork"};
  const count = q.rows.filter(r=>r[4]==="fork").length;
  for(let i=0;i<count;i++){
    const row = q.choose(options);
    assert.equal(row[4],"fork");
    q.mark(row);
  }
  assert.equal(q.choose(options),undefined);
  q.reset(options);
  const fork=q.choose(options);
  assert.ok(fork);
  assert.notEqual(q.choose({target:fork[3]})[4],"fork");
  profile.tries[fork[0]]={theme:"fork",errors:1,clean:0,total:0};
  assert.equal(q.choose({target:2300,review:true}),fork);
  q.recovery(fork[0],false);
  profile.wins[fork[0]]="today";
  assert.equal(q.report().recovery,0);
  assert.equal(q.report().mastered,1);
  q.recovery(fork[0],true);
  assert.equal(q.report().recovery,1);
});

test("Two legacy IDs for a shared position cannot earn double credit", () => {
  const profile=state();
  profile.wins["05EX9"]="yesterday";
  const q=new PuzzleFlow(base,profile);
  assert.ok(q.won("01Me6"));
  assert.equal(q.report().mastered,1);
  assert.equal(q.choose({theme:"pawnEndgame",target:1074})[0]==="01Me6",false);
});

test("Expansion selects a relevant real pack, persists misses and awards XP once", () => {
  const profile=state(), q=new PuzzleFlow(base,profile);
  q.catalog=sets;
  assert.equal(q.report().total,total+1394);
  assert.equal(q.report().motifs.length,19);
  const options={theme:"quietMove",target:1700};
  const set=q.pack(options);
  assert.ok(set.low<=1700 && set.high>=1700);
  const rows=pack(set);
  q.add(rows,set.name);
  const row=q.choose(options);
  assert.equal(row[4],options.theme);
  const board=new Chess(row[1]);
  for(const move of row[2])board.move(move);
  const id=row[0];
  q.mark(row);
  profile.tries[q.recordKey(id)]={theme:row[4],total:1,errors:1,clean:0};
  q.recovery(id,true);
  const restored = new PuzzleFlow(base,profile,structuredClone(q.snapshot));
  restored.catalog=sets;
  assert.equal(restored.report().recovery,1);
  assert.equal(restored.pack({review:true,target:1000}).name,set.name);
  restored.add(rows,set.name);
  assert.equal(restored.choose({review:true,target:1000})[0],id);
  restored.recovery(id,false);
  assert.equal(restored.creditExtra(id,"today"),true);
  assert.equal(restored.creditExtra(id,"today"),false);
  assert.equal(profile.bonus,10);
  assert.equal(profile.days.today,1);
  assert.equal(restored.report().mastered,1);
  assert.equal(restored.report().recovery,0);
  assert.ok(Object.values(profile.puzzle97).every(v=>v.wins.length<=250&&v.misses.length<=250));
});

test("Interactive lab skips, solves, recovers and cancels auto-next across modes",async t=>{
  const dom=new Map(), local=new Map(), bus=new EventTarget(), timers=new Map();
  let timerId=0, lastPack;
  const elem=id=>{
    if(!dom.has(id))dom.set(id,{
      id,value:"",textContent:"",hidden:false,dataset:{},children:[],style:{},parentElement:{},
      add(){},addEventListener(){},setAttribute(){},querySelector(){return null},
      classList:{contains(){return true},add(){},remove(){}},
      before(){},after(){},querySelectorAll(){return []},
      replaceChildren(){this.children=[]},append(...children){this.children.push(...children)}
    });
    return dom.get(id);
  };
  globalThis.document={hidden:false,getElementById:elem,addEventListener(){},querySelector:elem,
    createElement:tag=>elem(Symbol(tag))};
  globalThis.window=Object.assign(bus,{academyLocalProfile:"guest"});
  globalThis.Option=class {};
  globalThis.glyph={};
  globalThis.localStorage={getItem:k=>local.get(k)||null,setItem:(k,v)=>local.set(k,v)};
  globalThis.page=detail=>bus.dispatchEvent(new CustomEvent("visit",{detail}));
  t.mock.method(globalThis,"fetch",async url=>({ok:true,json:async()=>{
    if(String(url).includes("index.json"))return {schema:1,sets,total};
    if(String(url).includes("packs97/"))return lastPack=read("assets/packs97/"+String(url).split("/").at(-1));
    return base;
  }}));
  t.mock.method(globalThis,"setTimeout",(fn,delay)=>{timers.set(++timerId,{fn,delay});return timerId});
  t.mock.method(globalThis,"clearTimeout",id=>timers.delete(id));
  const academy=await import("../academy.js");
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  await settle();
  assert.equal(window.academyPuzzle97().total,total+1394);
  const current=()=>elem("level").textContent.split(" ")[1];
  const play=move=>{
    for(const s of [move.slice(0,2),move.slice(2,4)])
      elem("studyBoard").children.find(b=>b.dataset.square===s).onclick();
    if(move.length===5)elem("promote").children.find(b=>b.textContent.includes("="+move[4].toUpperCase())).onclick();
  };
  const solve=row=>row[2].filter((_,i)=>i%2===0).forEach(play);
  window.openPuzzleLab97();
  const ids = new Set();
  for(let i=0;i<20;i++){ids.add(current());elem("another").onclick()}
  assert.equal(ids.size,20);
  const row=base.find(r=>r[0]===current());
  const wrong=new Chess(row[1]).moves({verbose:true}).find(m=>m.lan!==row[2][0]&&!m.san.includes("#"));
  play(wrong.lan);
  assert.equal(window.academyPuzzle97().recovery,1);
  solve(row);
  assert.equal(timers.size,1);
  assert.equal(window.academyScore().xp,0);
  elem("recovery97").onclick();
  assert.equal(timers.size,0);
  solve(row);
  assert.equal(timers.size,0);
  assert.equal(window.academyPuzzle97().recovery,0);
  assert.equal(window.academyScore().xp,10);
  elem("continue").onclick();
  const next=base.find(r=>r[0]===current());
  solve(next);
  assert.equal(timers.size,1);
  const [{fn,delay}]=timers.values();
  assert.equal(delay,2400);
  fn();
  assert.notEqual(current(),next[0]);
  assert.equal(window.academyScore().xp,20);
  academy.startPlan84([row],()=>{},()=>{});
  assert.equal(elem("flow97").hidden,true);
  solve(row);
  assert.equal(timers.size,0);
  assert.equal(window.academyScore().xp,20);
  academy.nextLesson().open();
  assert.equal(elem("puzzleModes97").hidden,true);
  window.openPuzzleLab97();
  assert.equal(elem("flow97").hidden,false);
  elem("motif").value="quietMove";
  await elem("motif").onchange();
  assert.equal(elem("outcome").textContent,"");
  const extra=lastPack.find(r=>r[0]===current());
  assert.ok(extra);
  solve(extra);
  assert.equal(timers.size,1);
  page("home");
  assert.equal(timers.size,0);
  assert.equal(window.academyScore().xp,30);
  assert.ok(local.has("gm84:guest:lab97"));
  await t.test("Starter 6/6 continues to the full lab and explicit replay preserves credit",async()=>{
    globalThis.matchMedia=()=>({matches:false,addEventListener(){}});
    Object.assign(window,{academyOutcome(){},academyMark(){},academyBrilliance(){}});
    elem("enginebar").firstElementChild={style:{}};
    elem("apos").value="start";
    elem("amode").value="free";
    elem("aside").value="w";
    await import("../arena.js");
    const solutions=["e1e8","g5g7","d5f6","e4d5","e8e1","a1e1"];
    for(let round=0;round<2;round++){
      page("tactics");
      if(round)elem("replay97").onclick();
      for(const [i,move] of solutions.entries()){
        assert.equal(elem("ttitle").textContent,"Puzzle "+(i+1));
        for(const s of [move.slice(0,2),move.slice(2)])
          elem("tboard").children.find(b=>b.dataset.square===s).onclick();
        assert.equal(elem("tturn").textContent,"Solved");
        if(i<5)elem("tnext").onclick();
      }
      assert.match(elem("tstats").textContent,/6\/6 clean solves/);
      assert.equal(elem("replay97").hidden,false);
      assert.equal(elem("tnext").textContent,"Continue to Puzzle Lab");
      let visit;
      bus.addEventListener("visit",e=>{visit=e.detail},{once:true});
      elem("tnext").onclick();
      assert.equal(visit,"lab");
      assert.equal(window.academyScore().xp,90);
    }
  });
});
