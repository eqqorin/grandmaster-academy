import assert from "node:assert/strict";
import vm from "node:vm";
import {readFileSync} from "node:fs";
const src=readFileSync("online.js","utf8");
for(const f of ["online.js","index.html","clocks.js","academy.css"]){
 assert.doesNotMatch(readFileSync(f,'utf8'),/autoWarm|practiceToggle|practiceMove|warmOption|warmControls|scheduleWarmup|warmTimer|play AI while waiting/i)
}
const fields={};
let resets=0;
const el=id=>fields[id]??={textContent:"",scrollIntoView(){},click(){this.onclick()}};
const ctx={el,window:{},game:null,busy:false,page:p=>assert.equal(p,'arena')};
vm.runInNewContext(src.slice(src.indexOf("function playComputer()"),src.indexOf("function paint()")),ctx);
el("areset").onclick=()=>resets++;
ctx.game={waiting:true};el("instantAI").click();assert.equal(resets,0);
ctx.game=null;el("instantAI").click();assert.equal(el("amode").value,"engine");
assert.equal(resets,1);ctx.window.inMatch=true;el("galleryAI").click();
assert.equal(resets,1);
console.log("PASS automated warm-up removed, manual Crownforge intact");
