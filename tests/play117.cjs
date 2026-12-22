// Local-only gesture and cue regressions. No engine downloads or remote games.
const assert = require("node:assert/strict");

async function check(page) {
  const board=page.locator("#aboard");
  await board.evaluate(b=>b.scrollIntoView({block:"center",behavior:"instant"}));
  const result=await page.evaluate(()=>{
    const el=id=>document.getElementById(id), b=el("aboard");
    const square=s=>b.querySelector('[data-square="'+s+'"]');
    const send=(event,s,pointerId=71)=>{
      const target=s?square(s):document.body;
      const rect=target.getBoundingClientRect();
      target.dispatchEvent(new PointerEvent(event,{
        bubbles:true,cancelable:true,pointerId,isPrimary:true,pointerType:"touch",
        button:0,buttons:event==="pointerdown"?1:0,
        clientX:s?rect.left+rect.width/2:1,clientY:s?rect.top+rect.height/2:1,
      }));
    };
    const mode=el("amode"), calls=[], sound=window.academySound;
    const previousPlay=sound.play, originalWorker=window.Worker;
    let engine;
    const select=value=>{mode.value=value;mode.dispatchEvent(new Event("change"));};
    try {
      sound.play=key=>calls.push(key);
      for(const [reason,result] of [
        ["Checkmate","1-0"],["Checkmate","0-1"],["Time","1-0"],["Time expired","0-1"],
        ["Resignation","1-0"],["Resigned","0-1"],["Agreement","1/2-1/2"],
        ["Time vs insufficient material","1/2-1/2"],["Cancelled","cancelled"]
      ])sound.finish({reason,result},"w");
      sound.play=previousPlay;
      // Simulate a device that refuses explicit capture. Event delivery must
      // still handle a different pointer, a cancelled drag and an off-board drop.
      b.setPointerCapture=()=>{throw new Error("Simulated capture failure");};
      send("pointerdown","e2");
      send("pointermove","e4");
      send("pointerup","e4",72);
      const dragging=b.hasAttribute("data-dragging") && square("e4").classList.contains("legal");
      send("pointercancel","e4");
      send("pointerdown","e2");
      send("pointerup",null);
      const clean=!b.hasAttribute("data-dragging") && !b.querySelector(".selected,[data-drop],[data-lifted]") &&
        !el("ahistory").textContent;
      // Deliver a legal computer reply between pickup and release.
      window.Worker=class {
        constructor(){ engine=this; }
        postMessage(){}
        terminate(){}
      };
      select("engine");
      b.scrollIntoView({block:"center",behavior:"instant"});
      send("pointerdown","e2");
      send("pointerup","e4");
      const held=square("g1");
      send("pointerdown","g1");
      send("pointermove","g2");
      engine.onmessage({data:"bestmove e7e5"});
      send("pointerup","f3");
      const history=el("ahistory").textContent;
      const mounted=held===square("g1");
      // Replacing an entire game must still invalidate the old pickup.
      send("pointerdown","d2");
      select("free");
      send("pointerup","d4");
      return {calls,dragging,clean,mounted,history,reset:el("ahistory").textContent};
    } finally {
      delete b.setPointerCapture;
      window.Worker=originalWorker;
      sound.play=previousPlay;
      select("free");
    }
  });
  assert.deepEqual(result.calls,["mateWin","mateLoss","timeWin","timeLoss","resignWin","resignLoss","draw","timeDraw"]);
  assert.ok(result.dragging && result.clean && result.mounted,JSON.stringify(result));
  assert.match(result.history,/1\. e4 e5 2\. Nf3/);
  assert.equal(result.reset,"");
  console.log("Touch cancellation, mid-drag bot reply and end cues passed",page.viewportSize().width);
}

async function watchMate(page) {
  await page.evaluate(()=>{
    const sound=window.academySound, play=sound.play;
    const cues=[];
    sound.play=key=>{cues.push(key);play(key);};
    window.takeCues117=()=>{sound.play=play;delete window.takeCues117;return cues;};
  });
}
async function verifyMate(page) {
  const cues=await page.evaluate(()=>window.takeCues117());
  assert.deepEqual(cues.filter(c=>/^(mate|check|win|loss)/.test(c)),["mateWin"]);
}
module.exports={check,watchMate,verifyMate};
