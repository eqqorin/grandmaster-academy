import {mountCoach124} from "./coach124.js?v=124";
import {safetyIds} from "./insights85.js?v=124";
import {signedIn} from "./account.js?v=123";
import {dailyQuests123, guide84, nextLesson, startPlan84} from "./academy.js?v=124";
import {get,save,el} from "./state84.js?v=84";
import {Chess} from "./assets/chess.mjs";

// The three positions suggest a focus from the existing coach preferences.
// They never change Elo, grant wins or submit a move to the puzzle scorer.
const checks=[
  {goal:4,fen:"rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2",
   question:"Which move develops a piece and attacks the pawn on e5?",
   answers:["Pawn to a3","Knight to f3","Pawn to d3"],correct:1,
   lesson:"The knight on f3 attacks e5 and clears the way for castling."},
  {goal:1,fen:"4k3/8/8/3N3q/8/8/8/4K3 w - - 0 1",
   question:"Where can the knight check the king and attack the queen?",
   answers:["c7","e7","f6"],correct:2,
   lesson:"From f6 the knight attacks e8 and h5. Black must answer the check, leaving the queen exposed."},
  {goal:2,fen:"6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1",
   question:"Which rook move delivers checkmate?",
   answers:["Rook to e8","Rook to e7","Rook to e5"],correct:0,
   lesson:"On e8 the rook controls the back rank. Black’s own pawns block the king’s escape."}
];
const owner=window.academyLocalProfile;
let ready=false,timer;
const active=()=>ready&&owner&&owner!=="guest"&&owner===window.academyLocalProfile&&signedIn();
const coach124=mountCoach124(active,startPlan84,safetyIds);
function node(parent,tag,text="",cls=""){
  const e=document.createElement(tag);
  e.className=cls;e.textContent=text;parent.append(e);return e;
}
function button(root,title,click,cls=""){
  const b=node(root,"button",title,cls);
  b.type="button";
  b.onclick=()=>{if(active()&&!window.inMatch)click();};
  return b;
}
const panel=document.createElement("article");
panel.id="journey123";panel.className="block78";panel.hidden=true;
el("homePlan84").before(panel);
const head=node(panel,"div","","journeyHead123");
const toggle=button(head,"",()=>{body.hidden=!body.hidden;render();},"missionsToggle123");
toggle.id="missionsToggle123";toggle.setAttribute("aria-controls","missions123");
node(toggle,"strong","Daily missions");
const score=node(toggle,"span","","score123");
const path=button(head,"Skill check",openCheck,"path123");
const body=node(panel,"div");body.id="missions123";body.hidden=true;
const rows=node(body,"div","","missionRows123");
const foot=node(body,"div","","missionFoot123");
const status=node(foot,"span");status.setAttribute("role","status");
button(foot,"All quests",()=>window.page("progress"));
const intro=button(el("welcome84"),"Find my focus · 3 positions",openCheck,"intro123");
intro.hidden=true;el("want84").before(intro);
for(const id of ["skip84","take84"])el(id).addEventListener("click",()=>render());
const dialog=node(document.body,"dialog","","shell115");
dialog.id="check123";dialog.setAttribute("aria-labelledby","checkTitle123");
const heading=node(node(dialog,"div","","heading115"),"div","","titleLine115");
node(heading,"h2","Skill check").id="checkTitle123";
button(heading,"×",()=>dialog.close(),"close115").setAttribute("aria-label","Close skill check");
const content=node(dialog,"div","","content115");
function result(){
  const check=get("journey123");
  return Number.isInteger(check?.score)&&check.score>=0&&check.score<=3&&[0,1,2,3,4].includes(check.goal)?check:null;
}
function guide(goal){
  const pref=el("layout84").value,rating=get("rating",800);
  return guide84(pref==="auto"?(rating<800?"Beginner":rating<1600?"Intermediate":"Advanced"):pref,goal);
}
function diagram(root,fen){
  const board=node(root,"div","","diagram123"),names={k:"king",q:"queen",r:"rook",n:"knight",b:"bishop",p:"pawn"};
  board.setAttribute("role","img");
  const labels=[],style=document.body.dataset.pieceStyle;
  new Chess(fen).board().flat().forEach((piece,i)=>{
    const tile=node(board,"span"),square="abcdefgh"[i%8]+(8-(i>>3));
    if((i+(i>>3))%2)tile.className="night123";
    if(i%8===0)tile.dataset.rank=square[1];
    if(i>=56)tile.dataset.file=square[0];
    if(!piece)return;
    const token="kqrbnp".indexOf(piece.type)+(piece.color==="w"?0:6);
    labels.push((piece.color==="w"?"White ":"Black ")+names[piece.type]+" on "+square);
    tile.append(window.academyPiece(token,style==="vector2",style==="heritage"));
  });
  board.setAttribute("aria-label",labels.join(", "));
}
function openCheck(){
  const previous=result();
  dialog.showModal();
  if(previous)summary(previous);else question(0,0);
}
function question(index,correct,miss){
  const task=checks[index];
  content.replaceChildren();
  const grid=node(content,"div","","checkGrid123");
  diagram(grid,task.fen);
  const right=node(grid,"div","","checkChoices123");
  node(right,"small","White to move · "+(index+1)+" of 3");
  const prompt=node(right,"h3",task.question);
  prompt.tabIndex=-1;prompt.focus({preventScroll:true});dialog.scrollTop=0;
  const answers=node(right,"div","","answers123"),feedback=node(right,"p");
  feedback.setAttribute("role","status");
  for(const [i,label] of task.answers.entries()){
    button(answers,label,()=>{
      const hit=i===task.correct;
      for(const [n,b] of [...answers.children].entries()){
        b.disabled=true;
        if(n===task.correct){b.classList.add("right123");b.textContent="✓ "+b.textContent;}
        else if(n===i)b.classList.add("wrong123");
      }
      feedback.textContent=(hit?"Correct. ":"")+task.lesson;
      const last=index===checks.length-1;
      const next=button(right,last?"See my path":"Next position",()=>{
        const score=correct+Number(hit),focus=miss??(hit?null:task.goal);
        if(!last)return question(index+1,score,focus);
        const check={score,goal:focus??Number(el("goal84").value)};
        save("journey123",check);render();summary(check);
      },"gold123");
      next.focus();
    }).dataset.answer123=i;
  }
}
function summary(check){
  content.replaceChildren();
  const focus=el("goal84").options[check.goal].text,lesson=guide(check.goal);
  const box=node(content,"div","","checkChoices123");
  node(box,"small",check.score+" of 3 correct · Your Elo stays the same");
  const title=node(box,"h3","Your path · "+focus);
  title.tabIndex=-1;title.focus({preventScroll:true});dialog.scrollTop=0;
  const reason=checks.find(c=>c.goal===check.goal);
  node(box,"p",check.score===3?"You spotted all three moves. Keep building on your current training goal.":reason?.lesson);
  node(box,"strong","First lesson · "+lesson.name);
  node(box,"p","Start with this lesson, then use the daily missions to practice. This sets your training goal to "+focus+".");
  button(box,"Use this goal & start",()=>{
    const goal=el("goal84");
    goal.value=String(check.goal);
    goal.dispatchEvent(new Event("change",{bubbles:true}));
    if(!el("welcome84").hidden)el("skip84").click();
    dialog.close();lesson.open();
  },"gold123").id="applyPath123";
  button(box,"Retake skill check",()=>question(0,0));
}
function render(message=""){
  if(!active())return;
  panel.hidden=false;intro.hidden=false;
  coach124();
  const saved=result();
  path.hidden=!el("welcome84").hidden;
  path.textContent=saved?"My path":"Skill check";
  intro.textContent=saved?"See my path":"Find my focus · 3 positions";
  const [practice,course,challenge,trio]=dailyQuests123();
  // Players who already finished every lesson can still complete all three.
  const tasks=[course.count||!nextLesson().done?course:challenge,practice,trio];
  const earned=tasks.filter(m=>m.count===m.target).length;
  const pending=tasks.filter(m=>m.count===m.target&&!m.claimed).length;
  toggle.setAttribute("aria-expanded",String(!body.hidden));
  score.textContent=earned+"/3"+(pending?" · "+pending+" to claim":"");
  if(body.hidden)return;
  rows.replaceChildren();
  for(const task of tasks){
    const row=node(rows,"div","","task123");
    row.dataset.mission123=task.id;
    const copy=node(row,"div");
    const names={course:"Master a new lesson",practice:"Master 3 new exercises",challenge:"Master 5 new exercises",trio:"Solve the daily trio"};
    node(copy,"strong",names[task.id]);
    const info=node(copy,"small",task.unavailable||task.count+"/"+task.target+" · "+task.reward+" XP");
    info.id="missionInfo123-"+task.id;
    const done=task.count===task.target;
    const action=button(row,task.claimed?"Claimed":done?"Claim":"Start",()=>{
      if(task.day!==dailyQuests123()[0].day)return render("A new day has started.");
      if(!done)return task.start();
      const ok=task.claim();
      render(ok?"+"+task.reward+" training XP added.":"");
      toggle.focus({preventScroll:true});
    },done&&!task.claimed?"gold123":"");
    action.setAttribute("aria-label",action.textContent+" · "+names[task.id]);
    action.setAttribute("aria-describedby",info.id);
    action.disabled=task.claimed||!!task.unavailable;
    const progress=node(row,"progress");
    progress.max=task.target;progress.value=task.count;
    progress.setAttribute("aria-label",names[task.id]);
  }
  status.textContent=message||"New clean solves earn training XP. Resets at local midnight.";
}
function refresh(){
  if(!active()||document.hidden||el("home").classList.contains("hidden"))return;
  render();
  clearTimeout(timer);
  const midnight=new Date();midnight.setHours(24,0,0,100);
  timer=setTimeout(refresh,midnight-Date.now());
}
window.addEventListener("academyReady",()=>{ready=true;refresh();},{once:true});
window.addEventListener("trainingReady123",refresh);
window.addEventListener("trainingUnavailable123",refresh);
window.addEventListener("visit",({detail})=>{dialog.close();if(detail==="home")queueMicrotask(refresh);});
document.addEventListener("visibilitychange",refresh);
window.addEventListener("liveStart",()=>dialog.close());
window.addEventListener("identityChanged",()=>{
  ready=false;clearTimeout(timer);dialog.close();panel.hidden=true;intro.hidden=true;
  content.replaceChildren();rows.replaceChildren();
});
