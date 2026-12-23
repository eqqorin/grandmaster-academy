import {request} from "./online.js?v=125";
const el = (id) => document.getElementById(id);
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
export function inboxView(signal) {
  const call = (task, payload = {}) => request("contact", { task, ...payload });
  const inbox = el("ticketInbox");
  let adminRequest = 0;
  const filter=el("searchTickets116"), count=el("ticketCount116"), notice=el("ticketNotice116");
  const refreshInbox=el("refreshInbox");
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
    count.textContent=q ? shown+" of "+tickets.length : tickets.length+" open";
    inbox.classList.toggle("noMatch116",!!tickets.length&&!shown);
  }
  if(filter)filter.oninput=filterInbox;
  signal.addEventListener("abort",()=>{adminRequest++;});
  function renderTickets(items) {
    if(!Array.isArray(items) || items.some(t=>typeof t?.id!=="string" || typeof t.body!=="string"))
      throw Error("Incomplete ticket list");
    const root = inbox;
    // Keep drafts only for tickets still on screen in this admin session.
    const previous=new Map();
    for(const item of root.querySelectorAll(".ticket116")){
      previous.set(item.dataset.id,{open:item.open,body:item.querySelector("textarea").value});
    }
    root.replaceChildren();
    if (!items.length) {
      root.textContent = "No open tickets.";
      filterInbox();
      return;
    }
    for (const t of items) {
      const topic=labels[t.topic]||"Support", id=t.id.slice(0,8), date=new Date(t.created);
      const last=previous.get(t.id);
      const ticket=node("details","",root);
      ticket.className="ticket116";
      ticket.dataset.id=t.id;
      ticket.open=!!last?.open;
      const top=node("summary","",ticket);
      const title=node("span","",top);
      node("strong",topic,title);
      const stamp=node("time",date.toLocaleDateString(undefined,{month:"short",day:"numeric"}),title);
      stamp.title=date.toLocaleString();
      node("span",t.body.slice(0,160),top).className="preview116";
      const row=node("article","",ticket);
      node("small","Ticket "+id+" · "+date.toLocaleString(),row);
      if(t.game)node("small","Match "+t.game+" · "+(t.reported_white?"White":"Black"),row);
      node("p",t.body,row).className="message116";
      if(t.reply)node("p","Academy reply · "+t.reply,row);
      const answer=node("textarea","",row);
      answer.maxLength=1000;
      answer.value=last?.body||"";
      answer.placeholder="Optional reply shown to the sender";
      answer.setAttribute("aria-label","Reply to "+id);
      const error=node("small","",row);
      error.setAttribute("role","alert");
      const resolve=node("button","Resolve ticket",row,async()=>{
        const request=adminRequest;
        if(refreshInbox.disabled || resolve.disabled)return;
        resolve.disabled=answer.disabled=refreshInbox.disabled=true;
        error.textContent="";
        try {
          await call("resolve",{id:t.id,body:answer.value.trim()});
          if(request!==adminRequest)return;
          ticket.remove();
          window.dispatchEvent(new Event('queueUpdate117'));
          filterInbox();
          if(!inbox.children.length)await load();
        } catch {
          if(request===adminRequest)error.textContent="Could not resolve. Refresh and retry.";
        } finally {
          if(request===adminRequest)resolve.disabled=answer.disabled=refreshInbox.disabled=false;
        }
      });
      answer.oninput=()=>{
        resolve.textContent=answer.value.trim()?"Send reply & resolve":"Resolve ticket";
        ticket.classList.toggle("draft116",!!answer.value.trim());
      };
      answer.oninput();
    }
    filterInbox();
  }
  async function load() {
    if(signal.aborted)return;
    const ticket = ++adminRequest;
    refreshInbox.disabled=true;
    notice.textContent="Loading…";
    try {
      const data = await call("inbox");
      if(ticket!==adminRequest)return;
      notice.textContent="";
      renderTickets(data.items);
    } catch {
      if(ticket===adminRequest){
        inbox.replaceChildren();
        notice.textContent="Requests unavailable. Please refresh.";
      }
    } finally {
      if(ticket===adminRequest)refreshInbox.disabled=false;
    }
  }
  refreshInbox.onclick=load;
  const panel=el("ticketPanel");
  panel.ontoggle=()=>{if(panel.open)load();};
}
