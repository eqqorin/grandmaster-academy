// Local data and a detached waiting room. No real requests or account state.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {Chess} from "../assets/chess.mjs";
import {queueDeck99,mountQueue99} from "../queue99.js";

const rows = JSON.parse(readFileSync(new URL("../assets/problems.json",import.meta.url)));
test("short queue puzzles are legal, non-promotion lines with a mate-in-one starter", () => {
  const deck = queueDeck99(rows);
  assert.ok(deck.length > 300);
  assert.equal(new Set(deck.map(row=>row[0])).size,deck.length);
  for (const [,fen,moves] of deck) {
    assert.ok(moves.length===1 || moves.length===3);
    const board = new Chess(fen);
    for (const move of moves) {
      assert.equal(move.length,4);
      assert.equal(board.move(move).lan,move);
    }
    if (moves.length === 1) assert.ok(board.isCheckmate());
  }
});

class Node {
  children=[];dataset={};attrs={};classList={add:()=>{}};
  setAttribute(k,v){this.attrs[k]=v}
  append(...children){this.children.push(...children)}
  after(child){this.sibling=child}
  replaceChildren(...children){this.children=children}
  remove(){this.removed=true}
  find(id){return this.id===id?this:this.children.map(child=>child.find(id)).find(Boolean)}
}

test("practice keeps its own position, replies, skips, advances and stops on pairing", async t=>{
  const originals={window:globalThis.window,document:globalThis.document,fetch,setTimeout,clearTimeout};
  t.after(()=>Object.assign(globalThis,originals));
  const timers=new Map();
  let nextTimer=1,ready=false,requests=0;
  const fixture=rows.slice(0,3);
  const events=[],browser=Object.assign(new EventTarget(),{academyPiece:()=>new Node()});
  browser.addEventListener("puzzleSolved125",e=>events.push([e.type,e.detail]));
  Object.assign(globalThis,{
    window:browser,
    document:{createElement:()=>new Node()},
    fetch:async url=>{
      assert.equal(url,"./assets/problems.json");
      requests++;
      return {ok:true,json:()=>fixture.map(([id,fen,moves])=>[id,fen,moves,1100])};
    },
    setTimeout:fn=>{timers.set(++nextTimer,fn);return nextTimer},
    clearTimeout:key=>timers.delete(key)
  });
  const advance=()=>{
    assert.equal(timers.size,1);
    const [[key,fn]]=timers;
    timers.delete(key);
    fn();
  };
  const actions=new Node();
  const remove=mountQueue99(actions,()=>ready);
  const root=actions.sibling,board=root.find("queueBoard99"),status=root.find("queueStatus99");
  const tap=sq=>board.children.find(el=>el.dataset.square===sq).onclick();
  const play=move=>{tap(move.slice(0,2));tap(move.slice(2,4))};
  ready=true;
  assert.equal(requests,0);
  await root.find("queueStart99").onclick();
  assert.equal(board.children[0].dataset.square,"h1");
  play("d5d6");
  assert.match(status.textContent,/Try another/);
  assert.equal(events.length,0);
  assert.equal(timers.size,0);
  play("d5g2");
  assert.match(status.textContent,/Solved/);
  assert.deepEqual(events,[["puzzleSolved125",undefined]]);
  assert.equal(root.find("queueAnalyze99").hidden,false);
  advance();
  const second=board.dataset.puzzle;
  assert.notEqual(second,fixture[0][0]);
  const moves=fixture.find(row=>row[0]===second)[2];
  play(moves[0]);
  assert.match(status.textContent,/Correct/);
  advance();
  assert.match(status.textContent,/Black to move/);
  play(moves[2]);
  assert.match(status.textContent,/Solved/);
  root.find("queueSkip99").onclick();
  assert.equal(timers.size,0);
  assert.notEqual(board.dataset.puzzle,second);
  play(fixture.find(row=>row[0]===board.dataset.puzzle)[2][0]);
  assert.equal(timers.size,1);
  const [lateReply]=timers.values(),before=status.textContent;
  ready=false;
  remove();
  assert.ok(root.removed);
  assert.equal(timers.size,0);
  lateReply();
  root.find("queueSkip99").onclick();
  assert.equal(events.length,2,"Only the two completed puzzles should send a solve");
  assert.equal(status.textContent,before);
  assert.equal(requests,1);

  // A queued asset response cannot reopen the board after cancellation.
  const stop=mountQueue99(actions,()=>true);
  const pending=actions.sibling.find("queueStart99").onclick();
  stop();
  await pending;
  assert.equal(actions.sibling.find("queueBoard99").hidden,true);
});
