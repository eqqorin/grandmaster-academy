// The matrix and the board use the same labels. Each ply belongs to one cell.
export const labels266=[
 ["Brilliant","!!","A verified sacrifice that keeps the advantage or forces mate."],
 ["Great move","!","A short forced mate or a move clearly stronger than the verified second line."],
 ["Opening theory","◇","A sound move in the opening catalogue."],
 ["Best move","★","The top engine choice or an equally decisive finish."],
 ["Excellent","✓","A move very close to the best available outcome."],
 ["Good","•","A sound alternative with a small concession."],
 ["Inaccuracy","?!","Gives the opponent a better chance."],
 ["Mistake","?","Gives away a meaningful advantage or makes defending harder."],
 ["Miss","×","Passes up a win or a forced mate without falling clearly behind."],
 ["Blunder","??","A major reversal or a move that allows a decisive mate."],
 ["Forced","1","The only legal move. Excluded from accuracy."]
];
const sides=[["w","White"],["b","Black"]];
export function counts266(rows){
 return sides.map(([side,color])=>{
  const all=rows.filter(r=>r.side===side),scored=all.filter(r=>Number.isFinite(r.quality));
  const counts=Object.fromEntries(labels266.map(([label])=>[label,all.filter(r=>r.label===label).length]));
  const score=scored.length?scored.reduce((a,r)=>a+r.quality,0)/scored.length:null;
  return {side,color,counts,all:all.length,decisions:scored.length,accuracy:score===null?"—":score.toFixed(1)+"%"};
 });
}
function node(root,tag,text,cls){
 const e=document.createElement(tag);
 if(cls)e.className=cls;
 if(text!==undefined)e.textContent=text;
 root.append(e);return e;
}
function action(root,label,fn,cls){
 const b=node(root,"button",label,cls);
 b.type="button";b.onclick=fn;return b;
}
export function mountComparison266({root,summary,rows,headers,depth,apply}){
 const players=counts266(rows);
 const holder=document.createElement("div");
 holder.className="bar266";summary.before(holder);
 const matrix=node(root,"section",undefined,"matrix266");
 matrix.setAttribute("aria-label","Move quality by color");
 const pop=action(holder,"",show,"open266");
 pop.id="compareGrades266";pop.setAttribute("aria-haspopup","dialog");
 pop.setAttribute("aria-label","Compare move grades and accuracy");
 // Practice intentionally hides the entire workspace, including the inline
 // comparison. Offer the same dialog there without revealing the answer.
 const practiceBar=root.closest("#gameReview")?.querySelector("#moment264 .bar264");
 const peek=practiceBar && action(practiceBar,"Move grades",show,"practiceGrades266");
 peek?.setAttribute("aria-haspopup","dialog");
 const grid=node(matrix,"div",undefined,"scores266");
 for(const p of players){
  const item=node(grid,"div",undefined,"player266");
  item.dataset.side=p.side;
  const raw=headers[p.color];
  const name=raw&&raw!=="?"?raw:p.color;
  const tag=node(item,"span",name,"name266");
  tag.dir="auto";tag.title=p.color+" · "+name;
  node(item,"strong",p.accuracy).setAttribute("aria-label",p.color+" estimated accuracy "+p.accuracy);
  node(item,"small",p.color+" · "+p.all+(p.all===1?" move":" moves"));
 }
 const middle=node(grid,"div","Accuracy","center266");
 node(middle,"small","Depth "+depth);
 node(pop,"span","White "+players[0].accuracy);
 node(pop,"b","Move grades");
 node(pop,"span","Black "+players[1].accuracy);
 node(matrix,"p","Select a count to review those moves.","intro266");
 const active=node(holder,"div",undefined,"selection266");
 const state=node(active,"span");state.setAttribute("role","status");
 active.hidden=true;
 action(active,"Show all",()=>apply("All",""));
 const cells=[];
 let dialog;
 for(const [label,symbol,copy] of labels266){
  const row=node(matrix,"div",undefined,"grade266");row.dataset.kind=label;
  const legend=node(row,"span",undefined,"kind266");
  node(legend,"b",symbol).setAttribute("aria-hidden","true");
  node(legend,"span",label);
  legend.title=copy;
  for(const p of players){
   const n=p.counts[label];
   const b=action(row,String(n),()=>{
    if(dialog?.open)closeDialog();
    apply(label,p.side);
   });
   b.dataset.side=p.side;b.dataset.label=label;b.disabled=n===0;
   b.setAttribute("aria-label",p.color+" · "+label+" · "+n);
   b.setAttribute("aria-pressed","false");
   cells.push(b);
  }
 }
 const methodology=node(matrix,"details",undefined,"guide266");
 node(methodology,"summary","How grades and accuracy work");
 node(matrix,"small","Estimated accuracy at depth "+depth+" · not a rating estimate.");
 node(methodology,"p","We compare your move with the engine’s top move at the same depth. Changes near an even position matter more than similar changes in a decided game.");
 node(methodology,"p","The percentage averages move scores. Moves with only one legal reply are excluded. A dash means there were no decisions to score. The grade can change with deeper analysis.");
 for(const [label,,copy] of labels266){
  const line=node(methodology,"p");node(line,"strong",label+"  ");line.append(copy);
 }
 function closeDialog(){
  if(!dialog)return;
  const old=dialog;dialog=null;
  if(old.open)old.close();
  root.append(matrix);old.remove();
 }
 function show(){
  if(dialog||window.inMatch||!root.isConnected)return;
  const d=dialog=node(document.body,"dialog",undefined,"scoreSheet266");
  d.id="scoreSheet266";d.setAttribute("aria-label","Move grades and accuracy");
  const header=node(d,"header");
  node(header,"strong","Move grades");
  const exit=action(header,"×",closeDialog);exit.setAttribute("aria-label","Close comparison");
  d.append(matrix);
  d.addEventListener("close",()=>{if(dialog===d)closeDialog()},{once:true});
  d.showModal();d.scrollTop=0;
 }
 function update(label,side,i){
  active.hidden=!side;
  if(side){
   const p=players.find(x=>x.side===side);
   const count=rows.slice(0,i+1).filter(r=>r.side===side&&(label==='Player'||r.label===label)).length;
   state.textContent=label==="Player"?p.color+" · "+count+" of "+p.all:p.color+" · "+label+" · "+count+" of "+p.counts[label];
  }
  for(const b of cells)b.setAttribute("aria-pressed",String(b.dataset.label===label&&b.dataset.side===side));
 }
 window.addEventListener("liveStart",closeDialog);
 window.addEventListener("visit",closeDialog);
 return {update,remove(){
  window.removeEventListener("liveStart",closeDialog);
  window.removeEventListener("visit",closeDialog);
  closeDialog();peek?.remove();holder.remove();matrix.remove();
 }};
}
