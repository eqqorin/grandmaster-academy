import { Chess } from "./assets/chess.mjs";

// IDs are public in challenge links and permanent in training progress. Append only.
// A position, the one piece moved to create B, the candidate, task, demonstration
// line and explanation. Every answer and line below is checked with chess.js.
const pairs = [
  ["4r1k1/5ppp/8/8/8/7P/5PP1/6K1 b", "h3h2", "Re1", "mate", "Kh2",
    "The pawn on h3 gives the king a way out on h2. With that pawn still on h2, the rook seals the back rank."],
  ["r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w", "f6h6", "Qxf7", "mate", "Nxf7",
    "A knight on h6 guards f7 and can take the queen. From f6 it attacks the queen on h5 but leaves f7 undefended by the knight."],
  ["4k3/8/8/3N3q/8/8/8/1K6 w", "h5h4", "Nf6", "queen", "Kd8 Nxh5",
    "From f6 the knight checks e8 and hits h5. One rank lower, the queen is outside the fork."],
  ["4r1k1/8/8/8/4N3/3P4/8/6K1 b", "d3d4", "Rxe4", "recapture", "dxe4",
    "The pawn on d3 protects the knight. Advancing to d4 shifts its attack to e5 and leaves the knight loose."],
  ["6rk/6p1/7N/7p/8/8/8/1K6 w", "h5h7", "Nf7", "mate", "Kh7",
    "The rook and pawns box in their own king. A knight check cannot be blocked, so the h7 escape square decides the game."],
  ["7k/8/8/2pp4/8/4K3/2R5/8 b", "c2c3", "d4", "rook", "Kf3 dxc3",
    "A black pawn on d4 attacks c3 and e3. The pawn on c5 protects the forking pawn from the king."],
  ["4k3/8/5p2/8/4B3/8/8/1K2R3 w", "f6e6", "Bf5", "discover", "Kf7",
    "The bishop steps out of the rook’s way. A pawn on e6 still blocks the e-file, while a pawn on f6 leaves it open."],
  ["8/8/7k/4n3/8/1Q6/8/4K3 b", "b3b2", "Nd3", "queen", "Kd2 Nxb2",
    "The knight checks e1 and attacks b2 at the same time. The queen on b3 is one square outside that pattern."],
  ["7k/8/8/1n6/3b4/8/8/1K1Q4 w", "b5b6", "Qxd4", "recapture", "Nxd4",
    "Even a check can lose a queen. The knight on b5 can take the checking queen on d4, while the knight on b6 cannot."],
  ["5k2/8/3R4/8/8/b7/8/4K3 b", "d6d5", "Bb4", "rook", "Kf1 Bxd6",
    "The bishop checks along b4–e1. Its other diagonal reaches d6 through c5, but misses d5."],
  ["6k1/2P2ppp/4b3/8/8/8/8/6K1 w", "e6e5", "c8=Q", "mate", "Bxc8",
    "Before promoting, check the destination. The bishop on e6 can take the new queen via d7. The bishop on e5 cannot."],
  ["6k1/8/2b5/6q1/8/8/6P1/7K b", "c6c5", "Qxg2", "mate", "Kxg2",
    "The queen needs support to stand next to the king. The bishop on c6 guards g2 all the way down the diagonal."],
  ["7k/5R2/8/5N2/8/8/8/1K6 w", "f5f6", "Rh7", "mate", "Kxh7",
    "The knight on f6 protects h7 and covers g8. That lets the rook deliver the Arabian mate without being taken."],
  ["7k/6b1/8/8/8/2N5/8/2R3K1 b", "c1d1", "Bxc3", "recapture", "Rxc3",
    "The rook on c1 guards the knight through c2. Moving the rook one file to the right removes that protection."],
  ["8/4k2q/8/5PP1/8/8/8/6K1 w", "h7g7", "f6", "queen", "Kd7 fxg7",
    "The pawn checks e7 and attacks g7. The pawn on g5 supports it, so taking the forking pawn would also cost the queen."],
  ["2r3k1/2b5/8/2p5/8/8/8/2K5 b", "c5d5", "Bh2", "discover", "Kd2",
    "Look behind the bishop. A pawn on c5 still screens the king from the rook on c8. A pawn on d5 does not."],
  ["7k/8/5n2/8/3BQ3/3B4/8/6K1 w", "d4c5", "Qh7", "mate", "Nxh7",
    "The bishop on d4 pins the knight to its king. Without the pin, the knight can take the queen. The other bishop guards h7."],
  ["6k1/8/8/4p3/3N4/8/6B1/7K b", "g2g1", "exd4", "recapture", "Bxd4",
    "Trace the diagonal from d4 through e3 and f2. It leads to g1, not g2."],
  ["4k3/8/r7/8/8/8/4B3/6K1 w", "a6a7", "Bb5", "rook", "Kf7 Bxa6",
    "The bishop on b5 attacks the king through c6 and d7. On the opposite side it attacks a6, just below a7."],
  ["7k/8/8/8/3n4/5R2/8/K7 b", "f3e3", "Nc2", "rook", "Kb1 Nxe3",
    "From c2 the knight reaches both a1 and e3. When the rook sits on f3, only the king is attacked."],
  ["7k/4B2p/8/8/8/8/8/K5R1 w", "h7h6", "Bf6", "mate", "Kh7",
    "The rook controls the g-file and the bishop checks on the long diagonal. The king needs h7 to escape."],
  ["7k/6b1/5n2/8/3P4/8/8/K7 b", "d4d3", "Ne4", "discover", "Kb1",
    "The knight clears f6, revealing the bishop on g7. A pawn on d4 blocks the diagonal to a1, but a pawn on d3 does not."],
  ["7k/8/8/rp1q4/8/8/8/3R2K1 w", "b5b4", "Rxd5", "recapture", "Rxd5",
    "The rook on a5 needs a clear fifth rank to recapture on d5. The pawn on b5 gets in the way."],
  ["8/8/8/8/8/6p1/5k1P/7K b", "h2h3", "g2", "mate", "Kh2",
    "The black king protects g2 and covers g1. The white king survives only if its own pawn has already cleared h2."]
];

const color = side => side === "w" ? "White" : "Black";
const names = {p:"pawn", n:"knight", b:"bishop", r:"rook", q:"queen", k:"king"};
const label = i => i === 0 ? "A" : "B";
const ids = pairs.map((_,i) => i+1);
export const pairCount = ids.length;

function solves(game, move, task) {
  if (task === "mate") return game.isCheckmate();
  if (task === "recapture") return game.moves({verbose:true}).some(m => m.to === move.to && m.captured);
  if (!game.isCheck()) return false;
  const target = game.findPiece({type:task === "discover" ? "k" : task[0], color:game.turn()})[0];
  const byMover = game.attackers(target, move.color).includes(move.to);
  return task === "discover" ? !byMover : byMover;
}

export function doubleTake(id) {
  const [start, change, move, task, demo, explanation] = pairs[id-1];
  const [layout, side] = start.split(" ");
  const fen = layout+" "+side+" - - 0 20";
  const shifted = new Chess(fen);
  shifted.put(shifted.remove(change.slice(0,2)), change.slice(2));
  const boards = [fen, shifted.fen()].map(position => {
    const game = new Chess(position);
    const frames = [{fen:position}];
    function play(san) {
      const m = game.move(san);
      frames.push({fen:game.fen(), move:m});
      return m;
    }
    const correct = solves(game, play(move), task);
    // In a mate puzzle, play the defense on the other board to show why it fails.
    if (correct !== (task === "mate")) demo.split(" ").forEach(play);
    return {correct,frames};
  });
  const question = task === "mate" ? "Where does "+move+" give checkmate?" :
    task === "recapture" ? "Where can "+color(side==="w"?"b":"w")+" recapture after "+move+"?" :
    task === "discover" ? "Where does "+move+" uncover a check?" :
    "Where does "+move+" fork the king and "+task+"?";
  return {id,side,task,move,question,explanation,boards,answer:boards.findIndex(b=>b.correct),
    last:Math.max(...boards.map(b => b.frames.length))-1};
}

export function fromLink(search) {
  const params = new URLSearchParams(search);
  const pair = params.get("pair");
  if (params.get("go") !== "double97" || !/^[1-9]\d?$/.test(pair)) return null;
  return ids.includes(Number(pair)) ? Number(pair) : null;
}

export function challengeLink(address, id) {
  // Never forward account callbacks, invitation tokens or other search parameters.
  const url = new URL(address);
  url.hash = "";
  url.search = "?go=double97&pair="+id;
  return url.href;
}

// Each pair has exactly two choices. "clean" preserves a correct first pick,
// "miss" a wrong one, and "fixed" a wrong first pick followed by a solution.
// Keep the same permanent IDs for the score and practice queue.
export function doubleProgress(storage, profile) {
  const owner=profile||"guest";
  const key="gm84:"+owner+":double99", legacy="gm-double97:"+owner+":";
  const memory = new Map();
  const valid=value=>["clean","miss","fixed"].includes(value);
  function read() {
    // Re-read the current ledger on every operation. A second tab or a
    // revision-checked cloud restore may have replaced it since this page opened.
    const rows={}, old=[];
    let changed=false, writable=true;
    try {
      const raw=storage.getItem(key);
      if (raw!=null) {
        const data=JSON.parse(raw);
        if (!data || typeof data!=="object" || Array.isArray(data)) throw Error("Invalid Double Take progress");
        for(const id of ids) if (valid(data[id])) rows[id]=data[id];
      }
      for(const id of ids) {
        const value=storage.getItem(legacy+id);
        if (!valid(value)) continue;
        old.push([id,value]);
        // A restored record always takes priority over a pre-v99 device copy.
        if (!rows[id]) { rows[id]=value; changed=true; }
      }
    } catch { writable=false; }
    for (const [id,value] of memory) {
      if (!rows[id] || (rows[id]==="miss" && value==="fixed")) {
        rows[id]=value;
        changed=true;
      }
    }
    return {rows,old,changed,writable};
  }
  function persist(state) {
    if (!state.writable) return false;
    try {
      if (state.changed) storage.setItem(key,JSON.stringify(state.rows));
      memory.clear();
    } catch { return false; }
    // Only retire legacy keys after a successful conversion. Never discard
    // the only copy on a full device, or a change made by an older tab.
    for (const [id,value] of state.old) {
      try { if (storage.getItem(legacy+id)===value) storage.removeItem(legacy+id); } catch {}
    }
    return true;
  }
  function migrate() {
    const state=read();
    return persist(state) && state.changed;
  }
  function record(id, correct) {
    if (!ids.includes(id) || typeof correct!=="boolean") return false;
    const state=read(), before=state.rows[id];
    if (before==="clean" || before==="fixed" || (before && !correct)) return false;
    state.rows[id]=!correct ? "miss" : before ? "fixed" : "clean";
    state.changed=true;
    if (!persist(state)) memory.set(id,state.rows[id]);
    // A restored backup can already contain the first correct answer.
    if (correct) {
      try { if (JSON.parse(storage.getItem("gm-study"))?.wins?.["double97-"+id]) return false; }
      catch {}
    }
    return correct;
  }
  function report() {
    const {rows}=read();
    const next = [], misses = [];
    let clean = 0;
    for (const id of ids) {
      const result = rows[id];
      if (!result) next.push(id);
      if (result==="miss") misses.push(id);
      if (result==="clean") clean++;
    }
    return {clean, next, misses, answered:pairCount-next.length, temporary:memory.size>0};
  }
  return {record,report,migrate};
}

function drawBoard(button, pair, index, step, chosen) {
  const {frames,correct} = pair.boards[index];
  const frame = frames[Math.min(step,frames.length-1)];
  const game = new Chess(frame.fen);
  const fragment = document.createDocumentFragment();
  const pieces = [];
  const king = game.isCheck() ? game.findPiece({type:"k",color:game.turn()})[0] : "";
  for (let n=0; n<64; n++) {
    const i = pair.side==="w" ? n : 63-n;
    const square = "abcdefgh"[i%8]+(8-(i>>3));
    const tile = document.createElement("span");
    tile.dataset.square = square;
    tile.className = ((i>>3)+i)%2 ? "dtDark" : "dtLight";
    if (frame.move?.to===square || frame.move?.from===square) tile.classList.add("dtMoved");
    if (square===king) tile.classList.add("dtCheck");
    if (!(n%8)) tile.dataset.rank=square[1];
    if (n>=56) tile.dataset.file=square[0];
    const piece = game.get(square);
    if (piece) {
      pieces.push(color(piece.color)+" "+names[piece.type]+" "+square);
      tile.append(window.academyPiece("kqrbnp".indexOf(piece.type)+(piece.color==="w"?0:6)));
    }
    fragment.append(tile);
  }
  button.querySelector(".dtBoard").replaceChildren(fragment);
  button.disabled=chosen!==null;
  const line = frames.slice(1,step+1).map(f=>f.move.san).join(" ");
  const role = chosen===null ? "" : correct ? "Answer" : chosen===index ? "Your pick" : "";
  const text = ["Board "+label(index),role,line].filter(Boolean).join(" · ");
  button.querySelector(".dtLine").textContent=text;
  button.dataset.solved=String(chosen!==null && correct);
  button.setAttribute("aria-label",text+". "+pieces.join(", "));
}

function mount(root) {
  let storage;
  try { storage=window.localStorage; } catch {}
  const progress=doubleProgress(storage,window.academyLocalProfile);
  const guest=!window.academyLocalProfile || window.academyLocalProfile==="guest";
  const link=fromLink(location.search);
  let pair, pick=null, queue=[], replayTimer, step=0, mode, layout=false;
  root.innerHTML=`
    <div class="dtHeading">
      <h2>Double Take</h2>
      <button type="button" class="dtTwins">One Piece Apart</button>
      <button type="button" class="dtLab">Puzzle Lab</button>
    </div>
    <div class="dtProgress"><span class="dtCount"></span><span class="dtScore"></span></div>
    <progress class="dtMeter" aria-label="Pairs answered"></progress>
    <div class="dtPlay">
      <div class="dtPrompt">
        <p class="dtSide"></p>
        <h3 class="dtQuestion" tabindex="-1"></h3>
      </div>
      <div class="dtOptions" role="group" aria-label="Choose a board">
        <button type="button" class="dtOption"><span class="dtBoard" aria-hidden="true"></span><span class="dtLine"></span></button>
        <button type="button" class="dtOption"><span class="dtBoard" aria-hidden="true"></span><span class="dtLine"></span></button>
      </div>
      <div class="dtResponse" role="status" aria-atomic="true"></div>
      <div class="dtAfter" hidden>
        <div class="dtActions">
          <button type="button" class="dtReplay">Replay both</button>
          <button type="button" class="dtNext primary">Next pair</button>
        </div>
        <div class="dtSteps" role="group" aria-label="Compare both lines"></div>
      </div>
      <div class="dtTools">
        <button type="button" class="dtZoom" aria-pressed="false">Larger boards</button>
        <button type="button" class="dtCopy">Copy challenge link</button>
        <span class="dtCopyStatus" role="status"></span>
        <input class="dtLink" aria-label="Challenge link" readonly hidden>
      </div>
    </div>
    <div class="dtEnd panel" hidden>
      <h3 tabindex="-1">All pairs complete</h3>
      <p></p>
      <div class="dtActions"><button type="button" class="dtMiss primary"></button>
        <button type="button" class="dtAgain">Play all again</button></div>
    </div>
    <small class="dtNote"></small>`;
  const find = name => root.querySelector(".dt"+name);
  const buttons = [...root.querySelectorAll(".dtOption")];
  const reduced = () => window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const twins=find("Twins");
  twins.onclick=async()=>{
    if(window.inMatch)return;
    twins.disabled=true;
    clearTimeout(replayTimer);
    try{
      const {openDrill}=await import("./quick/drills338.js");
      if(window.inMatch||!twins.isConnected||!twins.getClientRects().length)return;
      twins.disabled=false;
      twins.focus({preventScroll:true});
      openDrill(Chess);
    }catch{find("CopyStatus").textContent="Practice could not load. Please try again.";}
    finally{twins.disabled=false;}
  };
  function score() {
    const info=progress.report();
    find("Count").textContent=info.answered+" / "+pairCount+" pairs";
    find("Score").textContent=info.clean+" right on the first try";
    find("Meter").max=pairCount;
    find("Meter").value=info.answered;
    find("Note").textContent=info.temporary ? "Storage unavailable. Keep this tab open to continue." :
      guest ? "First tries are saved on this device. Replays never change your score." :
      "Account sync includes first tries and missed pairs. Replays never change your score.";
    return info;
  }
  function draw(n) {
    step=n;
    buttons.forEach((button,i)=>drawBoard(button,pair,i,step,pick));
    find("Replay").textContent=reduced() ? (step===pair.last ? "Starting position" : "Show result") : "Replay both";
    for (const b of find("Steps").children) b.setAttribute("aria-pressed",String(+b.dataset.step===step));
  }
  function replay(n=0) {
    clearTimeout(replayTimer);
    if (reduced()) {draw(pair.last);return;}
    draw(n);
    if (n<pair.last) replayTimer=setTimeout(()=>replay(n+1),850);
  }
  function complete() {
    const info=score();
    find("Play").hidden=true;
    find("End").hidden=false;
    find("End").querySelector("p").textContent=info.clean+" of "+pairCount+" on the first try. "+
      (info.misses.length ? "Replay the positions you missed to practice the difference." :
        info.clean===pairCount ? "Perfect score. Can a friend match it?" : "You’ve now solved every pair.");
    find("Miss").hidden=!info.misses.length;
    find("Miss").textContent="Practice missed pairs ("+info.misses.length+")";
    find("End").querySelector("h3").focus();
  }
  function open(id,focus) {
    clearTimeout(replayTimer);
    score();
    pair=doubleTake(id);
    pick=null;
    find("Play").hidden=false;
    find("End").hidden=true;
    find("After").hidden=true;
    find("Link").hidden=true;
    find("CopyStatus").textContent="";
    find("Side").textContent=(mode==="miss"?"Review":mode==="replay"?"Replay":"Pair")+" "+id+" · "+color(pair.side)+" to move";
    find("Question").textContent=pair.question;
    find("Response").textContent="One piece changed squares. Choose board A or B.";
    find("Steps").replaceChildren();
    draw(0);
    if (focus) find("Question").focus();
  }
  function start(type,list,focus=true) {
    mode=type;
    queue=list.slice();
    if (queue.length) open(queue.shift(),focus);
    else complete();
  }
  function answer(index) {
    if (pick!==null || window.inMatch) return;
    pick=index;
    const correct=pair.answer===index;
    const firstWin=progress.record(pair.id,correct);
    const info=score();
    if (mode==="new") queue=info.next;
    find("Response").textContent=(correct?"Correct! ":"You picked "+label(index)+". ")+
      "Board "+label(pair.answer)+" is the answer. "+pair.explanation;
    find("After").hidden=false;
    find("Next").textContent=queue.length ? "Next pair" : "See results";
    const steps=["Start",pair.move,"Reply","Capture"];
    for (let n=0; n<=pair.last; n++) {
      const b=document.createElement("button");
      b.type="button";
      b.dataset.step=n;
      b.textContent=steps[n];
      b.onclick=()=>{clearTimeout(replayTimer);draw(n)};
      find("Steps").append(b);
    }
    const keyboard=buttons[index].matches(":focus-visible");
    replay(1);
    if (keyboard) find("Next").focus({preventScroll:true});
    if (layout) find("Response").scrollIntoView({block:"nearest"});
    window.academySound?.play(correct?"correct":"incorrect");
    if (firstWin) window.reward?.("double97-"+pair.id);
    if (!guest) window.dispatchEvent(new Event("save85"));
  }
  buttons.forEach((button,i)=>button.onclick=()=>answer(i));
  find("Lab").onclick=()=>window.openPuzzleLab97();
  find("Next").onclick=()=>{
    clearTimeout(replayTimer);
    if (queue.length) open(queue.shift(),true);
    else complete();
  };
  find("Miss").onclick=()=>start("miss",progress.report().misses);
  find("Again").onclick=()=>start("replay",ids);
  find("Replay").onclick=()=>{
    if (!reduced()) return replay();
    clearTimeout(replayTimer);
    draw(step===pair.last?0:pair.last);
  };
  find("Zoom").onclick=()=>{
    layout=!layout;
    find("Options").classList.toggle("dtStack",layout);
    find("Zoom").setAttribute("aria-pressed",String(layout));
    find("Zoom").textContent=layout?"Side by side":"Larger boards";
    find("Question").scrollIntoView({block:"nearest"});
  };
  find("Copy").onclick=async()=>{
    const id=pair.id, url=challengeLink(location.href,id);
    try {
      await navigator.clipboard.writeText(url);
      if (pair.id===id) find("CopyStatus").textContent="Link copied";
    } catch {
      if (pair.id!==id) return;
      const field=find("Link");
      field.value=url;
      field.hidden=false;
      field.select();
      find("CopyStatus").textContent="Select and copy this link.";
    }
  };
  function visit() {
    if (guest) progress.migrate();
    if (!pair) start("new",link?[link]:progress.report().next,false);
    else {
      score();
      if (pick!==null) draw(pair.last);
    }
  }
  // Read legacy results immediately but wait for account.js to establish
  // the cloud baseline before making the first migration write on a member tab.
  if (!guest) window.addEventListener("syncReady99",()=>{
    if (progress.migrate()) window.dispatchEvent(new Event("save85"));
  });
  window.addEventListener("visit",({detail})=>{
    clearTimeout(replayTimer);
    if (detail==="double97") visit();
  });
  if (!root.classList.contains("hidden")) visit();
}

if (typeof document!=="undefined") {
  const root=(globalThis.academyViews ?? document).getElementById("double97");
  if (root) mount(root);
}
