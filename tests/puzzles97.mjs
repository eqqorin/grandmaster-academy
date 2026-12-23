// node --test tests/puzzles97.mjs
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {PuzzleFlow,positionKey,puzzleRatingAfter} from "../puzzle-flow97.js";
import {Chess} from "../assets/chess.mjs";

const read = path => JSON.parse(readFileSync(new URL("../" + path, import.meta.url)));
const base = read("assets/problems.json");
const {sets,total} = read("assets/packs97/index.json");
const pack = set => read("assets/packs97/" + set.name + ".json");
const state = () => ({wins:{}, tries:{}, days:{}, rating:1000});

test("Puzzle rating respects relative difficulty and the existing range",()=>{
  assert.equal(puzzleRatingAfter(1000,1000,true),1032);
  assert.equal(puzzleRatingAfter(1000,1000,false),968);
  assert.ok(puzzleRatingAfter(1000,1600,true)>puzzleRatingAfter(1000,600,true));
  assert.ok(puzzleRatingAfter(1000,1600,false)>puzzleRatingAfter(1000,600,false));
  assert.equal(puzzleRatingAfter(400,400,false),400);
  assert.equal(puzzleRatingAfter(2600,2600,true),2600);
  assert.equal(puzzleRatingAfter(1000,NaN,true),1000);
});
test("Rating eligibility follows existing mastery, unresolved misses and legacy aliases",()=>{
  const profile=state(), q=new PuzzleFlow(base,profile);
  const row=q.choose({target:1000}), id=row[0];
  const after=q.rateFirst(id,false);
  assert.ok(after<1000);
  profile.tries[id]={theme:row[4],errors:1,clean:0,total:0};
  q.recovery(id,true);
  assert.equal(q.rateFirst(id,false),after);
  assert.equal(q.rateFirst(id,true),after);
  const restored=new PuzzleFlow(base,structuredClone(profile));
  assert.equal(restored.rateFirst(id,true),after);
  restored.recovery(id,false);restored.state.wins[id]="today";
  assert.equal(restored.rateFirst(id,true),after);
  restored.state.wins["05EX9"]="today";
  assert.equal(restored.rateFirst("01Me6",true),after);
  const set=sets[0];
  restored.add(pack(set),set.name);
  const extra=pack(set)[0], before=restored.state.rating;
  const result=restored.rateFirst(extra[0],false);
  assert.equal(result,puzzleRatingAfter(before,extra[3],false));
  restored.recovery(extra[0],true);
  assert.equal(restored.rateFirst(extra[0],true),result);
});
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

test("Lab advances immediately and preserves the prior solution across mode changes",async t=>{
  const dom=new Map(), local=new Map(), bus=new EventTarget(), timers=new Map();
  const solved=[];
  let timerId=0, lastPack;
  const elem=id=>{
    if(!dom.has(id))dom.set(id,{
      id,value:"",textContent:"",hidden:false,dataset:{},children:[],style:{},parentElement:{},
      add(){},addEventListener(){},setAttribute(){},querySelector(){return null},
      toggleAttribute(key,force){
        if(force)this[key]="";else delete this[key];
        return !!force;
      },
      classList:{contains(){return true},add(){},remove(){},toggle(key,force){return !!force}},
      before(){},after(){},querySelectorAll(){return []},
      replaceChildren(){this.children=[]},append(...children){this.children.push(...children)}
    });
    return dom.get(id);
  };
  globalThis.document={hidden:false,getElementById:elem,addEventListener(){},querySelector:elem,
    createElement:tag=>elem(Symbol(tag))};
  globalThis.window=Object.assign(bus,{academyLocalProfile:"guest",previousPuzzle97:entry=>solved.push(entry)});
  globalThis.Option=class { dataset={}; };
  globalThis.glyph={};
  globalThis.localStorage={getItem:k=>local.get(k)||null,setItem:(k,v)=>local.set(k,v)};
  globalThis.page=detail=>bus.dispatchEvent(new CustomEvent("visit",{detail}));
  t.mock.method(globalThis,"fetch",async url=>{
    if(String(url).includes("index.json"))return new Response(JSON.stringify({schema:1,sets,total}));
    if(String(url).includes("packs97/")){
      const file="assets/packs97/"+String(url).split("/").at(-1);
      lastPack=read(file);
      return new Response(readFileSync(new URL("../"+file,import.meta.url)));
    }
    return new Response(JSON.stringify(base));
  });
  t.mock.method(globalThis,"setTimeout",(fn,delay)=>{timers.set(++timerId,{fn,delay});return timerId});
  t.mock.method(globalThis,"clearTimeout",id=>timers.delete(id));
  const academy=await import("../academy.js");
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  await settle();
  assert.equal(window.academyPuzzle97().total,total+1394);
  const current=()=>elem("level").textContent.split(" ")[1];
  const history=()=>JSON.parse(local.get("gm84:guest:puzzles99")).entries;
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
  assert.equal(history().length,20);
  assert.ok(history().every(p=>!p.solved && !p.mistakes));
  const row=base.find(r=>r[0]===current());
  const wrong=new Chess(row[1]).moves({verbose:true}).find(m=>m.lan!==row[2][0]&&!m.san.includes("#"));
  const beforeMiss=window.academyPuzzle97().rating;
  play(wrong.lan);
  const afterMiss=puzzleRatingAfter(beforeMiss,row[3],false);
  assert.equal(window.academyPuzzle97().rating,afterMiss);
  assert.equal(JSON.parse(local.get("gm-study")).rating,afterMiss);
  play(wrong.lan);
  assert.equal(window.academyPuzzle97().rating,afterMiss);
  assert.equal(history()[0].lastMiss,wrong.san);
  assert.equal(history()[0].solved,false);
  assert.equal(window.academyPuzzle97().recovery,1);
  solve(row);
  assert.deepEqual(history()[0].moves,row[2]);
  assert.equal(history()[0].mistakes,2);
  assert.equal(window.academyPuzzle97().rating,afterMiss);
  assert.equal(history()[0].solved,true);
  assert.deepEqual(solved.at(-1).moves,row[2]);
  assert.equal(solved.at(-1).fen,row[1]);
  assert.ok(solved.at(-1).title);
  assert.equal(timers.size,0);
  await Promise.resolve();
  assert.notEqual(current(),row[0]);
  assert.equal(window.academyScore().xp,0);
  elem("recovery97").onclick();
  assert.equal(current(),row[0]);
  solve(row);
  await Promise.resolve();
  assert.equal(current(),row[0]);
  assert.match(elem("outcome").textContent,/Mistakes cleared/);
  assert.equal(history()[0].mode,"Recovery");
  assert.equal(history().length,21);
  assert.equal(window.academyPuzzle97().recovery,0);
  assert.equal(window.academyScore().xp,10);
  assert.equal(window.academyPuzzle97().rating,afterMiss);
  elem("continue").onclick();
  const next=base.find(r=>r[0]===current());
  solve(next);
  assert.equal(timers.size,0);
  await Promise.resolve();
  assert.notEqual(current(),next[0]);
  assert.equal(window.academyScore().xp,20);
  const afterWin=puzzleRatingAfter(afterMiss,next[3],true);
  assert.equal(window.academyPuzzle97().rating,afterWin);
  academy.startPlan84([row],()=>{},()=>{});
  assert.equal(elem("flow97").hidden,true);
  solve(row);
  await Promise.resolve();
  assert.equal(current(),row[0]);
  assert.equal(solved.at(-1).fen,next[1]);
  assert.equal(history()[0].fen,next[1]);
  assert.equal(timers.size,0);
  assert.equal(window.academyScore().xp,20);
  assert.equal(window.academyPuzzle97().rating,afterWin);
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
  assert.equal(timers.size,0);
  assert.deepEqual(solved.at(-1).moves,extra[2]);
  page("home");
  await Promise.resolve();
  assert.equal(current(),extra[0]);
  assert.equal(timers.size,0);
  assert.equal(window.academyScore().xp,30);
  assert.ok(local.has("gm84:guest:lab97"));
  await t.test("Starter progresses despite a mistake and opens the lab at 6/6 without clicks",async()=>{
    globalThis.matchMedia=()=>({matches:false,addEventListener(){}});
    globalThis.requestAnimationFrame=()=>1;
    globalThis.cancelAnimationFrame=()=>{};
    Object.assign(window,{academyOutcome(){},academyMark(){},academyBrilliance(){}});
    elem("enginebar").firstElementChild={style:{}};
    elem("apos").value="start";
    elem("amode").value="free";
    elem("aside").value="w";
    await import("../arena.js");
    assert.equal(elem("aboard").children.length,64,"Practice board should be ready before Starter");
    const solutions=["e1e8","g5g7","d5f6","e4d5","e8e1","a1e1"];
    for(let round=0;round<2;round++){
      page("tactics");
      if(round)elem("replay97").onclick();
      let visit;
      bus.addEventListener("visit",e=>{visit=e.detail},{once:true});
      for(const [i,move] of solutions.entries()){
        assert.equal(elem("ttitle").textContent,"Puzzle "+(i+1));
        if (!round && !i) {
          for(const s of ["e1","e2"]) elem("tboard").children.find(b=>b.dataset.square===s).onclick();
          assert.match(elem("tfeedback").textContent,/Try again/);
          assert.equal(history()[0].mode,"Starter");
          assert.equal(history()[0].mistakes,1);
          assert.equal(history()[0].solved,false);
        }
        for(const s of [move.slice(0,2),move.slice(2)])
          elem("tboard").children.find(b=>b.dataset.square===s).onclick();
        assert.equal(elem("tturn").textContent,"Solved");
        assert.deepEqual(solved.at(-1).moves,[move]);
        assert.deepEqual(history()[0].moves,[move]);
        assert.equal(history()[0].solved,true);
        assert.ok(new Chess(solved.at(-1).fen).move(move));
        await Promise.resolve();
      }
      assert.match(elem("tstats").textContent,/6\/6 solved/);
      assert.ok(elem("tstats").textContent.includes((round?6:5)+"/6 clean solves"));
      assert.equal(elem("replay97").hidden,false);
      assert.equal(elem("tnext").textContent,"Continue to Puzzle Lab");
      assert.equal(visit,"lab");
      assert.equal(window.academyScore().xp,round?90:80);
    }
  });
  await t.test("Recovery advances until the last mistake, then keeps its recap",async()=>{
    elem("motif").value="";
    await elem("motif").onchange();
    for(let i=0;i<2;i++){
      const candidate=base.find(r=>r[0]===current()) || lastPack.find(r=>r[0]===current());
      const err=new Chess(candidate[1]).moves({verbose:true}).find(m=>m.lan!==candidate[2][0]&&!m.san.includes("#"));
      play(err.lan);
      await elem("another").onclick();
    }
    assert.equal(window.academyPuzzle97().recovery,2);
    await elem("recovery97").onclick();
    for(let n=1;n>=0;n--){
      const candidate=base.find(r=>r[0]===current()) || lastPack.find(r=>r[0]===current());
      solve(candidate);
      await Promise.resolve();
      assert.equal(window.academyPuzzle97().recovery,n);
      if(n)assert.notEqual(current(),candidate[0]);
      else assert.match(elem("outcome").textContent,/Mistakes cleared/);
    }
  });
  await t.test("After the local bank is exhausted, opening Home uses a new pack",async()=>{
    const q=new PuzzleFlow(base,state());
    for(const row of q.rows)q.mark(row);
    local.set("gm84:exhausted:lab97",JSON.stringify(q.snapshot));
    globalThis.window=Object.assign(new EventTarget(),{academyLocalProfile:"exhausted"});
    globalThis.page=detail=>window.dispatchEvent(new CustomEvent("visit",{detail}));
    const {once}=await import("node:events");
    const refreshed=once(window,"puzzleReady97",{signal:AbortSignal.timeout(5000)});
    const other=await import("../academy.js?exhausted");
    await settle();
    const preview=other.homePuzzle(1000);
    preview.open();
    await refreshed;
    assert.ok(lastPack.some(row=>row[0]===current()));
    assert.ok(!base.some(row=>row[0]===current()));
    const restored=JSON.parse(local.get("gm84:exhausted:lab97"));
    const localKey="core-"+base.length;
    assert.equal(restored.groups[localKey].seen,q.snapshot.groups[localKey].seen);
  });
});
