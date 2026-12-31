// Loaded in the verified member shell. Never subscribe in the temporary reviewer.
import {collect,replay} from './personalPuzzles.js';
import {reviewPanel} from './reviewPanel.js';
const el=id=>window.academyViews.getElementById(id);
const host=el('gmaReviewCoach');
const rating=()=>Number(window.academyHome84?.rating)||0;
let serial=0, focus, lastReview;
function clear(){
  serial++; focus=lastReview=null;
  host.hidden=true;host.replaceChildren();
}
function unavailable(){
  const note=el('gmaSaveNote');
  note.textContent='Personal puzzles could not sync. Reopen the review to retry.';
  note.hidden=false;
}
async function review(detail){
  clear();
  lastReview=detail;
  const run=serial;
  const skill=Number(detail.elo)||rating();
  try{
    const points=await collect({...detail,rating:skill});
    if(run!==serial||window.inMatch)return;
    focus=reviewPanel(host,points,skill,ply=>window.jump85(ply));
    const selected=el('reviewRows').querySelector('[aria-current]')?.dataset.ply;
    if(selected!=null)focus?.(+selected);
  }catch{
    if(run===serial)unavailable();
  }
}
window.addEventListener('completed246',({detail})=>void review(detail));
window.addEventListener('reviewPosition286',({detail})=>focus?.(detail.ply));
el('trainingSide').addEventListener('change',()=>{
  if(lastReview)void review({...lastReview,side:el('trainingSide').value,elo:null});
});
for(const event of ['gmaReviewReset','liveStart','identityChanged'])window.addEventListener(event,clear);
window.addEventListener('personalPuzzlesUnavailable',unavailable);
window.addEventListener('personalPuzzlesChanged',()=>{el('gmaSaveNote').hidden=true});
async function finished(data){
  if(window.inMatch||!['w','b'].includes(data.side))return;
  try{await collect({rows:replay(data),side:data.side,id:data.id,rating:rating()});}
  catch{unavailable();}
}
window.addEventListener('completed68',({detail})=>void finished(detail.game));
window.addEventListener('practiceFinished',({detail})=>void finished(detail));
for(const name of ['gmaDrillOpen','gmaReviewDrill']){
  el(name).onclick=async()=>{
    if(window.inMatch)return;
    try{await (await import('./puzzleDialog.js')).openPuzzles();}
    catch{unavailable();}
  };
}
