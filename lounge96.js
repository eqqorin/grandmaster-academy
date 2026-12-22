import { messages112 } from "./messages112.js?v=112";
import { pickShare112, shareCard112 } from "./share112.js?v=112";
import { challenge112 } from "./challenge112.js?v=112";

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
  const input=byId("say96"), form=byId("write96"), send=byId("send112");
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
  let following=true;
  feed.onscroll=()=>{
    following=feed.scrollHeight-feed.scrollTop-feed.clientHeight<42;
    if(following)more.hidden=true;
  };
  function button(root,label,fn){
    const b=make("button",label,root);
    b.type="button";b.onclick=fn;
    return b;
  }
  const actions=byId("chatActions112"),pin=byId("pin112"),manage=byId("managePin112");
  const attach=byId("attach112");
  let currentPin=null, canPin=false;
  function closeActions(){
    if(actions.open)actions.close();
  }
  function menu(title){
    actions.replaceChildren();
    const head=make("header","",actions);
    make("h2",title,head).id="chatTitle112";
    const close=button(head,"×",closeActions);
    close.setAttribute("aria-label","Close menu");
    if(!actions.open)actions.showModal();
  }
  actions.addEventListener("click",e=>{
    if(e.target!==actions)return;
    const r=actions.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeActions();
  });
  function action(label,fn,danger=false){
    const b=button(actions,label,fn);
    b.className="action112"+(danger?" danger112":"");
    return b;
  }
  function confirmTask(title,prompt,label,task,payload){
    menu(title);
    make("p",prompt,actions);
    action(label,()=>{closeActions();sync(task,payload);},true);
    action("Cancel",closeActions);
  }
  function leavePanel(){
    closeActions();
    if(sheet.open)toggle(false);
  }
  function editPin(body=currentPin?.body||""){
    if(!canPin)return;
    menu("Announcement");
    make("p","This stays at the top of the lobby until an admin replaces or removes it.",actions);
    const field=make("textarea","",actions);
    field.maxLength=280;field.rows=4;field.placeholder="Write an announcement";
    field.setAttribute("aria-label","Announcement");
    field.value=body;
    const save=action(currentPin?"Update announcement":"Pin announcement",()=>{
      if(!field.value.trim())return;
      closeActions();sync("pin",{body:field.value.trim()});
    });
    field.oninput=()=>{save.disabled=!field.value.trim();};
    field.oninput();
    if(currentPin)action("Unpin",()=>confirmTask("Unpin announcement?","It will disappear from the lobby.","Unpin","unpin",{}),true);
  }
  manage.onclick=()=>editPin();
  byId("lobbyMail112").onclick=()=>{leavePanel();messages112();};
  async function pick(type){
    closeActions();
    try{
      const selected=await pickShare112(type);
      if(!active()||!selected)return;
      await sync("post",{...selected,nonce:crypto.randomUUID()});
    }catch{notice.textContent="Couldn’t open sharing. Try again.";}
  }
  attach.onclick=()=>{
    menu("Share in the lobby");
    make("p","All members can see what you share. Keep personal details private.",actions);
    action("Share a game",()=>pick("game"));
    action("Share a puzzle",()=>pick("puzzle"));
  };
  function options(item,admin){
    menu(item.mine?"Your message":item.handle);
    make("blockquote",item.body,actions);
    const data={id:item.id,handle:item.handle};
    if(!item.mine){
      if(item.friend)action("Message",()=>{leavePanel();messages112(item.handle);});
      action("Challenge",async()=>{closeActions();await challenge112(item.handle);});
      action("View profile",()=>{leavePanel();window.openAcademyPlayer(item.handle);});
    }
    if(admin && item.mine && item.kind==="text")action("Use as announcement",()=>editPin(item.body));
    if(item.mine||admin)action("Remove message",()=>confirmTask("Remove message?",
      "This will remove the message from the lobby for everyone.","Remove","remove",data),true);
    if(!item.mine){
      action("Report message",()=>confirmTask("Report message?",
        "Send this message to Academy support and hide it for you.","Report","report",data),true);
      action("Block player",()=>confirmTask("Block "+item.handle+"?",
        "This ends your friendship, removes private messages and prevents invitations.","Block","block",data),true);
    }
  }
  function row(item,admin) {
    const article=document.createElement("article");
    const initials=make("span",item.handle[0].toUpperCase(),article);
    initials.className="avatar112";
    initials.setAttribute("aria-hidden","true");
    const body=make("section","",article);
    const head=make("div","",body);
    head.className="meta112";
    const name=make("strong",item.mine?"You":item.handle,head);
    name.classList.toggle("own96",item.mine);
    if(item.founder){
      const crown=make("span","",head);
      const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
      const path=document.createElementNS(svg.namespaceURI,"path");
      svg.setAttribute("viewBox","0 0 24 24");
      path.setAttribute("d","M5 17 2 6l6 4 4-7 4 7 6-4-3 11H5Zm1 4h12");
      svg.append(path);
      crown.append(svg);
      crown.title="Founder";
      crown.className="founder112";
      crown.setAttribute("role","img");
      crown.setAttribute("aria-label","Founder");
      article.classList.add("byFounder112");
    }
    const date=new Date(item.sent);
    make("time",date.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"}),head).dateTime=item.sent;
    if(item.kind==="game"||item.kind==="puzzle")body.append(shareCard112(item));
    else make("p",item.body,body);
    const menuButton=button(article,"•••",()=>options(item,admin));
    menuButton.className="more112";
    menuButton.setAttribute("aria-label","Message options for "+name.textContent);
    menuButton.setAttribute("aria-haspopup","dialog");
    return article;
  }
  function render(data) {
    if(!Array.isArray(data.items)||!Number.isInteger(data.slot))throw Error("Unavailable");
    if(lastSlot!==data.slot){
      byId("nudge96").textContent=prompts[data.slot % prompts.length];

      lastSlot=data.slot;
    }
    const changed=currentPin?.sent!==data.pin?.sent;
    currentPin=data.pin||null;
    manage.hidden=!(canPin=!!data.admin);
    pin.hidden=!currentPin;
    if(currentPin && changed){
      pin.querySelector("strong").textContent=currentPin.handle;
      pin.querySelector("p").textContent=currentPin.body;
      pin.open=true;
    }
    byId("prompt96").hidden=!!data.items.length||!!currentPin;
    const near=!cards.size||feed.scrollHeight-feed.scrollTop-feed.clientHeight<48;
    const ids=new Set(data.items.map(i=>i.id));
    for(const [id,n] of cards)if(!ids.has(id)){n.remove();cards.delete(id);}
    let fresh=false;
    data.items.forEach((item,i)=>{
      const prev=cards.get(item.id);
      if(prev && prev.dataset.friend===String(item.friend))return;
      if(prev)prev.remove();
      const n=row(item,data.admin);
      n.dataset.friend=String(item.friend);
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
    attach.disabled=busy||!connected;
    manage.disabled=busy;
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
      const data=await rpc("academy_chat112",{op:task==="block"?"lobby":task,payload});
      if(gen!==generation)return;
      if(data?.error==="slow"){notice.textContent="Slow down a little. Try again shortly.";return;}
      if(data?.error){notice.textContent="That action isn’t available anymore.";return;}
      render(data);
      if(!connected)notice.textContent="";
      connected=true;
      if(task==="post"&&payload.kind==="text"&&input.value.trim()===payload.body){input.value="";pending=null;}
      if(task==="report")notice.textContent="Reported to support and hidden for you.";
      if(task==="block"){
        notice.textContent="Player blocked.";
        window.dispatchEvent(new Event("friendBlocked112"));
      }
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
    if(following)requestAnimationFrame(()=>{if(sheet.open)latest();});
  }
  window.visualViewport?.addEventListener("resize",resizeSheet);
  window.visualViewport?.addEventListener("scroll",resizeSheet);
  function layout(){
    const here=signedIn()&&!home.classList.contains("hidden")&&!window.inMatch;
    const desktop=wide.matches && !compact && here;
    const mobile=!wide.matches && opened && here;
    if(!mobile && sheet.open)sheet.close();
    if(!mobile && !desktop)closeActions();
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
  window.addEventListener("friendBlocked112",()=>{if(enabled&&!busy)sync();});
  window.addEventListener("pageshow",layout);
  document.addEventListener("visibilitychange",layout);
  window.addEventListener("identityChanged",()=>{
    clearTimeout(timer);generation++;busy=enabled=connected=opened=false;
    closeActions();pin.hidden=manage.hidden=true;canPin=false; currentPin=null;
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
    sync("post",{...pending,kind:"text"});
  };
}
