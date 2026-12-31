import {test} from "node:test";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {createInterface} from "node:readline";
import {fileURLToPath} from "node:url";
import {analyze126} from "../fair-engine126.mjs";
import {Chess} from "../assets/chess.mjs";

const moves=("e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7 "+
  "f1e1 b7b5 a4b3 d7d6 c2c3 e8g8 h2h3 c6b8 d2d4 b8d7 "+
  "b1d2 c8b7 b3c2 f8e8 d2f1 e7f8 f1g3 g7g6 a2a4 c7c5").split(" ");

function install(t,Worker) {
  const original=Object.getOwnPropertyDescriptor(globalThis,"Worker");
  Object.defineProperty(globalThis,"Worker",{configurable:true,value:Worker});
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,"Worker",original);
    else delete globalThis.Worker;
  });
}

test("short games and invalid records never start an engine",async t=>{
  install(t,class {constructor(){throw Error("Worker started");}});
  const result=await analyze126(moves.slice(0,20));
  assert.equal(result.white.checked+result.black.checked,0);
  await assert.rejects(analyze126([...moves,"e2e4"]),/Invalid move/);
  await assert.rejects(analyze126([...moves,"e2e4\ngo depth 20"]),/Invalid game/);
  const stop=new AbortController();
  stop.abort();
  await assert.rejects(analyze126(moves,{signal:stop.signal}),{name:"AbortError"});
});

class Fake {
  at=0;
  postMessage(line) {
    if(line==="uci"){this.send("id name Crownforge WASM");this.send("uciok");}
    if(line==="isready")this.send("readyok");
    if(line.startsWith("position startpos moves ")){
      this.board=new Chess();for(const move of line.slice("position startpos moves ".length).trim().split(" ").filter(Boolean))this.board.move(move);
    }
    if(line==="go depth 4")this.go();
  }
  send(data){queueMicrotask(()=>this.onmessage?.({data}));}
  terminate(){}
}

test("only comparable, full-depth choices enter the denominator for each color",async t=>{
  let stopped=false;
  install(t,class extends Fake {
    go(){
      const i=this.at++;
      const [best,second]=[
        ["cp 50","cp -40"],["cp 50","cp 0"],["cp 20","cp 15"],["mate 4","cp 0"],
        ["cp 490","cp 350"],["cp -320","cp -420"],["cp 95","cp -200"],["cp 30","cp -65 upperbound"],
        ["cp 100","cp 85"],["cp -10","cp -90"]
      ][i];
      const played=moves[20+i],match=i%2===0;
      const previous=this.board.history({verbose:true}).at(-1);
      const alternative=this.board.moves({verbose:true}).find(m=>m.lan!==played&&(!previous?.captured||m.to!==previous.to)).lan;
      const top=match?played:alternative;
      this.send("info depth 8 multipv 1 score cp 400 pv a7a5");
      this.send("info depth 4 multipv 1 score "+best+" pv "+top);
      this.send("info depth 4 multipv 2 score "+second+" pv "+(match?alternative:played));
      this.send("bestmove "+top);
    }
    terminate(){stopped=true;}
  });
  const updates=[];
  const r=await analyze126(moves,{onProgress:(done,total)=>updates.push([done,total])});
  assert.deepEqual(updates.at(-1),[10,10]);
  assert.equal(stopped,true);
  for(const side of [r.white,r.black]){
    assert.deepEqual([side.sampled,side.checked,side.critical],[5,2,1]);
  }
  assert.deepEqual([r.white.matched,r.white.criticalMatched,r.black.matched,r.black.criticalMatched],[2,1,0,0]);
  assert.deepEqual(r.white.decisions.map(d=>d.ply),[21,29]);
});

test("abort and missing MultiPV data both terminate the worker",async t=>{
  const controller=new AbortController();
  let stopped=0;
  install(t,class extends Fake {
    go(){
      if(!stopped)controller.abort();
      else this.send("bestmove b1d2");
    }
    terminate(){stopped++;}
  });
  await assert.rejects(analyze126(moves,{signal:controller.signal}),{name:"AbortError"});
  await assert.rejects(analyze126(moves),/Incomplete engine/);
  assert.equal(stopped,2);
});

test("bundled Crownforge accepts MultiPV review of both sides in a worker",async t=>{
  let terminated=false;
  install(t,class {
    constructor(url) {
      assert.match(url.pathname,/\/src\/engine\/uciWorker\.js$/);
      this.worker=spawn(process.execPath,[fileURLToPath(new URL("./uci-stdin.mjs",import.meta.url))],{stdio:["pipe","pipe","inherit"]});
      createInterface({input:this.worker.stdout}).on("line",data=>this.onmessage?.({data}));
      this.worker.on("error",e=>this.onerror?.(e));
    }
    postMessage(data){this.worker.stdin.write(data+"\n");}
    terminate(){terminated=true;this.worker.kill();}
  });
  const r=await analyze126(moves.slice(0,24));
  assert.equal(r.depth,4);
  assert.equal(r.engine,"crownforge-v1-d4");
  assert.equal(terminated,true);
  for(const side of [r.white,r.black]){
    assert.equal(side.sampled,2);
    assert.ok(side.matched<=side.checked && side.checked<=side.sampled);
  }
});

test("the scanner refuses an unrecognized or missing engine ID",async t=>{
  for(const id of ["","id name Crownforge 10","id name Crownforge 19 WASM"]){
    let closed=false;
    install(t,class extends Fake {
      postMessage(line) {
        if(line==="uci"){if(id)this.send(id);this.send("uciok");}
        else assert.fail("Unexpected engine command");
      }
      terminate(){closed=true;}
    });
    await assert.rejects(analyze126(moves),/fair-play engine/);
    assert.equal(closed,true);
  }
});

test("an illegal engine PV cannot become a fair-play signal",async t=>{
  let stopped=false;
  install(t,class extends Fake {
    go(){
      const legal=this.board.moves({verbose:true})[0].lan;
      const illegal=["a1a8","h1h8","a8a1","h8h1"].find(m=>!this.board.moves({verbose:true}).some(l=>l.lan===m));
      this.send("info depth 4 multipv 1 score cp 110 pv "+legal);
      this.send("info depth 4 multipv 2 score cp 0 pv "+illegal);
      this.send("bestmove "+legal);
    }
    terminate(){stopped=true}
  });
  await assert.rejects(analyze126(moves),/Illegal engine comparison move/);
  assert.equal(stopped,true);
});

test("legal root with illegal continuation cannot contribute evidence",async t=>{
  let stopped=false;
  install(t,class extends Fake {
    go(){
      const [a,b]=this.board.moves({verbose:true});
      this.send("info depth 4 multipv 1 score cp 120 pv "+a.lan+" a1a1");
      this.send("info depth 4 multipv 2 score cp 0 pv "+b.lan);
      this.send("bestmove "+a.lan);
    }
    terminate(){stopped=true;}
  });
  await assert.rejects(analyze126(moves),/Illegal engine comparison move/);
  assert.equal(stopped,true);
});
test("exact-depth evidence requires a score and syntactically valid variation",async t=>{
  for(const broken of ["score cp 120","score cp 120 pv invalid","pv b1d2"]){
    install(t,class extends Fake {
      go(){this.send("info depth 4 multipv 1 "+broken);this.send("bestmove b1d2")}
    });
    await assert.rejects(analyze126(moves),/Invalid engine comparison/);
  }
});
