import {onDashboard} from "./bindings218.js";
import {signedIn} from "./account.js?v=220";
import {rpc} from "./gallery.js?v=123";
const el = (id) => (globalThis.academyViews ?? document).getElementById(id);
function node(tag, text, parent, click) {
  const n = document.createElement(tag);
  n.textContent = text;
  parent.append(n);
  if (click) {
    n.type = "button";
    n.onclick = click;
  }
  return n;
}
const labels = {
  suggestion: "Suggestion",
  bug: "Bug report",
  help: "Support",
  chat: "Chat report",
};
export function setupContact(request) {
  const call = (task, payload = {}) => request("contact", { task, ...payload });
  const box = el("chatBox"),
    log = el("chatLog"),
    draft = el("chatText"),
    compose = el("chatCompose"),
    send = compose.querySelector("button"),
    summary = el("chatSummary"),
    actions = el("chatActions");
  // Match-scoped only. Never persist a player's text or resend on a timer.
  const pendingLines = new Map();
  const quick = document.createElement("div");
  quick.hidden = true;
  quick.setAttribute("role", "group");
  quick.setAttribute("aria-label", "Quick match messages");
  compose.before(quick);
  const row = node("div", "", quick);
  row.style.cssText = "display:flex;flex-wrap:wrap;gap:6px;margin-block:8px";
  for (const [body, label] of [
    ["👍", "Thumbs up"], ["👏", "Applause"], ["🤝", "Handshake"], ["Good game", "Good game"],
  ]) {
    const button = node("button", body, row, () => {
      if (!signedIn() || room?.ended || view !== "open" || sending) return;
      const prior = [...pendingLines.values()].find(line => line.body === body);
      submit(prior || {body, raw:body, quick:true, nonce:crypto.randomUUID(), row:document.createElement("div")}, false);
    });
    button.setAttribute("aria-label", "Send " + label);
    button.title = label;
    button.style.cssText = "flex:1 0 auto;min-width:44px;min-height:44px;width:auto;padding:4px 10px;font-size:" + (body === label ? "14px" : "19px");
  }
  draft.enterKeyHint = "send";
  let room = null,
    timer,
    sequence = 0,
    view = "",
    seen = "",
    sending = false,
    restored = null,
    reading,
    readFailures=0;
  let edit=0, rejection="";
  draft.addEventListener("input",()=>{
    edit++;
    restored=null;
    if(rejection && el("chatError").textContent===rejection)el("chatError").textContent="";
    rejection="";
  });
  function busy(value) {
    sending=value;
    send.disabled=value;
    for (const button of row.children) button.disabled=value;
    for(const b of box.querySelectorAll("#chatActions button,#chatLog button"))b.disabled=value;
  }
  function forget(line) {
    pendingLines.delete(line.nonce);
    line.row.remove();
    if(restored===line) {
      if(draft.value===line.raw)draft.value="";
      restored=null;
    }
  }
  function clearLines() {
    for(const line of pendingLines.values())forget(line);
    restored=null;
  }
  function submit(line,fromDraft) {
    if(!room||room.ended||view!=="open"||sending)return;
    if(fromDraft){
      line.quick=false;
      line.raw=draft.value;
      line.edit=edit;
      draft.value="";
      restored=null;
      draft.focus({preventScroll:true});
    }
    pendingLines.set(line.nonce,line);
    line.row.replaceChildren();
    line.row.className="ownLine";
    node("small","You · Sending…",line.row);
    node("div",line.body,line.row);
    log.append(line.row);
    log.scrollTop=log.scrollHeight;
    rejection=el("chatError").textContent="";
    sync("send",{body:line.body,nonce:line.nonce});
  }
  function failed(line) {
    line.row.querySelector("small").textContent="You · Delivery unconfirmed";
    node("button","Retry",line.row,()=>submit(line,!line.quick&&draft.value.trim()===line.body));
    node("button","Dismiss",line.row,()=>forget(line));
    if(!line.quick&&!draft.value){
      draft.value=line.raw;
      restored=line;
    }
    log.scrollTop=log.scrollHeight;
  }
  const titles = {
    off: "Off",
    pending: "Invitation sent",
    invited: "Invitation received",
    open: "Connected",
    ended: "Game over",
    closed: "Closed",
    muted: "Muted",
    blocked: "Blocked",
  };
  let refreshAfterSend=false;
  function reset() {
    refreshAfterSend=false;
    sequence++;
    clearTimeout(timer);
    room = null;
    readFailures=0;
    reading?.abort();
    reading=null;
    busy(false);
    view = seen = "";
    clearLines();
    quick.hidden = true;
    box.hidden = true;
    box.open = false;
    draft.value = "";
    log.replaceChildren();
    actions.replaceChildren();
    el("chatCompose").hidden = true;
    el("chatError").textContent = "";
    el("chatInfo").textContent = "";
    summary.textContent = "Match chat · Off";
  }
  function draw(data) {
    const state = data.muted ? "muted" : data.blocked ? "blocked" :
      room.ended ? (["open","ended"].includes(data.state) ? "ended" : "closed") : data.state;
    if (!Object.hasOwn(titles, state)) throw Error("Chat unavailable");
    const active = state === "open" || state === "ended";
    if(active&&!Array.isArray(data.items))throw Error("Incomplete chat");
    if(state!=="open")clearLines();
    if (state !== view) {
      view = state;
      quick.hidden = state !== "open";
      actions.replaceChildren();
      el("chatCompose").hidden = state !== "open";
      el("chatInfo").textContent = {
        off: "Text only. Requesting or accepting confirms you’re 13 or older. Both players must agree.",
        pending: "Waiting for your opponent. You can withdraw the request.",
        invited:
          "Accepting confirms you’re 13 or older. Decline to keep chat off for this game.",
        open: "Sending confirms you’re 13 or older. Keep personal information private. Only the two players can send messages during this game.",
        ended: "Read only. You can still report a message for up to 24 hours.",
        muted: "You muted this player. Unmute to check whether chat is available.",
        blocked: "Player blocked. This chat is closed.",
        closed: data.id
          ? "Message reported. Chat is closed."
          : "Chat is closed for this game.",
      }[state];
      if (state === "off")
        node("button", "Request chat", actions, () => sync("ask"));
      if (state === "invited")
        node("button", "Accept chat", actions, () => sync("accept")).className =
          "primary";
      if (["off","invited","pending","open"].includes(state))
        node(
          "button",
          { off: "Keep off", pending: "Withdraw", invited: "Decline" }[state] ||
            "Close chat",
          actions,
          () => sync("close"),
        );
      if(room.opponent&&state!=="blocked"){
        if(state==="muted"||state==="open"||state==="invited"||state==="pending")
          node("button",state==="muted"?"Unmute":"Mute",actions,()=>privacy(state==="muted"?"unmute":"mute"));
        node("button","Block player",actions,()=>{
          if(confirm("Block this opponent? This closes chat and prevents future invitations."))
            privacy("block");
        });
      }
      if (!active) {
        draft.value = "";
        log.replaceChildren();
        seen = "";
      }
      summary.textContent = "Match chat · " + titles[state];
      box.classList.toggle("attention", state === "invited");
    }
    if (active) {
      // A timed-out send might have committed. Reconcile by the same nonce,
      // never by matching text, since players may repeat a message.
      for(const item of data.items){
        const line=item.mine&&pendingLines.get(item.nonce);
        if(line)forget(line);
      }
      const last = data.items.at(-1);
      const stamp = JSON.stringify(data.items);
      if (stamp !== seen) {
        seen = stamp;
        const nearEnd =
          log.scrollHeight - log.scrollTop - log.clientHeight < 40;
        log.replaceChildren();
        for (const item of data.items) {
          const row = node("div", "", log);
          row.className = item.mine ? "ownLine" : "theirLine";
          node(
            "small",
            (item.mine ? "You" : "Opponent") +
              " · " +
              new Date(item.sent).toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              }),
            row,
          );
          node("div", item.body, row);
          if (!item.mine)
            node("button", "Report", row, () => {
              if (
                confirm(
                  "Send this message to the academy admin for review and close this chat?",
                )
              )
                sync("report", { nonce: item.nonce });
            });
        }
        for(const line of pendingLines.values())log.append(line.row);
        if (!box.open && last && !last.mine && state === "open") {
          summary.textContent = "Match chat · New message";
          box.classList.add("attention");
        }
        if (nearEnd || last?.mine) log.scrollTop = log.scrollHeight;
      }
    }
  }
  // These actions are scoped to the server-supplied opponent, never a typed
  // handle. Invalidate the poll first so it cannot redisplay a muted message.
  async function privacy(action){
    if(!room?.opponent || sending || !signedIn())return;
    const ticket=++sequence,handle=room.opponent;
    clearTimeout(timer);
    reading?.abort();reading=null;
    busy(true);
    let refresh=false;
    try{
      if(action==="block"){
        const result=await request("social",{task:"block",name:handle});
        if(result?.error)throw Error();
        if(ticket!==sequence)return;
        draw({state:"closed",blocked:true});
      }else{
        const muted=action==="mute";
        const result=await rpc("academy_chat113",{op:"mute",payload:{handle,muted}});
        if(ticket!==sequence)return;
        if(result?.muted!==muted)throw Error();
        if(muted)draw({state:"closed",muted:true});
        else refresh=true;
      }
      el("chatError").textContent="";
    }catch{
      if(ticket!==sequence)return;
      el("chatError").textContent="Could not confirm this change. Try again.";
      if(view==="open")timer=setTimeout(()=>sync(),4000);
    }finally{
      if(ticket===sequence){
        busy(false);
        if(refresh)sync();
      }
    }
  }
  const polling=()=>!["closed","ended","muted","blocked"].includes(view);
  function chatDelay() {
    // The initial invitation can still arrive while chat is off. An open chat
    // or an invitation awaiting a reply should continue to refresh promptly.
    if(readFailures)return Math.min(30000,4000 * 2 ** Math.min(readFailures-1,3));
    if(view==="open" && box.open)return 1800;
    if(view==="pending")return 2500;
    return view==="off" && !box.open ? 20000 : 8500;
  }
  async function sync(action = "read", extra = {}) {
    if (!room || sending || !signedIn()) return;
    if (room.ended && !["read","report"].includes(action)) return;
    const writing = action !== "read";
    if(!writing&&(reading||document.hidden||!navigator.onLine))return;
    const ticket = ++sequence;
    clearTimeout(timer);
    if(writing){
      reading?.abort();
      reading=null;
      busy(true);
    }else reading=new AbortController();
    const line=action==="send"&&pendingLines.get(extra.nonce);
    try {
      const age=["ask","accept","send"].includes(action)?{topic:"age13_265"}:{};
      const data = await request("contact",{task:"chat_"+action,id:room.id,...extra,...age},reading||undefined);
      if (ticket !== sequence) return;
      draw(data);
      readFailures=0;
      if(line)forget(line);
      if (
        writing ||
        el("chatError").textContent === "Chat temporarily unavailable."
      )
        el("chatError").textContent = "";
    } catch (e) {
      if(ticket===sequence&&!writing)readFailures++;
      if(ticket===sequence&&line&&pendingLines.has(line.nonce)){
        if(e?.message==="Invalid message" || e?.message==="Please try again later"){
          forget(line);
          if(!line.quick&&edit===line.edit&&!draft.value)draft.value=line.raw;
          el("chatError").textContent=rejection=e.message==="Invalid message"
            ?"Message blocked for safety. Please rephrase it."
            :"Please wait a moment before sending again.";
        }else failed(line);
      }
      else if (ticket === sequence)
        el("chatError").textContent = writing
          ? "Could not confirm that action. Check your connection and try again."
          : "Chat temporarily unavailable.";
    } finally {
      if (ticket === sequence) {
        reading=null;
        if(writing)busy(false);
        if(writing && refreshAfterSend){
          refreshAfterSend=false;
          if(room && !room.ended && polling())sync();
        }else if (room && !room.ended && polling() && !document.hidden && navigator.onLine){
          const delay=chatDelay();
          timer=setTimeout(()=>sync(),delay+Math.floor(Math.random()*delay*.1));
        }
      }
    }
  }
  function setMatch(game, recover=false) {
    if (!game?.id || !signedIn() || !["w","b"].includes(game.side) || game.waiting || game.result === "cancelled") {
      if (room) reset();
      return;
    }
    if (room?.id === game.id && room.ended === !!game.result) {
      if(recover && !room.ended && polling()){
        if(sending)refreshAfterSend=true;
        else {
          if(reading){sequence++;reading.abort();reading=null;}
          sync();
        }
      }
      return;
    }
    const same = room?.id === game.id;
    if (!same) reset();
    if (game.result && !same) return;
    room = { id: game.id, ended: !!game.result, opponent: game.side==="w"?game.black:game.white };
    box.hidden = false;
    if (room.ended) {
      refreshAfterSend=false;
      sequence++;
      reading?.abort();
      reading=null;
      clearLines();
      quick.hidden = true;
      busy(false);
      draft.value="";
      el("chatCompose").hidden = true;
    }
    sync();
  }
  box.ontoggle = () => {
    if (!box.open || !room) return;
    if (view === "open") {
      summary.textContent = "Match chat · Connected";
      box.classList.remove("attention");
    }
    log.scrollTop = log.scrollHeight;
    if (polling()) sync();
  };
  compose.onsubmit = (e) => {
    e.preventDefault();
    const body = draft.value.trim();
    if (!body || view !== "open" || sending) return;
    const prior=[...pendingLines.values()].find(line=>line.body===body);
    submit(prior||{body,nonce:crypto.randomUUID(),row:document.createElement("div")},true);
  };
  function refreshChat(){
    if(document.hidden || !navigator.onLine){
      clearTimeout(timer);
      // A delayed read must not block a fresh foreground read. Never cancel a send.
      if(reading){sequence++;reading.abort();reading=null;}
    }else if(room && polling())sync();
  }
  document.addEventListener("visibilitychange",refreshChat);
  window.addEventListener("online",refreshChat);
  window.addEventListener("offline",refreshChat);
  let owner = 0,
    pending = null;
  const my = el("myTickets"),

    feedback = el("feedbackText");
  let mineRequest = 0,
    adminRequest = 0;
  let filter,count,notice,refreshInbox,inbox,more,tabs;
  let scope="open", rows=[], resolving=false;
  const drafts=new Map();
  function selectFeedback(value) {
    scope=value;
    for(const tab of tabs){
      const active=tab.dataset.feedback===scope;
      tab.tabIndex=active?0:-1;
      tab.setAttribute("aria-selected",String(active));
      if(active)inbox.parentElement.setAttribute("aria-label",tab.textContent);
    }
  }
  function filterInbox() {
    if (!filter) return;
    const q=filter.value.trim().toLowerCase();
    const tickets=inbox.querySelectorAll(".ticket116");
    let shown=0;
    for(const ticket of tickets) {
      const match=ticket.dataset.id.includes(q)||ticket.querySelector("summary").textContent.toLowerCase().includes(q)
        ||ticket.querySelector(".message116").textContent.toLowerCase().includes(q);
      ticket.hidden=!match;
      if(match)shown++;
    }
    filter.parentElement.hidden=!tickets.length;
    count.textContent=q ? shown+" of "+tickets.length : tickets.length+" loaded";
    inbox.classList.toggle("noMatch116",!!tickets.length&&!shown);
  }

  function clearInbox() {
    adminRequest++;
    drafts.clear();
    rows=[];
    resolving=false;
    if(!inbox)return;
    selectFeedback("open");
    more.hidden=true;
    inbox.replaceChildren();
    if(filter)filter.value="";
    if(notice)notice.textContent="";
    refreshInbox.disabled=false;
    filterInbox();
    inbox.closest("#ticketPanel").open=false;
  }
  function renderTickets(items, admin) {
    if(!Array.isArray(items) || items.some(t=>typeof t?.id!=="string" || typeof t.body!=="string"))
      throw Error("Incomplete ticket list");
    const root = admin ? inbox : my;
    // Preserve expanded rows on refresh. Drafts are cleared on session exit.
    const previous=new Map();
    if(admin)for(const item of root.querySelectorAll(".ticket116")){
      previous.set(item.dataset.id,{open:item.open});
    }
    root.replaceChildren();
    if (!items.length) {
      root.textContent = admin ? ({open:"No open tickets.",resolved:"No resolved tickets.",all:"No feedback yet."})[scope] : "No requests yet.";
      if(admin)filterInbox();
      return;
    }
    for (const t of items) {
      const topic=labels[t.topic]||"Support", id=t.id.slice(0,8), date=new Date(t.created);
      if(!admin){
        const row=node("article","",root);
        node("strong",topic+" · "+id,row);
        node("small",date.toLocaleDateString()+" · "+(t.resolved?"Resolved":"Open"),row);
        node("p",t.body,row);
        if(t.reply)node("p","Academy reply · "+t.reply,row);
        continue;
      }
      const last=previous.get(t.id);
      const ticket=node("details","",root);
      ticket.className="ticket116";
      ticket.dataset.id=t.id;
      ticket.open=!!last?.open;
      const top=node("summary","",ticket);
      const title=node("span","",top);
      node("strong",topic+(t.resolved?" · Resolved":" · Open"),title);
      const stamp=node("time",date.toLocaleDateString(undefined,{month:"short",day:"numeric"}),title);
      stamp.title=date.toLocaleString();
      node("span",t.body.slice(0,160),top).className="preview116";
      const row=node("article","",ticket);
      node("small","Ticket "+id+" · "+date.toLocaleString(),row);
      if(t.game)node("small","Match "+t.game+" · "+(t.reported_white?"White":"Black"),row);
      node("p",t.body,row).className="message116";
      if(t.reply)node("p","Academy reply · "+t.reply,row);
      if(t.resolved){
        drafts.delete(t.id);
        node("small","Resolved "+new Date(t.resolved).toLocaleString(),row);
        continue;
      }
      const answer=node("textarea","",row);
      answer.maxLength=1000;
      answer.value=drafts.get(t.id)||"";
      answer.placeholder="Optional reply shown to the sender";
      answer.setAttribute("aria-label","Reply to "+id);
      const error=node("small","",row);
      error.setAttribute("role","alert");
      const resolve=node("button","Resolve ticket",row,async()=>{
        const request=adminRequest;
        if(refreshInbox.disabled || resolve.disabled)return;
        resolving=resolve.disabled=answer.disabled=refreshInbox.disabled=true;
        error.textContent="";
        try {
          await call("resolve",{id:t.id,body:answer.value.trim()});
          if(request!==adminRequest)return;
          drafts.delete(t.id);
          resolving=false;
          ticket.remove();
          window.dispatchEvent(new Event('queueUpdate117'));
          await load(true);
        } catch {
          if(request===adminRequest)error.textContent="Could not resolve. Refresh and retry.";
        } finally {
          if(request===adminRequest)resolving=resolve.disabled=answer.disabled=refreshInbox.disabled=false;
        }
      });
      answer.oninput=()=>{
        if(answer.value)drafts.set(t.id,answer.value);
        else drafts.delete(t.id);
        resolve.textContent=answer.value.trim()?"Send reply & resolve":"Resolve ticket";
        ticket.classList.toggle("draft116",!!answer.value.trim());
      };
      answer.oninput();
    }
    if(admin)filterInbox();
  }
  async function load(admin = false, append = false) {
    if(admin && resolving)return;
    const ticket = admin ? ++adminRequest : ++mineRequest;
    const current = () => ticket === (admin ? adminRequest : mineRequest);
    const root = admin ? inbox : my;
    const status = admin && notice ? notice : root;
    if(admin)more.disabled=refreshInbox.disabled=true;
    status.textContent="Loading…";
    try {
      const data = admin
        ? await call("inbox",{topic:scope,...(append?{id:rows.at(-1).id}:{})})
        : await call("my_tickets");
      if (current()) {
        status.textContent="";
        if(admin){
          if(typeof data.more!=="boolean")throw Error("History unavailable");
          const next=append?rows.concat(data.items):data.items;
          renderTickets(next,true);
          rows=next;
          more.hidden=!data.more;
        }else renderTickets(data.items,false);
      }
    } catch {
      if (current()) status.textContent="Requests unavailable. Please refresh.";
    } finally {
      if(admin&&current())more.disabled=refreshInbox.disabled=false;
    }
  }
  el("feedbackForm").onsubmit = async (e) => {
    e.preventDefault();
    const button = el("submitFeedback"),
      body = feedback.value.trim(),
      topic = el("feedbackType").value,
      note = el("feedbackStatus");
    if (body.length < 5) {
      note.textContent = "Add a little more detail first.";
      return;
    }
    if (button.disabled) return;
    if (body !== pending?.body || topic !== pending.topic)
      pending = { body, topic, nonce: crypto.randomUUID() };
    const ticket = owner;
    button.disabled = true;
    note.textContent = "Sending…";
    try {
      const data = await call("submit", pending);
      if (ticket !== owner) return;
      note.textContent =
        "Received · Ticket " +
        data.id.slice(0, 8) +
        ". Check My requests for replies.";
      if (feedback.value.trim() === body) feedback.value = "";
      pending = null;
      load();
    } catch {
      if (ticket === owner)
        note.textContent = "Could not confirm receipt. Please retry later.";
    } finally {
      if (ticket === owner) button.disabled = false;
    }
  };
  el("refreshTickets").onclick = () => load();
  onDashboard(panel=>{
    inbox=el("ticketInbox");
    filter=el("searchTickets116");
    count=el("ticketCount116");
    notice=el("ticketNotice116");
    refreshInbox=el("refreshInbox");
    more=el("moreTickets");
    more.onclick=()=>load(true,true);
    tabs=[...panel.querySelectorAll("[data-feedback]")];
    tabs.forEach((tab,i)=>{
      tab.onclick=()=>{
        if(resolving || tab.dataset.feedback===scope)return;
        selectFeedback(tab.dataset.feedback);
        rows=[];
        inbox.replaceChildren();
        more.hidden=true;
        filter.value="";
        filterInbox();
        load(true);
      };
      tab.onkeydown=e=>{
        const n=tabs.length;
        const next={Home:0,End:n-1,ArrowRight:(i+1)%n,ArrowLeft:(i+n-1)%n}[e.key];
        if(!Number.isInteger(next)||resolving)return;
        e.preventDefault();
        tabs[next].focus();
        tabs[next].click();
      };
    });
    filter.oninput=filterInbox;
    refreshInbox.onclick=()=>load(true);
    const tickets=el("ticketPanel");
    tickets.ontoggle=()=>{
      if(tickets.open && panel.isConnected && !panel.hidden)load(true);
    };
    panel.addEventListener("clearDashboard",clearInbox);
  });
  window.addEventListener("visit", ({ detail }) => {
    if (detail !== "online") reset();
    if (detail === "support") load();
    if (detail !== "account") {
      clearInbox();
    }
  });
  window.addEventListener("identityChanged", () => {
    reset();
    owner++;
    clearInbox();
    mineRequest++;
    pending = null;
    my.replaceChildren();
    feedback.value = "";
    el("feedbackStatus").textContent = "";
    el("submitFeedback").disabled = false;
    if (!el("support").classList.contains("hidden")) load();
  });
  return setMatch;
}
