// Loaded only when a signed-in player opens the cup from the club lobby.
export function openCup({dialog,owner,rpc,current,play}){
  const lobby=dialog.querySelector(".inside346");
  const title=dialog.querySelector("#clubTitle346");
  const count=dialog.querySelector("[data-count]");
  const saved=dialog.scrollTop;
  let busy=false;
  function add(root,tag,text,cls){
    const node=document.createElement(tag);
    if(text!=null)node.textContent=text;
    if(cls)node.className=cls;
    root.append(node);
    return node;
  }
  function button(root,label,fn,cls){
    const node=add(root,"button",label,cls);
    node.type="button";
    node.onclick=()=>{if(current()&&panel.isConnected)fn()};
    return node;
  }
  const panel=add(dialog,"section",null,"cup348");
  panel.setAttribute("aria-label","Weekly Cup");
  const bar=add(panel,"div",null,"bar348");
  const back=button(bar,"← Lobby",()=>{
    panel.remove();
    lobby.hidden=count.hidden=false;
    title.textContent="Club lobby";
    dialog.scrollTop=saved;
    lobby.querySelector("[data-cup348]").focus({preventScroll:true});
  });
  const refresh=button(bar,"Refresh",()=>load());
  const status=add(panel,"p");
  status.setAttribute("role","status");
  const body=add(panel,"div");
  lobby.hidden=count.hidden=true;
  title.textContent="Weekly Cup";
  dialog.scrollTop=0;
  back.focus({preventScroll:true});
  async function load(op="read",week){
    if(busy||!current()||!panel.isConnected)return;
    busy=true;refresh.disabled=true;body.inert=true;
    status.textContent=op==="read"?"Checking standings…":"Saving your choice…";
    try{
      const data=await rpc("academy_cup348",{op,args:{owner,week}});
      if(!current()||!panel.isConnected)return;
      if(!data?.week||!Array.isArray(data.leaders)||!Number.isFinite(Date.parse(data.ends)))throw Error();
      render(data);
      status.textContent=op==="join"?"You’re in this week’s cup.":op==="withdraw"?"Your result is hidden.":"";
    }catch{
      if(!current()||!panel.isConnected)return;
      body.replaceChildren();
      status.textContent=op==="read"?"Standings unavailable. Refresh to try again.":
        "Couldn’t confirm your choice. Finish any active game or search, then refresh.";
    }finally{
      busy=false;refresh.disabled=false;body.inert=false;
    }
  }
  function render(data){
    body.replaceChildren();
    const {week,joined,eligible,alias,mine,leaders}=data;
    const ends=new Date(data.ends);
    const time=ends.toLocaleString(undefined,{weekday:"short",hour:"numeric",minute:"2-digit",timeZoneName:"short"});
    const hero=add(body,"div",null,"score348");
    add(hero,"small","5+3 Blitz · Rated · Ends "+time);
    if(joined){
      add(hero,"h3",alias+" · "+(mine?.points??0)+" pts");
      add(hero,"p",(mine?.games??0)+" of 10 games"+(mine?" · Rank "+mine.rank:""));
      const progress=add(hero,"progress");
      progress.max=10;progress.value=mine?.games??0;
      progress.setAttribute("aria-label","Cup games completed");
      if(eligible && !(mine?.games>=10)){
        button(hero,"Play rated 5+3",()=>{
          if(Date.now()>=ends.getTime()){load();return}
          play();
        },"primary348");
      }else if(mine?.games>=10)add(hero,"p","All ten games counted. See you next week!");
    }else{
      add(hero,"h3","Ten games this week");
      if(eligible){
        add(hero,"p",alias?"Your result is hidden. Showing it again keeps your original entry.":"Join to share a weekly alias and your score. Play when you’re ready.");
        button(hero,alias?"Show my result":"Join Weekly Cup",()=>load("join",week),"primary348");
      }else add(hero,"p","You can follow the standings here. Entry requires verified adult eligibility under Study emails.");
    }
    add(body,"p","Win 2 points, draw 1, loss 0. Your first ten eligible rated 5+3 games in the public queue count after joining. Only the first finish against each opponent per UTC day counts.");
    add(body,"small","Play in the usual rated pool. The cup resets Monday at 00:00 UTC.");
    add(body,"h3","Standings");
    if(!leaders.length)add(body,"p","No results yet this week.");
    else{
      const table=add(body,"table");
      table.setAttribute("aria-label","Top 25 cup standings");
      const header=add(add(table,"thead"),"tr");
      for(const name of ["Rank","Player","Games","Pts"])add(header,"th",name).scope="col";
      const rows=add(table,"tbody");
      for(const row of leaders){
        const tr=add(rows,"tr");
        const self=joined&&row.alias===alias;
        if(self)tr.className="mine348";
        for(const value of [row.rank,row.alias+(self?" (you)":""),row.games,row.points])add(tr,"td",value);
      }
    }
    if(joined){
      add(body,"p","Hiding your result removes it from the standings. Your games still count if you return this week.");
      button(body,"Hide my result",()=>load("withdraw",week));
    }
  }
  load();
}
