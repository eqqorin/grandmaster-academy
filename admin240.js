import {choices,totals} from "./options240.js";
export function experiments(root,rpc,token){
 const panel=document.createElement("section");
 panel.className="statBlock116 experiment240";
 root.append(panel);
 function add(parent,tag,value="",action){
   const e=document.createElement(tag);
   e.textContent=value;
   if(action){e.type="button";e.onclick=action}
   parent.append(e);
   return e;
 }
 let busy=false;
 async function refresh(cmd={}){
  if(busy)return;
  busy=true;
  try{
   const {tests,rows,quotes}=await rpc("academy_tests240",{cmd},token);
   if(!panel.isConnected)return;
   panel.replaceChildren();
   add(panel,"h3","A/B testing");
   const current=tests[0];
   add(panel,"p",current.kind==="paused"?"Enrollment paused":"Running · "+current.kind+" · 50/50 · since "+new Date(current.started).toLocaleDateString());
   const controls=add(panel,"div");controls.className="grid240";
   function select(parent,label,items){
     const field=add(parent,"label",label);
     const s=add(field,"select");
     for(const [v,title] of items)s.add(new Option(title,v));
     return s;
   }
   const history=select(controls,"Results",tests.filter(t=>t.kind!=="paused").map(t=>[t.id,"#"+t.id+" "+t.kind]));
   const filters=["device","source","campaign"].map(k=>[k,select(controls,k,[["","All"],...Array.from(new Set((rows||[]).map(r=>r[k])),v=>[v,v])])]);
   const summary=add(panel,"div");
   function draw(){
    summary.replaceChildren();
    const t=tests.find(t=>t.id===+history.value);
    if(!t)return;
    const group=(rows||[]).filter(r=>r.test===t.id&&filters.every(([k,s])=>!s.value||r[k]===s.value));
    const arms=[0,1].map(i=>totals(group.filter(r=>r.arm===i)));
    for(const i of [0,1])add(summary,"p",(i?"B · ":"A · ")+choices[t.kind][i?t.b:t.a]);
    const table=add(summary,"table");
    function line(name,values,tag="td"){
     const row=add(table,"tr");add(row,"th",name);
     values.forEach(v=>add(row,tag,v));
    }
    line("Last 30 days",["A","B"],"th");
    line("Trained in 24h",arms.map(a=>a.rate));
    for(const [k,v] of Object.entries({activated:"Activated",mature:"Views aged 24h",visitors:"Unique browsers",cta:"Hero clicks",puzzle:"Puzzle starts",hint:"Hints",solved:"Solved",prompt:"Invitations",signup:"Signup opened",submitted:"Signup submitted",verified:"New verified accounts",onboarded:"Profiles created",trained:"Training completed",reviewed:"Game reviewed",return1:"Day 1 returns",return7:"Day 7 returns"}))line(v,arms.map(a=>a.sum(k)));
    add(summary,"small","Activation counts new players who finished training within 24 hours of exposure. Only browsers observed for 24 hours enter the rate. Other rows count distinct browsers independently. Returns use 24-hour windows after onboarding. Small samples are inconclusive.");
   }
   controls.onchange=draw;draw();
   add(panel,"button","Refresh results",()=>refresh());
   const editor=add(panel,"details");add(editor,"summary","Manage experiments");
   const kind=select(editor,"Change one element",Object.keys(choices).map(x=>[x,x]));
   const fields=add(editor,"div");let a,b;
   kind.onchange=()=>{
    fields.replaceChildren();
    const items=choices[kind.value].map((x,i)=>[i,x]);
    a=select(fields,"Variant A",items);b=select(fields,"Variant B",items);
    a.value="1";b.value="2";
   };kind.onchange();
   add(editor,"button","Start new test",()=>{
    if(a.value===b.value)return alert("Choose different variants.");
    if(confirm("Replace the current test? Previous results stay available."))refresh({kind:kind.value,a:+a.value,b:+b.value,current:current.id});
   });
   if(current.kind!=="paused")add(editor,"button","Pause enrollment",()=>refresh({kind:"paused",a:0,b:0,current:current.id}));
   add(panel,"h3","Player quotes");
   add(panel,"small","Approve only chess feedback without identifying details. Approved quotes appear publicly without names.");
   if(!quotes?.length)add(panel,"p","No submissions yet.");
   for(const q of quotes||[]){
    add(panel,"p",(q.approved?"Approved · ":"Pending · ")+q.note);
    if(!q.approved)add(panel,"button","Approve for homepage",()=>refresh({approve:q.ticket}));
    add(panel,"button","Remove",()=>{if(confirm("Delete this quote?"))refresh({remove:q.ticket})});
   }
  }catch{
   panel.replaceChildren();add(panel,"p","A/B results unavailable. Refresh to check the current test.");
   add(panel,"button","Retry",()=>refresh());
  }finally{busy=false}
 }
 refresh();
}