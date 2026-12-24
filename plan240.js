import {call,log} from "./growth240.js";
import {access} from "./account.js?v=220";
const get=id=>window.academyViews.getElementById(id);
const goals={
 basics:["paths","Protect loose pieces","Before each move, name the opponent’s threat."],
 tactics:["lab","Calculate forcing moves","Look for checks, captures and threats. Predict the reply before moving."],
 openings:["library","Practice an opening","Choose one line and explain the purpose of each move."],
 strategy:["coach","Make a plan","Find your least active piece and choose a better square for it."],
 endings:["endings","Practice an ending","Set up a king and pawn ending. Play both sides to test the opposition."],
 balanced:["dailyThree","Your Daily Three","Solve each position, then replay one difficult decision."]
};
export function initPlan(first,plan){
 const send=step=>access().then(t=>{if(t)log(step,t)}).catch(()=>{});
 if(first)send("onboarded");
 else {send("return1");send("return7")}
 const store="gm-first240:"+window.academyLocalProfile;
 try{
  if(first&&plan)localStorage.setItem(store,JSON.stringify(plan));
  else plan=JSON.parse(localStorage.getItem(store));
 }catch{}
 const card=document.createElement("aside");
 const done=()=>{card.remove();try{localStorage.removeItem(store)}catch{}};
 for(const e of ["solved123","puzzleSolved125","studySolved66","lessonFinished125","openingFinished125","trioSolved125","rushSolved125","botFinished125"])
  window.addEventListener(e,()=>{send("trained");done()},{once:true});
 const highlights=get("trainSummary");
 if(highlights)new MutationObserver(()=>{if(!highlights.hidden&&highlights.isConnected)send("reviewed")}).observe(highlights,{attributes:true,attributeFilter:["hidden"]});
 if(plan&&get("dashboard62")){
   const [route,title,tip]=goals[plan.goal]||goals.balanced;
   card.className="panel plan240";
   const focus=plan.rating<800?"Name each attacked piece.":plan.rating<1200?"Check your opponent’s best reply.":plan.rating<1600?"Compare two candidate moves.":"Calculate the strongest defense before committing.";
   card.innerHTML='<small>YOUR FIRST SESSION · ABOUT 10 MIN</small><h3></h3><p></p><div class="controls"><button class="primary">Start training</button><button>Dismiss</button></div>';
   card.querySelector("h3").textContent=title;
   card.querySelector("p").textContent=tip+" "+focus+" Finish with one puzzle in Puzzle Lab.";
   card.querySelector("button").onclick=()=>window.page(route);
   card.querySelector("button:last-child").onclick=done;
   get("dashboard62").querySelector(".top78")?.after(card);
 }
 const form=get("feedbackForm");
 if(!form)return;
 const details=document.createElement("details");
 details.className="panel experiment240";
 details.innerHTML='<summary>Share a player quote (optional)</summary><label>What has the Academy helped you understand?<textarea minlength="10" maxlength="220" required></textarea></label><label><input type="checkbox"> I agree to public display of this quote without my name after review. Leave out personal details.</label><button>Submit for review</button><button>Withdraw my quote</button><p role="status"></p>';
 form.after(details);
 const field=details.querySelector("textarea"),status=details.querySelector("p");
 async function save(remove){
   if(!remove&&(!details.querySelector("input").checked||field.value.trim().length<10)){
    status.textContent="Enter at least 10 characters and confirm permission to publish.";return;
   }
   try{
    await call("quote",{message:remove?"":field.value.trim()},await access());
    field.value="";details.querySelector("input").checked=false;
    status.textContent=remove?"Quote withdrawn.":"Submitted for review.";
   }catch{status.textContent="Couldn’t save. Please try again."}
 }
 details.querySelector("button").onclick=()=>save(false);
 details.querySelector("button+button").onclick=()=>save(true);
}