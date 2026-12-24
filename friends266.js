// Only the current account's mutual-friend service can read or write a thread.
// Message bodies stay in the open dialog. Background reads fetch counts only.
import {rpc} from "./gallery.js?v=123";
import {signedIn} from "./account.js?v=220";
const el=(parent,tag,copy,cls)=>{
  const node=document.createElement(tag);
  if(cls)node.className=cls;
  if(copy)node.textContent=copy;
  parent.append(node);
  return node;
};
const makeButton=(parent,name,onClick,cls)=>{
  const b=el(parent,"button",name,cls);
  b.type="button";b.onclick=onClick;
  return b;
};
const compact=n=>n>99?"99+":String(n);
function unread(node,n){
  if(!node)return;
  if(n>0){
    node.dataset.unread=compact(n);
    node.setAttribute("aria-description",n+" unread "+(n===1?"message":"messages"));
  }else{
    delete node.dataset.unread;
    node.removeAttribute("aria-description");
  }
}
const notices={
  slow:"Please wait a moment before trying again.",
  invalid:"Use 1–280 characters of plain text.",
  blocked:"Message blocked for safety. Leave out contact information and unsafe language.",
  unavailable:"This conversation is unavailable. You must both follow each other to message."
};
export function friendMessages266({block,refreshFriends,onCounts}){
  const owner=window.academyLocalProfile;
  const active=()=>!!owner&&owner!=="guest"&&window.academyLocalProfile===owner&&signedIn()&&!window.inMatch;
  const visible=()=>active()&&!document.hidden&&navigator.onLine;
  const api=async(op,args={})=>{
    if(!active())throw Error();
    const result=await rpc("academy_friends266",{op,args:{...args,owner}});
    if(!active()||!result||typeof result!=="object")throw Error();
    return result;
  };
  let peers=new Map(),generation=0,timer,session,total=0;
  const paint=()=>{
    unread(document.getElementById("friendsTab266"),total);
    onCounts?.(peers);
    for(const b of document.querySelectorAll("#circle button[data-dm266]")){
      const item=peers.get(b.dataset.dm266);
      unread(b,item?.unread);
      b.title=item?.muted?"Muted · Open to unmute":"Message "+b.dataset.dm266;
    }
  };
  const schedule=()=>{
    clearTimeout(timer);
    if(visible()&&!session)timer=setTimeout(read,window.academyViews?.current==="circle"?24000:90000);
  };
  async function read(){
    clearTimeout(timer);
    if(!visible()||session)return;
    const id=++generation;
    try{
      const response=await api("read");
      if(id!==generation||!Array.isArray(response.items)||!Number.isInteger(response.unread))return;
      peers=new Map(response.items.map(p=>[p.handle,p]));
      total=response.unread;paint();
    }catch{/* Keep the previous badge on a transient outage. */}
    finally{if(id===generation)schedule()}
  }
  function open(handle,trigger){
    if(!active()||session)return;
    ++generation;clearTimeout(timer);
    const modal=el(document.body,"dialog",null,"private266");
    modal.id="thread266";
    modal.setAttribute("aria-labelledby","with266");
    const s=session={modal,muted:!!peers.get(handle)?.muted,version:0,busy:false};
    const valid=()=>s===session&&active()&&modal.open;
    const header=el(modal,"header");
    const title=el(header,"div");
    el(title,"small","PRIVATE MESSAGES");
    el(title,"h2",handle).id="with266";
    const close=makeButton(header,"×",()=>modal.close(),"close266");
    close.setAttribute("aria-label","Close conversation");
    const tools=el(modal,"div",null,"privacy266");
    const mute=makeButton(tools,s.muted?"Unmute":"Mute",()=>execute("mute",{muted:!s.muted}));
    const stop=makeButton(tools,"Block",async()=>{
      if(!valid()||!visible()||s.busy||!confirm("Block "+handle+"? This ends the friendship and clears shared messages and puzzle invitations for both players."))return;
      const token=++s.version;
      s.busy=true;clearTimeout(s.poll);controls();
      try{
        await block(handle);
        if(valid()&&s.version===token){modal.close();refreshFriends()}
      }catch{
        if(valid()&&s.version===token){
          s.busy=false;conceal("Couldn't confirm the block. Try again.");controls();poll();
        }
      }
    });
    const feed=el(modal,"div",null,"feed266");
    feed.setAttribute("role","log");feed.tabIndex=0;
    feed.setAttribute("aria-label","Messages with "+handle);
    const note=el(modal,"div","Loading messages…","status266");
    note.setAttribute("role","status");
    const form=el(modal,"form");
    const input=el(form,"textarea");
    input.rows=2;input.maxLength=280;input.placeholder="Message "+handle;
    input.autocomplete="off";input.setAttribute("aria-label",input.placeholder);
    input.setAttribute("aria-describedby","safety266");
    const send=el(form,"button","Send","primary");
    send.type="submit";
    const hint=el(modal,"small","Sending confirms you’re 13 or older. Keep contact details private. Unfollowing clears messages for both players.","hint266");
    hint.id="safety266";
    const keyboard=window.visualViewport;
    const size=()=>{
      if(!valid()||!keyboard)return;
      modal.style.setProperty("--available266",Math.floor(keyboard.height)+"px");
      modal.style.setProperty("--offset266",Math.max(0,keyboard.offsetTop)+"px");
    };
    function dispose(){
      clearTimeout(s.poll);
      keyboard?.removeEventListener("resize",size);
      keyboard?.removeEventListener("scroll",size);
      modal.replaceChildren();modal.remove();
      if(session!==s)return;
      session=null;
      if(trigger.isConnected&&!window.inMatch)trigger.focus({preventScroll:true});
      if(active())read();
    }
    modal.onclose=dispose;
    function controls(){
      mute.textContent=s.muted?"Unmute":"Mute";
      stop.disabled=s.busy||!visible();
      mute.disabled=stop.disabled||(!s.ready&&!s.muted);
      input.disabled=!s.ready||s.busy||s.muted||!visible();
      send.disabled=input.disabled||!input.value.trim();
      form.hidden=!s.ready||s.muted||!!s.unavailable;
      for(const b of feed.querySelectorAll("button"))b.disabled=s.busy;
    }
    function draw(items,scroll){
      const key=items.map(m=>m.id).join("|");
      if(s.key===key)return;
      const bottom=scroll||s.key===undefined||feed.scrollHeight-feed.scrollTop-feed.clientHeight<58;
      const offset=feed.scrollTop;
      s.key=key;feed.replaceChildren();
      if(!items.length)el(feed,"p","Start a conversation with "+handle+".");
      if(items.length===60)el(feed,"small","Showing the latest 60 messages.");
      for(const item of items){
        const row=el(feed,"article",null,item.mine?"mine266":"theirs266");
        const body=el(row,"p",item.body);body.dir="auto";
        const foot=el(row,"footer");
        const date=new Date(item.sent);
        const stamp=Number.isNaN(date.getTime())?"":date.toLocaleString(undefined,{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
        el(foot,"small",(item.mine?"You":handle)+(stamp?" · "+stamp:""));
        if(!item.mine){
          const report=makeButton(foot,"Report",()=>{
            if(valid()&&!s.busy&&confirm("Send this message to Academy support for review?"))execute("report",{id:item.id});
          });
          report.setAttribute("aria-label","Report message");
        }
      }
      feed.scrollTop=bottom?feed.scrollHeight:offset;
    }
    function poll(){
      clearTimeout(s.poll);
      if(valid()&&visible()&&!s.busy&&!s.muted&&!s.unavailable)
        s.poll=setTimeout(()=>execute("thread",{},true),window.academyEco?15000:6500);
    }
    function conceal(copy){
      s.ready=false;s.key=undefined;
      feed.replaceChildren();note.textContent=copy;
    }
    // Keep the draft and retry nonce only in this dialog. Late replies,
    // including writes with an unknown outcome, must not repaint the feed.
    s.pause=()=>{
      ++s.version;clearTimeout(s.poll);s.busy=false;
      conceal(navigator.onLine?"Checking conversation access.":"Offline. Messages will refresh when you reconnect.");
      controls();
    };
    async function execute(op,extra={},background=false){
      if(!valid()||s.busy)return;
      if(!visible())return s.pause();
      clearTimeout(s.poll);
      const token=++s.version;
      if(!background){s.busy=true;controls()}
      const current=()=>session===s&&modal.open&&s.version===token;
      let focus=false,reload=false;
      try{
        if(op==="send")s.unconfirmed=true;
        const result=await api(op,{handle,...extra});
        if(!current())return;
        if(!visible())return s.pause();
        if(result.error){
          const copy=notices[result.error]||"Try again in a moment.";
          if(result.error==="unavailable"){
            // A thread may open before the first badge refresh learns our
            // mute state. Only the caller's own mute is disclosed.
            conceal(copy);controls();
            const roster=await api("read");
            if(!current())return;
            if(!visible())return s.pause();
            if(!Array.isArray(roster.items))throw Error();
            s.muted=roster.items.some(p=>p.handle===handle&&p.muted===true);
            s.unavailable=!s.muted;
            const peer=peers.get(handle);if(peer)peer.muted=s.muted;
            if(s.muted)conceal("Muted. Unmute to reopen this conversation.");
          }else if(op==="thread"){
            conceal(copy);
          }else note.textContent=copy;
          if(op==="send")s.unconfirmed=false;
          return;
        }
        if(op==="mute"){
          if(result.muted!==extra.muted)throw Error();
          s.muted=result.muted;
          const peer=peers.get(handle);if(peer)peer.muted=s.muted;
          conceal(s.muted?"Muted. You won’t exchange messages until you unmute.":"Reopening conversation…");
          reload=!s.muted;
          return;
        }
        if(result.handle!==handle||!Array.isArray(result.items))throw Error();
        const refreshed=!s.ready;
        s.ready=true;s.muted=false;s.unavailable=false;
        if(op==="send"){
          input.value="";s.pending=null;s.unconfirmed=false;focus=true;
        }
        if(!background||refreshed)note.textContent=op==="report"?"Reported to Academy support.":
          s.unconfirmed?"Delivery unconfirmed. Retry unchanged to avoid a duplicate.":"";
        draw(result.items,op==="send");
        const peer=peers.get(handle);
        if(peer)peer.muted=false;
        if(peer?.unread){total=Math.max(0,total-peer.unread);peer.unread=0;paint()}
      }catch{
        if(!current())return;
        conceal(op==="send"?"Delivery unconfirmed. Retry unchanged to avoid a duplicate.":
          op==="thread"?"Can't refresh messages. Reconnecting.":"Couldn't confirm that change. Please retry.");
      }finally{
        if(current()){
          s.busy=false;controls();poll();
          if(focus)input.focus({preventScroll:true});
          if(reload)execute("thread");
        }
      }
    }
    s.resume=()=>{
      if(!valid()||!visible()||s.busy)return;
      s.muted=false;s.unavailable=false;
      execute("thread");
    };
    input.oninput=controls;
    input.onkeydown=e=>{
      if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing&&matchMedia("(pointer:fine)").matches){
        e.preventDefault();if(!send.disabled)form.requestSubmit();
      }
    };
    form.onsubmit=e=>{
      e.preventDefault();
      const body=input.value.trim();
      if(send.disabled||!body||body.length>280)return;
      if(s.pending?.body!==body)s.pending={body,nonce:crypto.randomUUID(),topic:"age13_266"};
      execute("send",s.pending);
    };
    modal.showModal();
    keyboard?.addEventListener("resize",size);keyboard?.addEventListener("scroll",size);
    size();controls();
    if(visible())s.resume();else s.pause();
  }
  function attach(root,handle){
    const b=makeButton(root,"Message",()=>open(handle,b),"write266");
    b.dataset.dm266=handle;b.setAttribute("aria-label","Message "+handle);
    b.setAttribute("aria-haspopup","dialog");unread(b,peers.get(handle)?.unread);
    return b;
  }
  function suspend(){
    ++generation;clearTimeout(timer);
    session?.modal.close();
    peers.clear();total=0;paint();
  }
  function foreground(){
    if(!visible()){++generation;clearTimeout(timer);session?.pause();return}
    if(session)session.resume();else read();
  }
  document.addEventListener("visibilitychange",foreground);
  for(const event of ["academyReady","online","offline","pageshow"])window.addEventListener(event,foreground);
  for(const event of ["liveStart","identityChanged","pagehide"])window.addEventListener(event,suspend);
  window.addEventListener("visit",e=>{
    if(e.detail!=="circle")session?.modal.close();
    if(e.detail==="circle")read();else schedule();
  });
  return {attach,read};
}
