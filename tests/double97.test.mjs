import test from "node:test";
import assert from "node:assert/strict";
import {Chess} from "../assets/chess.mjs";
import {doubleTake, doubleProgress, pairCount, fromLink, challengeLink} from "../double97.js";

test("Each Double Take has two legal boards, one piece changed, and one correct answer",()=>{
  const key="BAAABBAB AABABABB ABABABBA".replaceAll(" ","");
  const seen = new Set();
  let black=0;
  assert.equal(pairCount,24);
  for(let id=1;id<=pairCount;id++) {
    const p=doubleTake(id);
    if(p.side==="b")black++;
    assert.equal(p.boards.length,2);
    assert.equal(p.boards.filter(b=>b.correct).length,1);
    assert.equal("AB"[p.answer],key[id-1],"Answer "+id);
    const [a,b]=p.boards.map(b=>new Chess(b.frames[0].fen).board().flat());
    const differences=a.flatMap((x,i)=>x?.type!==b[i]?.type||x?.color!==b[i]?.color ? [x||b[i]] : []);
    assert.equal(differences.length,2);
    assert.equal(differences[0].type,differences[1].type);
    assert.equal(differences[0].color,differences[1].color);
    for(const {correct,frames} of p.boards){
      const game=new Chess(frames[0].fen);
      assert.equal(game.turn(),p.side);
      assert(!seen.has(game.fen()));
      seen.add(game.fen());
      assert(!game.isGameOver());
      for(const color of ["w","b"]){
        const king=game.findPiece({type:"k",color});
        assert.equal(king.length,1);
        assert(!game.isAttacked(king[0],color==="w"?"b":"w"),"King starts in check on pair "+id);
      }
      const m=game.move(p.move);
      assert.equal(m.san.replace(/[+#]$/,""),p.move);
      assert.equal(game.fen(),frames[1].fen);
      if(p.task==="mate") assert.equal(game.isCheckmate(),correct);
      if(p.task==="discover") assert.equal(game.isCheck(),correct);
      if(p.task==="recapture") assert.equal(game.moves({verbose:true}).some(r=>r.to===m.to),correct);
      if(["queen","rook"].includes(p.task)){
        assert(game.isCheck());
        assert(game.attackers(game.findPiece({type:"k",color:game.turn()})[0],p.side).includes(m.to));
        assert.equal(game.attackers(game.findPiece({type:p.task[0],color:game.turn()})[0],p.side).includes(m.to),correct);
        if(correct)assert.equal(frames.at(-1).move.captured,p.task[0]);
      }
      for(const frame of frames.slice(2)) {
        game.move(frame.move.san,{strict:true});
        assert.equal(frame.fen,game.fen());
      }
    }
  }
  assert.equal(black,12);
  assert.equal(seen.size,48);
});

test("The featured pairs match the back rank exercise and the f7 trap",()=>{
  const lines=id=>doubleTake(id).boards.map(b=>b.frames.slice(1).map(f=>f.move.san));
  assert.deepEqual(lines(1),[["Re1+","Kh2"],["Re1#"]]);
  assert.deepEqual(lines(2),[["Qxf7#"],["Qxf7+","Nxf7"]]);
});

test("Shared links preserve only the site path and the pair",()=>{
  const href=challengeLink("https://gmacademy.app/path/?invite=abc#secret",24);
  assert.equal(href,"https://gmacademy.app/path/?go=double97&pair=24");
  assert.equal(fromLink(new URL(href).search),24);
  for(const bad of ["","0","-1","25","3e1","2.0","3x","01","<script>"])
    assert.equal(fromLink("?go=double97&pair="+bad),null);
  assert.equal(fromLink("?go=lab&pair=5"),null);
});

test("First answers survive reloads, retry wins count only once, and profiles are isolated",()=>{
  const data=new Map(),store={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  const a=doubleProgress(store,"a");
  assert.equal(a.record(1,false),false);
  assert.deepEqual(a.report().misses,[1]);
  assert.equal(a.record(1,true),true);
  assert.equal(a.record(1,true),false);
  assert.equal(a.record(2,true),true);
  assert.equal(a.record(2,false),false);
  assert.equal(a.record(2,true),false);
  const next=doubleProgress(store,"a");
  assert.deepEqual(next.report().misses,[]);
  assert.equal(next.report().clean,1);
  assert.equal(next.report().next[0],3);
  assert.equal(doubleProgress(store,"guest").report().answered,0);
  for(let i=3;i<=pairCount;i++)next.record(i,true);
  assert.deepEqual(next.report(),{answered:24,clean:23,next:[],misses:[],temporary:false});
  const blocked=doubleProgress(null,"b");
  blocked.record(1,true);
  assert.equal(blocked.report().clean,1);
  assert.equal(blocked.report().temporary,true);
});

function storageFixture() {
  const data=new Map();
  return {
    data,
    getItem:k=>data.get(k)??null,
    setItem(k,v){if(this.full)throw Error("Quota");data.set(k,v);},
    removeItem:k=>data.delete(k),
    load:k=>JSON.parse(data.get(k)??"null")
  };
}

test("Legacy reads are side-effect free until the profile baseline is ready",()=>{
  const store=storageFixture(),key="gm84:alice:double99";
  store.setItem("gm-double97:alice:1","clean");
  store.setItem("gm-double97:alice:2","miss");
  store.setItem("gm-double97:alice:3","fixed");
  store.setItem("gm-double97:guest:4","clean");
  store.setItem("gm-double97:bob:5","miss");
  const initial=[...store.data];
  const first=doubleProgress(store,"alice");
  assert.equal(first.report().answered,3);
  assert.deepEqual(first.report().misses,[2]);
  assert.deepEqual([...store.data],initial);
  // The cloud wins a conflict for the same ID. Unmigrated local-only IDs survive.
  store.setItem(key,JSON.stringify({2:"fixed",3:"clean",6:"miss"}));
  assert.equal(first.migrate(),true);
  assert.deepEqual(store.load(key),{1:"clean",2:"fixed",3:"clean",6:"miss"});
  assert.equal(store.getItem("gm-double97:alice:2"),null);
  assert.equal(store.getItem("gm-double97:bob:5"),"miss");
  assert.equal(store.getItem("gm-double97:guest:4"),"clean");
  assert.equal(first.migrate(),false);
  assert.deepEqual(doubleProgress(store,"alice").report().misses,[6]);
  assert.equal(doubleProgress(store,"carol").migrate(),false);
  assert.equal(store.getItem("gm84:carol:double99"),null,"Do not dirty a pristine account");
  store.removeItem(key);
  assert.equal(doubleProgress(store,"alice").report().answered,0,"Retired keys must stay retired after restore");
});

test("A fresh-device restore preserves first picks, cleared misses and repeat XP eligibility",()=>{
  const key="gm84:a:double99",a=storageFixture(),b=storageFixture();
  const first=doubleProgress(a,"a");
  first.record(1,true);
  first.record(2,false);
  first.record(3,false);
  first.record(3,true);
  const other=doubleProgress(b,"a");
  b.setItem(key,a.getItem(key));
  assert.deepEqual(other.report(),first.report());
  assert.equal(other.record(1,true),false);
  assert.equal(other.record(3,true),false);
  assert.equal(other.record(2,true),true);
  assert.deepEqual(b.load(key),{1:"clean",2:"fixed",3:"fixed"});
  a.setItem(key,b.getItem(key));
  assert.deepEqual(first.report().misses,[]);
  assert.equal(first.report().clean,1);
  assert.equal(first.record(2,true),false);
  assert.equal(doubleProgress(a,"a").record(3,true),false);
  assert.equal(doubleProgress(a,"guest").report().answered,0);
  // A pre-v99 cloud save may only have the profile's XP, not its local attempts.
  a.setItem("gm-study",JSON.stringify({wins:{"double97-4":"2026-12-21"}}));
  assert.equal(first.record(4,true),false);
  assert.equal(first.report().answered,4);
});

test("Full storage keeps v97 originals and retries unsaved results without clobbering another tab",()=>{
  const store=storageFixture(), key="gm84:a:double99";
  store.setItem("gm-double97:a:1","miss");
  store.full=true;
  const first=doubleProgress(store,"a");
  assert.equal(first.migrate(),false);
  assert.equal(store.getItem("gm-double97:a:1"),"miss");
  assert.equal(first.record(1,true),true);
  assert.equal(first.report().temporary,true);
  assert.deepEqual(first.report().misses,[]);
  store.full=false;
  store.setItem(key,JSON.stringify({2:"clean"}));
  assert.equal(first.migrate(),true);
  assert.equal(first.report().temporary,false);
  assert.deepEqual(store.load(key),{1:"fixed",2:"clean"});
  assert.equal(store.getItem("gm-double97:a:1"),null);
  assert.equal(first.record(1,true),false);
  assert.equal(first.record(25,true),false);
  assert.equal(first.record(0,true),false);
  assert.equal(first.record(2,"wrong"),false);
});
