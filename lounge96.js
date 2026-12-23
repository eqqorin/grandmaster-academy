import { profile113, avatar113, spectate113 } from "./player113.js?v=125";
import { pickPosition113, positionCard113 } from "./positions113.js?v=113";
import { reactions113, notify113, soundEnabled113, toggleSound113 } from "./social113.js?v=113";
import { messages112 } from "./messages112.js?v=125";
import { pickShare112, shareCard112 } from "./share112.js?v=123";
import { challenge112 } from "./challenge112.js?v=123";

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
const byId = id => (globalThis.academyViews ?? document).getElementById(id);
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
  // Keep the desktop position even when Home sections are reordered or hidden.
  const desktopSlot=document.createComment("Lobby button");
  show.before(desktopSlot);
  let opened=false, compact=true, enabled=false, timer, generation=0, busy=false;
  let lastSlot, connected=false, deferred=false, idle=true, lastUse=0, failures=0;
  const cards=new Map(), outbox=new Set(), posting=new Map(), known=new Map(), burstUntil=new Map();
  const active=()=>enabled && !document.hidden && !window.inMatch && signedIn();
  // A desktop sidebar can stay visible for hours while the member is
  // training elsewhere. Return to normal chat cadence on interaction.
  function useLobby(){
    lastUse=Date.now();
    if(idle && connected && !busy && active()){
      idle=false;
      clearTimeout(timer);
      timer=setTimeout(()=>sync(),250);
    }
  }
  for(const type of ["focusin","pointerdown","input","wheel"])
    panel.addEventListener(type,useLobby,{passive:true});
  const key="gm-lounge96:"+window.academyLocalProfile;
  try { compact=localStorage.getItem(key)!=="open"; } catch {}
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
  const actions=byId("chatActions112"),pin=byId("pin112"),slot=byId("pinSlot218");
  let manage;
  const attach=byId("attach112");
  const languages={"en": "English", "ar": "العربية", "bn": "বাংলা", "de": "Deutsch", "es": "Español", "fa": "فارسی", "fil": "Filipino", "fr": "Français", "he": "עברית", "hi": "हिन्दी", "id": "Bahasa Indonesia", "it": "Italiano", "ja": "日本語", "ko": "한국어", "nb": "Norsk bokmål", "nl": "Nederlands", "pl": "Polski", "pt-BR": "Português (Brasil)", "ru": "Русский", "sv": "Svenska", "tr": "Türkçe", "uk": "Українська", "vi": "Tiếng Việt", "zh-Hans": "简体中文", "zh-Hant": "繁體中文"};
  const globalTab=byId("global113"),localTab=byId("local113"),settings=byId("settings113");
  const drafts=new Map(), prefKey=()=>"gm-language113:"+window.academyLocalProfile;
  const edits=new Map(), rejections=new Map();
  function rejection(code){
    if(code==="blocked")return "Message blocked for safety. Please rephrase it.";
    if(code==="slow")return "Please wait a moment before sending again.";
    return "";
  }
  const supported=code=>Object.hasOwn(languages,code);
  function siteLanguage(){
    let code;
    try{code=localStorage.getItem("academy-public-language");}catch{}
    code=code||navigator.language||"en";
    if(supported(code))return code;
    const base=code.toLowerCase().split("-")[0];
    if(base==="zh")return /-(tw|hk|mo|hant)\b/i.test(code)?"zh-Hant":"zh-Hans";
    if(base==="pt")return "pt-BR";
    if(base==="no")return "nb";
    if(base==="tl")return "fil";
    return supported(base)?base:"en";
  }
  function preference(){
    const site=siteLanguage();
    try{
      const saved=JSON.parse(localStorage.getItem(prefKey()));
      if(saved?.site===site && supported(saved.code))return saved.code;
    }catch{}
    return site;
  }
  let language=preference(),room="global";
  const feedLabel=()=>room==="global"?"Global":languages[room];
  // The collapsed trigger counts currently visible posts in the selected room.
  // Keep only IDs and a high-water timestamp in memory. The server still applies
  // the same mute, block, report and 24-hour filters as the expanded feed.
  const roomBadge=document.createElement("span"),owner=window.academyLocalProfile;
  roomBadge.id="roomUnread124";
  roomBadge.hidden=true;
  roomBadge.setAttribute("role","status");
  roomBadge.setAttribute("aria-atomic","true");
  show.querySelector(".badge112").before(roomBadge);
  let baseline=null,unreadTimer,lastRead=0,epoch=0,checking=false;
  const cadence=()=>window.academyEco?60000:45000;
  const collapsed=()=>!enabled&&!show.hidden&&!document.hidden&&navigator.onLine&&
    !home.classList.contains("hidden")&&!window.inMatch&&signedIn()&&owner===window.academyLocalProfile;
  function countRoom(n=0){
    if(!n&&roomBadge.hidden)return;
    const text=n+" unread "+feedLabel()+(n===1?" message":" messages");
    if(n && roomBadge.title===text)return;
    if(n>Number(roomBadge.textContent))notify113();
    roomBadge.hidden=!n;
    roomBadge.textContent=n?String(n):"";
    roomBadge.title=n?text:"";
    show.setAttribute("aria-label",n?"Open lobby chat · "+text:"Open lobby chat");
  }
  function markSeen(items){
    baseline={ids:new Set(items.map(i=>i.id)),stamp:Math.max(0,...items.map(i=>Date.parse(i.sent)||0))};
    lastRead=Date.now();
    countRoom();
  }
  function pauseUnread(){
    clearTimeout(unreadTimer);unreadTimer=null;checking=false;epoch++;
  }
  function resetUnread(){
    pauseUnread();baseline=null;countRoom();
  }
  function watchUnread(){
    if(!collapsed()){pauseUnread();return;}
    if(checking||unreadTimer!=null||document.querySelector("dialog[open]"))return;
    const delay=lastRead?Math.max(0,cadence()-(Date.now()-lastRead)):1800;
    unreadTimer=setTimeout(checkRoom,delay);
  }
  async function checkRoom(){
    unreadTimer=null;
    if(!collapsed()||document.querySelector("dialog[open]"))return;
    if(Date.now()-lastRead<cadence()){watchUnread();return;}
    checking=true;lastRead=Date.now();
    const ticket=++epoch,channel=room;
    try{
      const data=await rpc("academy_chat113",{op:"lobby",payload:{room:channel}});
      if(ticket!==epoch||channel!==room||!collapsed()||data?.room!==channel||
         data.error||!Array.isArray(data.items))return;
      if(!baseline){markSeen(data.items);return;}
      const incoming=data.items.filter(i=>i.mine===false&&i.id&&!baseline.ids.has(i.id)&&
        (Date.parse(i.sent)||0)>=baseline.stamp);
      countRoom(incoming.length);
    }catch{/* Leave the last confirmed count intact on a transient failure. */}
    finally{if(ticket===epoch){checking=false;watchUnread();}}
  }
  function labelRoom(){
    localTab.textContent=languages[language];
    localTab.lang=language;
    localTab.dir="auto";
    localTab.title=languages[language];
    globalTab.setAttribute("aria-pressed",String(room==="global"));
    localTab.setAttribute("aria-pressed",String(room!=="global"));
    input.placeholder="Message "+feedLabel();
    input.dir="auto";
    feed.setAttribute("aria-label",feedLabel()+" messages");
    feed.lang=room==="global"?"":room;
  }
  function selectRoom(next){
    if(busy)return;
    if(next===room){labelRoom();return;}
    resetUnread();
    drafts.set(room,input.value);
    room=next;
    labelRoom();
    input.value=drafts.get(room)||"";
    generation++;
    clearTimeout(timer);
    connected=false;failures=0;
    controls();
    cards.clear();
    feed.replaceChildren();
    empty.hidden=false;
    empty.textContent="Connecting…";
    more.hidden=byId("prompt96").hidden=true;
    notice.textContent=rejections.get(room)||"";
    following=true;
    for(const item of outbox)if(item.channel===room)feed.append(item.node);
    if(feed.childElementCount){empty.hidden=true;latest();}
    watchUnread();sync();
  }
  globalTab.onclick=()=>selectRoom("global");
  localTab.onclick=()=>selectRoom(language);
  show.setAttribute("aria-label","Open lobby chat");
  labelRoom();
  function refreshLanguage(){
    if(busy)return;
    language=preference();
    selectRoom(room==="global"?"global":language);
  }
  window.addEventListener("locale90",refreshLanguage);
  window.addEventListener("storage",e=>{
    if(e.key==="academy-public-language"||e.key===prefKey())refreshLanguage();
  });
  async function mute(handle,muted){
    const result=await rpc("academy_chat113",{op:"mute",payload:{handle,muted}});
    if(result?.muted!==muted)throw Error();
    window.dispatchEvent(new Event("muted113"));
  }
  settings.onclick=async()=>{
    menu("Chat settings");
    const label=make("label","Language chat",actions);
    label.className="languageLabel113";
    const select=make("select","",label);
    select.id="language113";
    for(const [code,name] of Object.entries(languages)){
      const option=make("option",name,select);
      option.value=option.lang=code;
    }
    select.value=language;
    select.onchange=()=>{
      language=select.value;
      try{localStorage.setItem(prefKey(),JSON.stringify({site:siteLanguage(),code:language}));}catch{}
      closeActions();
      selectRoom(language);
    };
    make("p","Global is open to all members. The other tab shows messages posted in the language you choose.",actions);
    const sound=make("label","Chat sounds",actions);
    sound.className="sound113";
    const check=make("input","",sound);
    check.type="checkbox";check.checked=soundEnabled113();
    check.onchange=()=>toggleSound113(check.checked);
    make("p","Play a sound for new messages while the app is open.",actions);
    make("strong","Muted players",actions);
    const list=make("p","Loading…",actions);
    try{
      const data=await rpc("academy_chat113",{op:"muted",payload:{}});
      if(!list.isConnected||!actions.open)return;
      if(!Array.isArray(data?.items))throw Error();
      list.textContent=data.items.length?"":"No muted players.";
      for(const {handle} of data.items){
        const b=action("Unmute "+handle,async()=>{
          b.disabled=true;
          try{
            await mute(handle,false);
            b.remove();
            if(!actions.querySelector(".action112"))list.textContent="No muted players.";
          }catch{b.disabled=false;list.textContent="Couldn’t unmute. Try again.";}
        });
      }
    }catch{list.textContent="Couldn’t load muted players.";}
  };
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
    const feedback=make("p","",actions);
    feedback.id="pinNotice135";
    feedback.setAttribute("role","status");
    const save=action(currentPin?"Update announcement":"Pin announcement",async()=>{
      if(!field.value.trim()||field.readOnly)return;
      save.disabled=field.readOnly=true;
      const rejected=await sync("pin",{body:field.value.trim()});
      if(!actions.open||!actions.contains(field))return;
      if(!rejected){closeActions();return;}
      field.readOnly=save.disabled=false;
      feedback.textContent=rejected;
      feedback.hidden=false;
      field.focus({preventScroll:true});
    });
    field.oninput=()=>{feedback.hidden=true;feedback.textContent="";save.disabled=!field.value.trim();};
    field.oninput();
    if(currentPin)action("Unpin",()=>confirmTask("Unpin announcement?","It will disappear from the lobby.","Unpin","unpin",{}),true);
  }
  function showManager(authorized){
    if(!authorized){manage?.remove();manage=null;return}
    if(manage)return;
    slot.insertAdjacentHTML("afterend",`<button id="managePin112" type="button" aria-label="Manage announcement" title="Manage announcement"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3l6 6-2 1-4 4-1 5-9-9 5-1 4-4z M10 14l-7 7"/></svg></button>`);
    manage=byId("managePin112");
    manage.onclick=()=>editPin();
  }
  byId("lobbyMail112").onclick=()=>{leavePanel();messages112();};
  async function pick(type){
    closeActions();
    const channel=room;
    try{
      const selected=type==="position"?await pickPosition113():await pickShare112(type);
      if(!active()||!selected||channel!==room)return;
      enqueue(selected);
    }catch{notice.textContent="Couldn’t open sharing. Try again.";}
  }
  attach.onclick=()=>{
    menu("Share in "+feedLabel());
    make("p","All members can see what you share. Keep personal details private.",actions);
    action("Share a game",()=>pick("game"));
    action("Share a puzzle",()=>pick("puzzle"));
    action("Share a position",()=>pick("position"));
  };
  function options(item,admin){
    menu(item.mine?"Your message":item.handle);
    make("blockquote",item.body,actions);
    const data={id:item.id,handle:item.handle};
    if(!item.mine){
      if(item.friend)action("Message",()=>{leavePanel();messages112(item.handle);});
      action("Challenge",async()=>{closeActions();await challenge112(item.handle);});
      action("View profile",()=>{closeActions();profile113(item.handle);});
      if(item.game)action("Spectate",()=>{leavePanel();spectate113(item.game);});
      action("Mute player",async()=>{
        closeActions();
        try{await mute(item.handle,true);notice.textContent="Muted. Manage muted players in chat settings.";}
        catch{notice.textContent="Couldn’t mute. Try again.";}
      });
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
    const face=button(article,"",()=>profile113(item.handle));
    face.className="faceButton113";
    face.append(avatar113(item.handle,item.avatar));
    const status=({online:"Online",away:"Away",playing:"In game"})[item.status];
    if(status)face.dataset.state=item.status;
    face.title=item.handle+(status?" · "+status:"");
    face.setAttribute("aria-label","View profile of "+face.title);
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
    else if(item.kind==="position")body.append(positionCard113(item));
    else make("p",item.body,body).dir="auto";
    body.append(reactions113(item,emoji=>sync("react_lobby",{id:item.id,emoji})));
    const menuButton=button(article,"•••",()=>options(item,admin));
    menuButton.className="more112";
    menuButton.setAttribute("aria-label","Message options for "+name.textContent);
    menuButton.setAttribute("aria-haspopup","dialog");
    return article;
  }
  // Keep unconfirmed posts separate from server cards. Reads can never replace
  // these nodes or create clickable moderation controls for a temporary ID.
  function removePending(item){
    outbox.delete(item);
    item.node.remove();
  }
  function nextRead(){
    clearTimeout(timer);
    if(!active())return;
    idle=Date.now()-lastUse>=45000;
    let delay=window.academyEco?8500:Date.now()<burstUntil.get(room)?1600:3200;
    if(idle)delay=window.academyEco?45000:24000;
    if(failures)delay=Math.min(60000,12000*failures);
    timer=setTimeout(()=>sync(),delay+Math.floor(Math.random()*delay*.1));
  }
  function reconcile(data,posted){
    // Legacy feeds include authoritative IDs but no client nonce. If a reply
    // was lost, match only a new, own row in this room, once per attempt.
    const seen=known.get(data.room);
    known.set(data.room,new Set(data.items.map(row=>row.id)));
    if(!seen||!outbox.size)return;
    const fresh=data.items.filter(row=>row.mine&&!seen.has(row.id));
    const matches=(row,p)=>row.nonce?row.nonce===p.nonce:row.kind===p.kind&&
      (p.kind==="text"?row.body===p.body:String(row.ref)===String(p.ref));
    if(posted){
      const index=fresh.findLastIndex(row=>matches(row,posted));
      if(index>=0)fresh.splice(index,1);
    }
    for(const item of outbox){
      if(!item.uncertain||item.node.dataset.state!=="failed"||item.channel!==data.room)continue;
      const index=fresh.findIndex(row=>matches(row,item.payload));
      if(index>=0){fresh.splice(index,1);removePending(item);}
    }
  }
  function enqueue(message){
    const node=document.createElement("article");
    node.className="pending123";
    const face=make("span","…",node);face.className="avatar112";face.setAttribute("aria-hidden","true");
    const body=make("section","",node);
    const head=make("div","",body);head.className="meta112";
    make("strong","You",head).className="own96";
    const status=make("small","",head);status.setAttribute("role","status");
    const label={game:"Game replay",puzzle:"Practice puzzle",position:"Chess position"};
    make("p",message.body||label[message.kind],body).dir="auto";
    const actions=make("div","",body);actions.className="retry123";
    const item={channel:room,edit:edits.get(room),payload:{...message,nonce:crypto.randomUUID()},node,status,actions};
    button(actions,"Retry",()=>{
      if(!outbox.has(item)||busy||!active()||item.channel!==room)return;
      if(!navigator.onLine){offline();return;}
      queue(item);
    });
    button(actions,"Dismiss",()=>{
      if(item.node.dataset.state!=="failed")return;
      removePending(item);
      empty.hidden=!!feed.childElementCount;
      byId("prompt96").hidden=empty.hidden||!!currentPin;
    });
    queue(item);
  }
  function queue(item){
    rejections.delete(item.channel);
    outbox.delete(item);
    outbox.add(item);
    item.actions.hidden=true;
    item.node.dataset.state="sending";
    item.status.textContent="Sending…";
    feed.append(item.node);
    empty.hidden=byId("prompt96").hidden=true;
    notice.textContent="";
    latest();
    lastUse=Date.now();
    // A poll started before this post may complete after it.
    ++generation;clearTimeout(timer);deferred=false;
    if(!posting.has(room)){
      const channel=room;
      const task=Promise.resolve().then(()=>flush(channel));
      posting.set(channel,task);
      task.finally(()=>{
        if(posting.get(channel)!==task)return;
        posting.delete(channel);
        if(channel===room&&active()){
          controls();
          if(!navigator.onLine)offline();
          else nextRead();
        }
      });
    }
  }
  async function flush(channel){
    // Serialize writes within a room. The next message appears immediately
    // while the preceding request is still on its way back.
    for(const item of outbox){
      if(item.channel!==channel||item.node.dataset.state!=="sending")continue;
      let data;
      try{
        if(!signedIn()||!navigator.onLine)throw Error();
        data=await rpc("academy_chat113",{op:"post",payload:{...item.payload,room:channel}});
      }catch{/* An unknown result can be retried with the exact same nonce. */}
      if(!outbox.has(item))return;
      const visible=channel===room&&active();
      if(data?.room===channel&&Array.isArray(data.items)&&Number.isInteger(data.slot)&&!data.error){
        removePending(item);
        burstUntil.set(channel,Date.now()+15000);
        if(visible){
          render(data,item.payload);
          if(!connected||failures)notice.textContent="";
          connected=true;failures=0;
        }else reconcile(data,item.payload);
      }else if(rejection(data?.error)){
        // The server refused this write. Retire its nonce and retry actions.
        // An in-flight response must never overwrite a newer draft in either room.
        removePending(item);
        const current=channel===room;
        if(item.payload.kind==="text" && item.edit===edits.get(channel) &&
            !(current?input.value:drafts.get(channel))){
          if(current)input.value=item.payload.body;
          else drafts.set(channel,item.payload.body);
        }
        rejections.set(channel,rejection(data.error));
        if(current){
          notice.textContent=rejections.get(channel);
          empty.hidden=!!feed.childElementCount;
          byId("prompt96").hidden=empty.hidden||!!currentPin;
          if(data.error==="slow")failures++;
          controls();
        }
      }else{
        item.uncertain=!data?.error;
        item.node.dataset.state="failed";
        item.status.textContent=data?.error?"Not sent":"Delivery unconfirmed";
        item.actions.hidden=false;
        if(visible&&following)latest();
      }
    }
  }
  function render(data,posted) {
    if(data.room!==room||!Array.isArray(data.items)||!Number.isInteger(data.slot))throw Error("Unavailable");
    markSeen(data.items);
    reconcile(data,posted);
    if(lastSlot!==data.slot){
      byId("nudge96").textContent=prompts[data.slot % prompts.length];

      lastSlot=data.slot;
    }
    const changed=currentPin?.sent!==data.pin?.sent;
    const states=data.items.map(item=>JSON.stringify([item.friend,item.avatar,item.status,item.game,
      item.reactions,data.admin,item.founder,item.handle,item.kind,item.body,item.ref]));
    // Avoid a forced scroll measurement and replacing the same text nodes
    // on every poll. An ordered check also catches reordered deliveries.
    if(connected && !changed && canPin===!!data.admin && cards.size===data.items.length &&
      data.items.every((item,i)=>cards.get(item.id)===feed.children[i] && cards.get(item.id)?.chatState===states[i]))return;
    currentPin=data.pin||null;
    showManager(canPin=data.admin===true);
    pin.hidden=!currentPin;
    if(currentPin && changed){
      pin.querySelector("strong").textContent=currentPin.handle;
      pin.querySelector("p").textContent=currentPin.body;
      pin.open=true;
    }
    byId("prompt96").hidden=!!data.items.length||!!currentPin||!!feed.querySelector(".pending123");
    const near=!cards.size||feed.scrollHeight-feed.scrollTop-feed.clientHeight<48;
    const ids=new Set(data.items.map(i=>i.id));
    for(const [id,n] of cards)if(!ids.has(id)){n.remove();cards.delete(id);}
    let fresh=false,incoming=false;
    data.items.forEach((item,i)=>{
      const prev=cards.get(item.id);
      const state=states[i];
      if(prev && prev.chatState===state){
        if(prev!==feed.children[i])feed.insertBefore(prev,feed.children[i]||null);
        return;
      }
      if(prev)prev.remove();
      const n=row(item,data.admin);
      n.chatState=state;
      cards.set(item.id,n);
      feed.insertBefore(n,feed.children[i]||null);
      if(!prev){fresh=true;if(!item.mine)incoming=true;}
    });
    empty.hidden=!!feed.childElementCount;
    empty.textContent=room==="global"?"Start the conversation. Which clock do you want to play?":"Be the first to post in "+feedLabel()+".";
    // An active room alone must not keep every passive reader polling rapidly.
    if(incoming && connected)notify113();
    if(fresh){
      if(near||data.items.at(-1)?.mine)latest();
      else more.hidden=false;
    }
  }
  function controls(){
    globalTab.disabled=localTab.disabled=settings.disabled=busy;
    attach.disabled=busy||!connected;
    if(manage)manage.disabled=busy;
    send.disabled=busy||!input.value.trim()||!connected||!navigator.onLine;
  }
  async function sync(task="lobby", payload={}) {
    if(!active()||busy)return;
    if(posting.has(room)){
      if(task==="lobby")return;
      const channel=room,session=generation;
      await posting.get(channel);
      if(channel!==room||session!==generation||!active()||busy)return;
    }
    clearTimeout(timer);
    idle=deferred=false;
    if(!navigator.onLine){offline();return;}
    if(task==="lobby" && document.querySelector("dialog[open]:not(#sheet96)")){
      deferred=true;
      return;
    }
    const gen=++generation, wasConnected=connected;
    busy=task!=="lobby";
    if(busy){lastUse=Date.now();controls();notice.textContent="";}
    try{
      if(task==="block"){
        await request("social",{task:"block",name:payload.handle});
        if(gen!==generation)return;
      }
      const data=await rpc("academy_chat113",{op:task==="block"?"lobby":task,payload:{...payload,room}});
      if(gen!==generation)return;
      if(task==="pin"&&rejection(data?.error)){
        if(data.error==="slow")failures++;
        if(!actions.open)notice.textContent=rejection(data.error);
        return rejection(data.error);
      }
      if(data?.error==="slow"){failures++;notice.textContent="Slow down a little. Try again shortly.";return;}
      if(data?.error){if(!busy)failures++;notice.textContent="That action isn’t available anymore.";return;}
      render(data);
      if(!connected||failures)notice.textContent=rejections.get(room)||"";
      failures=0;
      connected=true;
      if(task==="report")notice.textContent="Reported to support and hidden for you.";
      if(task==="block"){
        notice.textContent="Player blocked.";
        window.dispatchEvent(new Event("friendBlocked112"));
      }
    }catch{
      if(gen!==generation)return;
      failures++;
      connected=false;
      empty.hidden=true;
      notice.textContent=task==="lobby"?"Chat unavailable. Reconnecting…":"Could not confirm. Check your connection and retry.";
    }finally{
      if(gen===generation){
        busy=false;
        if(!navigator.onLine){offline();return;}
        if(task!=="lobby"||wasConnected!==connected)controls();
        nextRead();
      }
    }
  }
  function offline(){
    clearTimeout(timer);
    if(!enabled)return;
    if(!busy)generation++;
    connected=false;
    notice.textContent="Offline. Chat will refresh when you reconnect.";
    controls();
  }
  window.addEventListener("offline",pauseUnread);
  window.addEventListener("pagehide",pauseUnread);
  window.addEventListener("liveStart",pauseUnread);
  window.addEventListener("online",watchUnread);
  document.addEventListener("close",watchUnread,true);
  window.addEventListener("offline",offline);
  window.addEventListener("online",()=>{if(active()&&!busy&&!connected)sync();});
  // Native dialog close doesn't bubble. Capture it to resume only when a
  // previously covered lobby becomes visible again, without a retry loop.
  document.addEventListener("close",()=>{if(deferred&&active())sync();},true);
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
      home.append(sheet);
      sheet.append(panel);
      panel.hidden=false;
      if(!sheet.open)sheet.showModal();
      resizeSheet();
    }else {
      const {parked}=window.academyViews;
      if(sheet.parentNode!==parked)parked.append(sheet);
      const target=desktop?home:parked;
      if(panel.parentNode!==target)target.append(panel);
    }
    // Keep a single button (and its two unread counters) across breakpoints.
    const tools=byId('ways115');
    if(!wide.matches&&tools){
      if(tools.lastElementChild!==show)tools.append(show);
    }else if(show.previousSibling!==desktopSlot)desktopSlot.after(show);
    show.hidden=!here||desktop||mobile;
    show.setAttribute("aria-expanded",String(mobile||desktop));
    panel.hidden=!(desktop||mobile);
    home.classList.toggle("withChat96",desktop);
    const now=!panel.hidden&&!document.hidden;
    if(now!==enabled){
      generation++;clearTimeout(timer);busy=false;enabled=now;
      if(enabled){connected=false;failures=0;controls();sync();latest();}
    }
    watchUnread();
  }
  function toggle(value){
    if(value)lastUse=Date.now();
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
  wide.addEventListener("change",()=>{if(wide.matches&&opened)compact=false;opened=false;layout();});
  window.addEventListener("visit",()=>{opened=false;queueMicrotask(layout);});
  window.addEventListener("academyReady",layout);
  function privacyChanged(){
    resetUnread();watchUnread();
    if(enabled&&!busy)sync();
  }
  window.addEventListener("muted113",()=>{connected=false;privacyChanged();});
  window.addEventListener("friendBlocked112",privacyChanged);
  window.addEventListener("pageshow",layout);
  document.addEventListener("visibilitychange",layout);
  window.addEventListener("identityChanged",()=>{
    clearTimeout(timer);generation++;busy=enabled=connected=opened=deferred=false;
    resetUnread();lastRead=lastUse=failures=0;
    drafts.clear();edits.clear();rejections.clear();room="global";language=preference();labelRoom();
    closeActions();pin.hidden=true;showManager(false);canPin=false; currentPin=null;
    input.value=notice.textContent="";
    outbox.clear();posting.clear();known.clear();burstUntil.clear();cards.clear();feed.replaceChildren();
    if(sheet.open)sheet.close();
    panel.hidden=show.hidden=true;home.classList.remove("withChat96");
  });
  input.oninput=()=>{
    edits.set(room,(edits.get(room)||0)+1);
    if(notice.textContent===rejections.get(room))notice.textContent="";
    rejections.delete(room);
    controls();
  };
  // Keep the software keyboard open for the next line on a pointer send.
  send.onpointerdown=e=>{if(document.activeElement===input&&e.button===0)e.preventDefault();};
  form.onsubmit=e=>{
    e.preventDefault();
    const body=input.value.trim();
    if(!body||busy||!connected||!active()||!navigator.onLine)return;
    enqueue({kind:"text",body});
    input.value="";
    controls();
    input.focus({preventScroll:true});
  };
}
