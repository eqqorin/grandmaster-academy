// AI-written queue prompts. Rotate on server time, without sending member text to an AI.
const prompts = [
  "Have five minutes? Try a casual blitz game and look for a better reply after each check.",
  "Try 10-minute rapid. Use the extra time to check what your opponent is threatening.",
  "Fancy a friendly game? Choose Casual and play a new opening without risking your rating.",
  "Try 3 + 2 blitz. Each move adds two seconds to your clock.",
  "Ready for a challenge? Pick a clock in Play online and join the queue.",
  "Try a 5-minute game. Afterward, replay the move that changed the result.",
  "Play a casual game with one goal today. Get both knights out before moving your queen.",
  "Short on time? Try blitz. Looking for more thinking time? Choose rapid.",
  "Practiced an opening today? Put it to the test in a casual match.",
  "Invite another member to queue for the same clock. Ask here which time control they prefer.",
  "Try a rapid game and pause before every capture. What can your opponent take back?",
  "Play one game, review one turning point, then try that position again."
];
const byId = id => document.getElementById(id);
const make = (tag, text, parent) => {
  const node = document.createElement(tag);
  node.textContent = text;
  parent.append(node);
  return node;
};
export function setupLounge(rpc, request, signedIn) {
  const panel=byId("lounge96"), sheet=byId("sheet96"), home=byId("home");
  const show=byId("showLobby96"), feed=byId("feed96"), more=byId("new96");
  const input=byId("say96"), form=byId("write96"), send=form.querySelector("button");
  const notice=byId("notice96"), empty=byId("empty96");
  const wide=matchMedia("(min-width:1050px)");
  let opened=false, compact=false, enabled=false, timer, generation=0, busy=false, pending;
  let lastSlot, connected=false;
  const cards=new Map();
  const active=()=>enabled && !document.hidden && !window.inMatch && signedIn();
  const key="gm-lounge96:"+window.academyLocalProfile;
  try { compact=localStorage.getItem(key)==="closed"; } catch {}
  function latest(){
    feed.scrollTop=feed.scrollHeight;
    more.hidden=true;
  }
  more.onclick=latest;
  feed.onscroll=()=>{if(feed.scrollHeight-feed.scrollTop-feed.clientHeight<42)more.hidden=true;};
  function button(root,label,fn){
    const b=make("button",label,root);
    b.type="button";b.onclick=fn;
    return b;
  }
  function row(item,admin) {
    const article=document.createElement("article");
    const head=make("div","",article);
    const name=make("strong",item.mine?"You":item.handle,head);
    name.classList.toggle("own96",item.mine);
    const date=new Date(item.sent);
    make("time",date.toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}),head).dateTime=item.sent;
    const details=make("details","",head);
    make("summary","•••",details).setAttribute("aria-label","Message options for "+name.textContent);
    const actions=make("div","",details);
    const action=(label,prompt,task)=>button(actions,label,()=>{
      details.open=false;
      if(!busy && confirm(prompt)) sync(task,{id:item.id,handle:item.handle});
    });
    if(!item.mine){
      action("Report","Hide this message and send it to Academy support for review?","report");
      action("Block","Block "+item.handle+"? This ends chats and prevents private invitations.","block");
    }
    if(item.mine||admin)action("Remove","Remove this message for everyone?","remove");
    make("p",item.body,article);
    return article;
  }
  function render(data) {
    if(!Array.isArray(data.items)||!Number.isInteger(data.slot))throw Error("Unavailable");
    if(lastSlot!==data.slot){
      byId("nudge96").textContent=prompts[data.slot % prompts.length];
      byId("prompt96").hidden=false;
      lastSlot=data.slot;
    }
    const near=!cards.size||feed.scrollHeight-feed.scrollTop-feed.clientHeight<48;
    const ids=new Set(data.items.map(i=>i.id));
    for(const [id,n] of cards)if(!ids.has(id)){n.remove();cards.delete(id);}
    let fresh=false;
    data.items.forEach((item,i)=>{
      if(cards.has(item.id))return;
      const n=row(item,data.admin);
      cards.set(item.id,n);
      feed.insertBefore(n,feed.children[i]||null);
      fresh=true;
    });
    empty.hidden=!!cards.size;
    empty.textContent="Start the conversation. Which clock do you want to play?";
    if(fresh){
      if(near||data.items.at(-1)?.mine)latest();
      else more.hidden=false;
    }
  }
  function controls(){
    send.disabled=busy||!input.value.trim()||!connected;
  }
  async function sync(task="lobby", payload={}) {
    if(!active()||busy)return;
    const gen=++generation;
    clearTimeout(timer);
    busy=task!=="lobby";controls();
    if(busy)notice.textContent="";
    try{
      if(task==="block"){
        await request("social",{task:"block",name:payload.handle});
        if(gen!==generation)return;
      }
      const data=await rpc("academy_room96",{task:task==="block"?"lobby":task,payload});
      if(gen!==generation)return;
      if(data?.error==="slow"){notice.textContent="Slow down a little. Try again shortly.";return;}
      render(data);
      if(!connected)notice.textContent="";
      connected=true;
      if(task==="send"&&input.value.trim()===payload.body){input.value="";pending=null;}
      if(task==="report")notice.textContent="Reported to support and hidden for you.";
      if(task==="block")notice.textContent="Player blocked.";
    }catch{
      if(gen!==generation)return;
      connected=false;
      empty.hidden=true;
      notice.textContent=task==="lobby"?"Chat unavailable. Reconnecting…":"Could not confirm. Check your connection and retry.";
    }finally{
      if(gen===generation){
        busy=false;controls();
        if(active())timer=setTimeout(()=>sync(),!connected?12000:window.academyEco?8500:3200);
      }
    }
  }
  function resizeSheet(){
    if(!sheet.open||!window.visualViewport)return;
    const {height,offsetTop}=visualViewport;
    sheet.style.setProperty("--viewport96",height+"px");
    sheet.style.bottom=Math.max(0,innerHeight-height-offsetTop)+"px";
    sheet.classList.toggle("keyboard96",height<innerHeight-100 || height<405);
  }
  window.visualViewport?.addEventListener("resize",resizeSheet);
  window.visualViewport?.addEventListener("scroll",resizeSheet);
  function layout(){
    const here=signedIn()&&!home.classList.contains("hidden")&&!window.inMatch;
    const desktop=wide.matches && !compact && here;
    const mobile=!wide.matches && opened && here;
    if(!mobile && sheet.open)sheet.close();
    if(mobile){
      sheet.append(panel);
      panel.hidden=false;
      if(!sheet.open)sheet.showModal();
      resizeSheet();
    }else if(panel.parentElement!==home)home.insertBefore(panel,sheet);
    show.hidden=!here||desktop;
    show.setAttribute("aria-expanded",String(mobile||desktop));
    panel.hidden=!(desktop||mobile);
    home.classList.toggle("withChat96",desktop);
    const now=!panel.hidden&&!document.hidden;
    if(now!==enabled){
      generation++;clearTimeout(timer);busy=false;enabled=now;
      if(enabled){sync();latest();}
    }
  }
  function toggle(value){
    if(wide.matches){
      compact=!value;
      try{localStorage.setItem(key,compact?"closed":"open");}catch{}
    }else opened=value;
    layout();
    if(!value)show.focus({preventScroll:true});
    else byId("hideLobby96").focus({preventScroll:true});
  }
  show.onclick=()=>toggle(true);
  byId("hideLobby96").onclick=()=>toggle(false);
  sheet.oncancel=e=>{e.preventDefault();toggle(false);};
  sheet.onclick=e=>{if(e.target===sheet)toggle(false);};
  byId("queue96").onclick=()=>{opened=false;layout();window.page("online");};
  wide.addEventListener("change",()=>{opened=false;layout();});
  window.addEventListener("visit",()=>{opened=false;queueMicrotask(layout);});
  window.addEventListener("academyReady",layout);
  window.addEventListener("pageshow",layout);
  document.addEventListener("visibilitychange",layout);
  window.addEventListener("identityChanged",()=>{
    clearTimeout(timer);generation++;busy=enabled=connected=opened=false;
    input.value=notice.textContent="";pending=null;cards.clear();feed.replaceChildren();
    if(sheet.open)sheet.close();
    panel.hidden=show.hidden=true;home.classList.remove("withChat96");
  });
  input.oninput=controls;
  form.onsubmit=e=>{
    e.preventDefault();
    const body=input.value.trim();
    if(!body||busy||!connected)return;
    if(pending?.body!==body)pending={body,nonce:crypto.randomUUID()};
    sync("send",pending);
  };
}
