// The launch sequence loads the existing admin features before this module.
// Keep each control and its listeners intact, including the beta review handoff.
const el = id => document.getElementById(id);
const panel = el("adminPanel"), tabs = [...panel.querySelectorAll("[data-tab116]")];
const queue = el("queue116"), inbox = el("ticketPanel");
const applications = el("betaAdmin100");
if (applications) queue.append(applications);
queue.before(el("adminButtons115"));
const discord = el("discord-channel")?.closest("section");
if (discord) el("discord116").append(discord);
else el("discord116").hidden = true;

function select(name, focus = false) {
  for (const button of tabs) {
    const active = button.dataset.tab116 === name;
    button.setAttribute("aria-selected", String(active));
    button.tabIndex = active ? 0 : -1;
    el(button.getAttribute("aria-controls")).hidden = !active;
    if (active && focus) button.focus({preventScroll:true});
  }
  if (name === "inbox" && !panel.hidden && panel.open) inbox.open = true;
}
for (const [index, button] of tabs.entries()) {
  button.addEventListener("click", () => select(button.dataset.tab116));
  button.addEventListener("keydown", e => {
    if (e.altKey || e.metaKey || e.ctrlKey) return;
    let next;
    if (e.key === "ArrowRight") next = (index + 1) % tabs.length;
    else if (e.key === "ArrowLeft") next = (index + tabs.length - 1) % tabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabs.length - 1;
    else return;
    e.preventDefault();
    select(tabs[next].dataset.tab116, true);
  });
}
el("goBeta116").onclick = () => {
  select("beta", true);
  panel.scrollIntoView({block:"start"});
};
window.addEventListener("betaReview115", () => {
  if (panel.open && !panel.hidden && el("admin115").open) select("beta");
}, {capture:true});
panel.addEventListener("toggle", () => {
  if (!panel.open) select("overview");
  else if (!panel.hidden) panel.scrollIntoView({block:"start"});
});
function reset() {
  panel.open = false;
  select("overview");
  for (const d of panel.querySelectorAll("details[open]")) d.open = false;
}
window.addEventListener("identityChanged", reset);
window.addEventListener("visit", ({detail}) => { if (detail !== "account") reset(); });
