import {panel,node,button,counter} from "./beta-account100.js?v=123";
import {admin104} from "./staff-payment.js?v=216";
const el=id=>document.getElementById(id);
function review(data, send) {
  const {state, entries, pending} = data;
  const list = node("div", "", "betaEntries100");
  const tools = node("div", "", "betaActions100");
  tools.append(button("Refresh applications", "admin", () => send()));
  if (state !== "full") {
    const open = state === "open";
    const label = open ? "Pause applications" : "Open applications";
    tools.append(button(label, open ? "pause" : "open", () => {
      if (window.confirm(open ? "Pause new applications? Existing applications will stay on file." :
        "Open beta applications for eligible new players? You will review each application manually."))
        send(open ? "pause" : "open");
    }));
  }
  const shown = entries.filter(e => e.status === "pending").length;
  list.append(node("p", ({open:"Open",closed:"Closed",full:"Full"})[state] + " · " +
    pending + " pending" + (shown < pending ? " · Showing " + shown : "")), tools);
  for (const entry of entries) {
    const row = node("article");
    const name = entry.handle || "Player";
    const time = new Date(entry.submitted);
    const decision = entry.status === "accepted" ? "Approved" : "Pending";
    row.append(node("strong", name), node("small", [decision, entry.device, entry.level,
      Number.isFinite(+time) ? time.toLocaleString() : ""].filter(Boolean).join(" · ")),
      node("p", entry.reason));
    if (entry.status === "pending" && state === "open") {
      const actions = node("div", "", "betaActions100");
      for (const [op, label] of [["accept","Approve"],["decline","Decline"]]) {
        actions.append(button(label, op, () => {
          const last = op === "accept" && data.remaining === 1;
          if (window.confirm(label + " " + name + "?" +
            (op === "accept" && data.paidTest ? " Reserve $5 for completing this playtest." : "") +
            (last ? " This fills the last spot and closes applications." : ""))) send(op, {id:entry.id});
        }, op === "accept"));
      }
      row.append(actions);
    }
    if (entry.status === "accepted" && data.paidTest) admin104(row,entry,send);
    list.append(row);
  }
  return list;
}

function queueSummary(data) {
  const count=el("pending116"), hint=el("betaHint116");
  if(!count || !hint)return;
  count.hidden=!data?.pending;
  count.textContent=data?.pending || "";
  count.setAttribute("aria-label", (data?.pending || 0)+" pending applications");
  hint.textContent=data ? data.pending+" pending · "+data.accepted+"/"+data.capacity+" spots filled" : "Review applications";
}
function renderQueue(data,info,content,load,reconcile){
      if (!Array.isArray(data.entries) || !Number.isInteger(data.pending)) throw Error();
      info.textContent = "";
      if (data.paidTest) {
        const paid = data.paidCount ?? data.entries.filter(e => e.test?.stage === "paid").length;
        info.textContent = "$" + data.accepted*5 + " reserved or paid · $" + paid*5 +
          " recorded paid · $" + data.remaining*5 + " available before fees";
      }
      queueSummary(data);
      content.replaceChildren(counter(data), review(data, load));
  if(!reconcile)return;
  const entry=data.entries.find(item=>item.id===reconcile.id);
      if (reconcile.op === "record_paid" && entry?.test?.stage === "sending")
        info.textContent = "Receipt not recorded. Check the transaction ID in PayPal. Do not send another payment.";
      if (reconcile.op === "begin_payout" && entry?.test?.stage === "ready")
        info.textContent = "Payout unavailable. Check the verified email before proceeding.";
      if (reconcile.op === "approve_reward" && entry?.test?.stage === "review")
        info.textContent = "Reward approval was not saved. Review the entry and try again.";
}
export function applications(signal){
  const admin=el("adminPanel");
  const queue=panel({admin,renderQueue,queueSummary});
  signal.addEventListener("abort",queue.clear);
  admin.addEventListener("toggle",queue.refresh,{signal});
  el("adminRefresh").addEventListener("click",queue.refresh,{signal});
}
