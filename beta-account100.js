import { access, signedIn } from "./account.js?v=99";
import { project, publishable } from "./config.js?v=warm1";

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

function application(send) {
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
            (last ? " This fills the last spot and closes applications." : ""))) send(op, {id:entry.id});
        }, op === "accept"));
      }
      row.append(actions);
    }
    list.append(row);
  }
  return list;
}

const canApply = data => data.state === "open" && data.remaining > 0 &&
  data.eligible === true && data.status === null;
let openingApplication = false;

// Ignore late responses after a navigation, sign-out or account change.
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
  const active = () => signedIn() && !sync.hidden && !el("account").classList.contains("hidden") &&
    (!isAdmin || (!document.hidden && !admin.hidden && admin.open));
  function clear() {
    clearTimeout(timer);
    current?.abort();
    current = null;
    saving = false;
    snapshot = "";
    root.hidden = true;
    content.replaceChildren();
    content.inert = false;
    info.textContent = "";
  }
  function render(data) {
    if (!isAdmin) {
      const available = canApply(data);
      if (!available && !Object.hasOwn(statuses, data.status)) return clear();
      info.textContent = available ? "Apply for a tester spot" : statuses[data.status];
      // Preserve a draft and keyboard focus when only the spot count changes.
      if (available && content.querySelector("form")) content.firstElementChild.replaceWith(counter(data));
      else if (available) content.replaceChildren(counter(data), application(load));
      else content.replaceChildren(counter(data));
    } else {
      if (!Array.isArray(data.entries) || !Number.isInteger(data.pending)) throw Error();
      info.textContent = "";
      content.replaceChildren(counter(data), review(data, load));
    }
    root.hidden = false;
  }
  async function load(op = read, payload = {}, afterSetup = false) {
    const relevant = afterSetup
      ? () => signedIn() && !sync.hidden && !window.inMatch && !el("home").classList.contains("hidden")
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
      if (!["closed","open","full"].includes(data.state) || !Number.isInteger(data.capacity) ||
          !Number.isInteger(data.accepted) || data.accepted < 0 || data.accepted > data.capacity ||
          data.remaining !== data.capacity - data.accepted || (data.state === "full") !== (data.remaining === 0)) throw Error();
      const next = JSON.stringify(data);
      if (afterSetup) {
        if (!canApply(data) || document.hidden) return clear();
        // The account view can use the verified response already in hand.
        openingApplication = true;
        try { window.page("account"); }
        finally { openingApplication = false; }
        if (!active()) return clear();
      }
      if (writing || next !== snapshot) render(data);
      snapshot = next;
      if (afterSetup) {
        const heading = root.querySelector("h3");
        heading.tabIndex = -1;
        heading.focus({preventScroll:true});
        root.scrollIntoView({block:"nearest"});
      }
    } catch {
      if (!valid()) return;
      recover = writing;
      snapshot = "";
      content.replaceChildren();
      info.textContent = writing ? "Couldn’t confirm the change. Checking the latest status…" : "Beta status unavailable.";
      if (!writing && !root.hidden) content.append(button("Try again", read, () => load()));
    } finally {
      clearTimeout(timeout);
      if (current === req) {
        current = null;
        saving = false;
        content.inert = false;
        if (!active()) clear();
        else if (recover) load();
        else if (!root.hidden) timer = setTimeout(() => load(), 20000);
      }
    }
  }
  return {clear, refresh:() => load(), afterSetup:() => load("mine", {}, true)};
}

const memberPanel = panel(false), adminPanel = panel(true);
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
  if (newProfile && newProfile === window.academyLocalProfile && !document.hidden)
    memberPanel.afterSetup();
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
