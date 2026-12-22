import { access, signedIn } from "./account.js?v=122";
import { project, publishable } from "./config.js?v=warm1";
import { terms104, member104, admin104 } from "./playtest104.js?v=105";

const el = id => document.getElementById(id);
const admin = el("adminPanel"), sync = el("sync");
const statuses = {
  pending: "Application received. An administrator will review it. Check back here for a decision.",
  accepted: "Your application was accepted. You have a spot in the beta.",
  declined: "Your application was declined for this test.",
  not_selected: "All spots have been filled. You weren’t selected for this test."
};
function node(tag, text, cls) {
  const item = document.createElement(tag);
  if (text) item.textContent = text;
  if (cls) item.className = cls;
  return item;
}
function button(text, op, run, primary = false) {
  const b = node("button", text, primary ? "primary" : "");
  b.type = "button";
  b.dataset.op = op;
  b.onclick = run;
  return b;
}
function counter(data) {
  const {capacity, accepted, remaining} = data;
  const box = node("div", "", "betaCount100");
  const bar = node("progress");
  bar.max = capacity;
  bar.value = accepted;
  bar.setAttribute("aria-label", "Approved testers");
  box.append(node("strong", remaining === 0 ? "All spots filled" :
    remaining + (remaining === 1 ? " spot left" : " spots left")),
    node("span", accepted + " of " + capacity + " approved"), bar);
  return box;
}

function application(send, paidTest) {
  const form = node("form");
  form.id = "betaApply100";
  form.autocomplete = "off";
  form.innerHTML = `
    <div class="betaFields100">
      <label>Device<select name="device" required>
        <option value="">Select a device</option>
        <option>iPhone</option><option>Android</option><option>Windows</option><option>Mac</option><option>Other</option>
      </select></label>
      <label>Chess level<select name="level" required>
        <option value="">Select a level</option>
        <option>Beginner</option><option>Intermediate</option><option>Advanced</option>
      </select></label>
    </div>
    <label>What would you like to test?
      <textarea name="reason" rows="3" minlength="10" maxlength="300" required
        aria-describedby="betaPrivacy100" placeholder="Describe a feature in 10 to 300 characters"></textarea>
    </label>
    <small id="betaPrivacy100">Your free Academy account is permanent, even if you aren’t selected. Only Academy admins can review your application. Leave out contact and payment details. Applying does not reserve a spot.</small>
    <button type="submit" class="primary">Submit application</button>`;
  form.append(button("Skip for now", "skip", () => window.page("home")));
  if (paidTest) terms104(form);
  const reason = form.elements.reason;
  reason.oninput = () => reason.setCustomValidity("");
  form.onsubmit = event => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    values.reason = values.reason.trim().replace(/\s+/g," ");
    if ([...values.reason].length < 10) {
      reason.setCustomValidity("Please write at least 10 characters, excluding surrounding spaces.");
      return reason.reportValidity();
    }
    if (window.confirm("Submit your beta application for manual review?")) send("apply", values);
  };
  return form;
}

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

const canApply = data => data.state === "open" && data.eligible === true && data.status === null;
let openingApplication = false;

// Ignore late responses after a navigation, sign-out or account change.
function queueSummary(data) {
  const count=el("pending116"), hint=el("betaHint116");
  if(!count || !hint)return;
  count.hidden=!data?.pending;
  count.textContent=data?.pending || "";
  count.setAttribute("aria-label", (data?.pending || 0)+" pending applications");
  hint.textContent=data ? data.pending+" pending · "+data.accepted+"/"+data.capacity+" spots filled" : "Review applications";
}
function panel(isAdmin) {
  const read = isAdmin ? "admin" : "mine";
  const root = node("section", "", "betaAccount100");
  root.hidden = true;
  root.id = isAdmin ? "betaAdmin100" : "betaMember100";
  const info = node("p");
  info.setAttribute("role", "status");
  const content = node("div");
  root.append(node("h3", isAdmin ? "Beta applications" : "Beta testing"), info, content);
  if (isAdmin) admin.querySelector("summary").after(root);
  else sync.prepend(root);

  let current, timer, snapshot = "", saving = false;
  let setupOwner = null, retryDelay = 3000, unconfirmed = false;
  let reconcile = null;
  const retry = button("Try again", isAdmin ? "retryAdmin" : read, () => load());
  retry.hidden = true;
  root.append(retry);
  const active = () => signedIn() && !sync.hidden && !el("account").classList.contains("hidden") &&
    (!isAdmin || (!document.hidden && !admin.hidden && admin.open));
  function clear() {
    clearTimeout(timer);
    current?.abort();
    current = null;
    saving = false;
    setupOwner = null;
    retryDelay = 3000;
    unconfirmed = false;
    reconcile = null;
    retry.hidden = true;
    snapshot = "";
    root.hidden = true;
    if (isAdmin) queueSummary(null);
    content.replaceChildren();
    content.inert = false;
    info.textContent = "";
  }
  function render(data) {
    retry.hidden = true;
    if (!isAdmin) {
      const available = canApply(data);
      if (!available && !Object.hasOwn(statuses, data.status)) return clear();
      info.textContent = available ? "Apply for a tester spot" : statuses[data.status];
      if (available && unconfirmed) info.textContent = "Your application wasn't submitted. Please try submitting again.";
      unconfirmed = false;
      // Preserve the form, draft and focus across availability refreshes.
      if (data.status === "accepted" && data.paidTest) {
        member104(content,data.test,load);
        if (data.test?.stage === "paid") window.dispatchEvent(new Event("titleEarned104"));
      } else if (!available) content.replaceChildren();
      else if (!content.querySelector("#betaApply100")) content.replaceChildren(application(load,data.paidTest));
      else if (data.paidTest) terms104(content.querySelector("#betaApply100"));
    } else {
      if (!Array.isArray(data.entries) || !Number.isInteger(data.pending)) throw Error();
      info.textContent = "";
      if (data.paidTest) {
        const paid = data.paidCount ?? data.entries.filter(e => e.test?.stage === "paid").length;
        info.textContent = "$" + data.accepted*5 + " reserved or paid · $" + paid*5 +
          " recorded paid · $" + data.remaining*5 + " available before fees";
      }
      queueSummary(data);
      content.replaceChildren(counter(data), review(data, load));
    }
    if (reconcile) {
      const entry = isAdmin && data.entries.find(entry => entry.id === reconcile.id);
      if (reconcile.op === "feedback" && data.test?.stage === "active")
        info.textContent = "Feedback wasn’t saved. Check your answers and try again.";
      if (reconcile.op === "record_paid" && entry?.test?.stage === "sending")
        info.textContent = "Receipt not recorded. Check the transaction ID in PayPal. Do not send another payment.";
      if (reconcile.op === "begin_payout" && entry?.test?.stage === "ready")
        info.textContent = "Payout unavailable. Check the verified email before proceeding.";
      if (reconcile.op === "approve_reward" && entry?.test?.stage === "review")
        info.textContent = "Reward approval was not saved. Review the entry and try again.";
      reconcile = null;
    }
    root.hidden = false;
  }
  async function load(op = read, payload = {}) {
    const afterSetup = setupOwner !== null;
    const relevant = afterSetup
      ? () => setupOwner === window.academyLocalProfile && signedIn() && !sync.hidden &&
          !window.inMatch && !el("home").classList.contains("hidden")
      : active;
    if (!relevant()) return clear();
    const writing = op !== read;
    if (document.hidden || saving || (current && !writing)) return;
    current?.abort();
    saving = writing;
    clearTimeout(timer);
    const req = current = new AbortController();
    const owner = window.academyLocalProfile;
    const valid = () => current === req && owner === window.academyLocalProfile && relevant();
    const timeout = setTimeout(() => req.abort(), 10000);
    retry.hidden = true;
    if (writing || isAdmin && root.hidden) {
      root.hidden = false;
      info.textContent = writing ? "Saving…" : "Loading applications…";
      content.inert = true;
    }
    let recover = false;
    try {
      const token = await access();
      if (!token || !valid()) throw Error();
      const response = await fetch(project + "/rest/v1/rpc/academy_beta100", {
        method:"POST", signal:req.signal, cache:"no-store", redirect:"error",
        headers:{apikey:publishable, Authorization:"Bearer " + token, "Content-Type":"application/json"},
        body:JSON.stringify({op, payload})
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!valid()) return;
      if (!["closed","open","full"].includes(data.state)) throw Error();
      if (isAdmin && (!Number.isInteger(data.capacity) || data.capacity < 1 ||
          !Number.isInteger(data.accepted) || data.accepted < 0 || data.accepted > data.capacity ||
          data.remaining !== data.capacity - data.accepted || (data.state === "full") !== (data.remaining === 0))) throw Error();
      const next = JSON.stringify(data);
      if (afterSetup) {
        if (!canApply(data)) return clear();
        if (document.hidden) return;
        setupOwner = null;
        // The account view can use the verified response already in hand.
        openingApplication = true;
        try { window.page("account"); }
        finally { openingApplication = false; }
        if (!active()) return clear();
      }
      if (writing || next !== snapshot) render(data);
      if (writing) window.dispatchEvent(new Event("queueUpdate117"));
      snapshot = next;
      if (afterSetup) {
        const heading = root.querySelector("h3");
        heading.tabIndex = -1;
        heading.focus({preventScroll:true});
        root.scrollIntoView({block:"nearest"});
      }
    } catch {
      if (!valid()) return;
      if (afterSetup) return;
      recover = writing;
      snapshot = "";
      // Keep drafts in this account's DOM. Recheck status after a failed write.
      if (isAdmin) { content.replaceChildren(); queueSummary(null); }
      // Show a way back into the playtest even if the first account read fails.
      if (!isAdmin) root.hidden = false;
      if (op === "apply") unconfirmed = true;
      if (writing) reconcile = {op,id:payload.id};
      info.textContent = writing ? "Couldn’t confirm the change. Checking the latest status…" : "Beta status unavailable.";
      retry.hidden = writing || root.hidden;
    } finally {
      clearTimeout(timeout);
      if (current === req) {
        current = null;
        saving = false;
        content.inert = false;
        if (setupOwner !== null && relevant()) {
          // Visibility and online events also call refresh. Never interrupt a
          // player who already navigated away or retry the application itself.
          if (!document.hidden) {
            timer = setTimeout(() => load(), retryDelay);
            retryDelay = Math.min(30000, retryDelay * 2);
          }
        } else if (!active()) clear();
        else if (recover) load();
        else if (!root.hidden) timer = setTimeout(() => load(), 20000);
      }
    }
  }
  return {clear, refresh:() => load(), afterSetup:owner => {
    setupOwner = owner;
    return load();
  }};
}

const memberPanel = panel(false), adminPanel = panel(true);
// Send only the match ID. The server checks participation, time and result.
// A failed receipt must never interfere with the free game review.
window.addEventListener("playtestReview104", async ({detail}) => {
  if (!signedIn() || !detail?.id) return;
  const owner = window.academyLocalProfile;
  try {
    const token = await access();
    if (!token || owner !== window.academyLocalProfile) return;
    const res = await fetch(project + "/rest/v1/rpc/academy_beta100", {
      method:"POST",cache:"no-store",redirect:"error",signal:AbortSignal.timeout(10000),
      headers:{apikey:publishable, Authorization:"Bearer "+token,"Content-Type":"application/json"},
      body:JSON.stringify({op:"review",payload:{id:detail.id}})
    });
    if (res.ok && owner === window.academyLocalProfile && !el("account").classList.contains("hidden"))
      memberPanel.refresh();
  } catch { /* Reopening a review is safe and idempotent. */ }
});
function reset() { memberPanel.clear(); adminPanel.clear(); }
function refresh() { memberPanel.refresh(); adminPanel.refresh(); }
// The router dispatches visit just before toggling the section's hidden class.
window.addEventListener("visit", ({detail}) => {
  if (openingApplication && detail === "account") return;
  reset();
  if (detail === "account") queueMicrotask(refresh);
});
// Email and Google both finish first-time setup in this verified profile form.
// No flag from the signup tab is necessary, even when the email opens elsewhere.
const normalEntry = !location.hash && ["", "?join=1", "?account=1", "?go=home"].includes(location.search);
let newProfile = null;
el("profile81").addEventListener("submit", () => {
  if (normalEntry && signedIn()) newProfile = window.academyLocalProfile;
});
window.addEventListener("academyReady", () => {
  if (newProfile && newProfile === window.academyLocalProfile)
    memberPanel.afterSetup(newProfile);
  newProfile = null;
}, {once:true});
window.addEventListener("identityChanged", () => { reset(); refresh(); });
window.addEventListener("pagehide", reset);
window.addEventListener("pageshow", refresh);
window.addEventListener("online", refresh);
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refresh();
  else adminPanel.clear();
});
admin.addEventListener("toggle", adminPanel.refresh);
el("adminRefresh").addEventListener("click", adminPanel.refresh);
new MutationObserver(adminPanel.refresh).observe(admin, {attributes:true,attributeFilter:["hidden"]});
new MutationObserver(refresh).observe(sync, {attributes:true,attributeFilter:["hidden"]});
refresh();
