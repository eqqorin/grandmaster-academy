import { rpc } from "./gallery.js?v=123";

const filters = {
  all:"All records", registered:"Joined since opening", older:"Joined before opening",
  none:"No application", applied:"All applications", pending:"Pending approval",
  declined:"Declined", not_selected:"Not selected", enrolled:"Enrolled testers",
  active:"Testing in progress", completed:"Completed tests", feedback:"With feedback",
  review:"Feedback to review", ready:"Ready to pay", sending:"Payout started", paid:"Paid"
};
const stages = {
  active:"Testing", review:"Review feedback", ready:"Ready to pay", sending:"Payout started", paid:"Paid"
};
const date = new Intl.DateTimeFormat(undefined, {month:"short",day:"numeric",year:"numeric"});
const time = new Intl.DateTimeFormat(undefined, {dateStyle:"medium",timeStyle:"short"});
const dollars = new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",minimumFractionDigits:0});
const usd = cents => dollars.format(cents/100);
const num = n => n.toLocaleString();

function add(parent, tag, text, cls) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  if (tag === "button") node.type = "button";
  parent.append(node);
  return node;
}

function entry(list, item, opened, view) {
  const row = add(list,"details");
  const summary = add(row,"summary");
  const name = add(summary,"span",null,"betaIdentity");
  add(name,"bdi",item.closed ? "Closed account" : item.handle || "Profile incomplete");
  const event = item.paid || item.started || item.approved || item.submitted || item.decided || item.applied;
  const when = event || item.registered;
  if (when) add(name,"small",(event ? "" : "Joined ") + date.format(new Date(when)));

  const status = item.stage ? stages[item.stage] : filters[item.status];
  const badge = add(summary,"strong",status,"betaStage");
  if (["review","ready","sending"].includes(item.stage) || item.status === "pending") badge.classList.add("betaAttention");
  const body = add(row,"div",null,"betaDetail");

  if (item.status === "none") {
    const older = opened && new Date(item.registered) < new Date(opened);
    add(body,"p",older ? "This player registered before beta recruitment opened." :
      !item.handle ? "This account still needs a player name." : "This player has a verified account and hasn’t applied.");
  }
  if (item.closed) add(body,"p","Only the payment record remains.");
  if (item.device || item.level) add(body,"p",[item.device,item.level].filter(Boolean).join(" · "));
  if (item.status === "accepted") {
    const tasks = add(body,"ul",null,"betaTasks");
    for (const [label,done] of [
      ["Casual game",item.game],["Game review",item.reviewed],
      ["Daily puzzles " + (item.puzzles || 0) + "/5",item.puzzles >= 5],["Feedback",!!item.submitted]
    ]) {
      const task = add(tasks,"li",(done ? "✓ " : "○ ") + label);
      task.setAttribute("aria-label",label + (done ? ", done" : ", incomplete"));
      if (done) task.className = "betaDone";
    }
  }
  if (item.feedback) {
    add(body,"strong","Player feedback");
    add(body,"p",item.feedback,"betaQuote");
    row.open = view === "feedback" || view === "review";
  }
  if (item.reason) {
    add(body,"strong","Application");
    add(body,"p",item.reason,"betaQuote");
  }
  const dates = add(body,"dl");
  for (const [label,stamp] of [
    ["Registered",item.registered],["Applied",item.applied],
    [item.status === "accepted" ? "Enrolled" : "Decision",item.decided],
    ["Test submitted",item.submitted],["Reward approved",item.approved],
    ["Payout started",item.started],["Paid " + usd(item.paidCents || 0),item.paid]
  ]) {
    if (!stamp) continue;
    add(dates,"dt",label);
    add(dates,"dd",time.format(new Date(stamp)));
  }
  if (item.title) {
    add(dates,"dt",item.paid ? "Title granted" : "Title chosen");
    add(dates,"dd",item.title);
  }
}

export function mountBeta115(root) {
  if (!root?.isConnected) return;
  const owner = window.academyLocalProfile;
  const panel = document.createElement("section");
  panel.className = "beta115";
  panel.setAttribute("aria-label","Beta testing");
  root.replaceChildren(panel);
  const current = () => panel.isConnected && panel.parentNode === root && window.academyLocalProfile === owner;
  const top = add(panel,"div",null,"betaHead");
  const heading = add(top,"div");
  add(heading,"h3","Beta testing");
  const state = add(heading,"span");
  const controls = add(top,"div",null,"betaTools");
  const refresh = add(controls,"button","Refresh");
  const manage = add(controls,"button","Review applications & payouts","betaManage");
  manage.onclick = () => {
    if (current()) window.dispatchEvent(new Event("betaReview115"));
  };
  const overview = add(panel,"div",null,"betaOverview");
  const seats = add(overview,"div",null,"betaSeats");
  const filled = add(seats,"strong");
  const bar = add(seats,"progress");
  bar.setAttribute("aria-label","Beta spots filled");
  const budget = add(seats,"span");
  const totals = add(overview,"div",null,"betaTotals");
  const payouts = add(overview,"div",null,"betaPayouts");
  const metrics = new Map();
  for (const [key,label] of [
    ["registered","New players"],["applied","Applicants"],["pending","Pending"],
    ["enrolled","Enrolled"],["completed","Completed"],["feedback","Feedback"],
    ["review","To review"],["ready","Ready to pay"],["sending","Payout started"],["paid","Paid"]
  ]) {
    const button = add(["review","ready","sending","paid"].includes(key) ? payouts : totals,"button");
    const count = add(button,"b");
    add(button,"span",label);
    button.onclick = () => {
      filter.value = filter.value === key ? "all" : key;
      load(1);
    };
    metrics.set(key,count);
  }
  const explanation = add(overview,"p");
  const tools = add(panel,"div",null,"betaFilters");
  const search = add(tools,"input");
  search.type = "search";
  search.placeholder = "Search player names";
  search.setAttribute("aria-label",search.placeholder);
  search.autocomplete = "off";
  search.maxLength = 64;
  const filter = add(add(tools,"div",null,"betaSelect"),"select");
  filter.setAttribute("aria-label","Filter beta records");
  for (const [key,label] of Object.entries(filters)) filter.append(new Option(label,key));
  const notice = add(panel,"p",null,"betaNotice");
  notice.setAttribute("role","status");
  const rows = add(panel,"div",null,"betaRows");
  const pager = add(panel,"div",null,"betaPager");
  const previous = add(pager,"button","Previous");
  const page = add(pager,"span");
  const next = add(pager,"button","Next");
  overview.hidden = tools.hidden = pager.hidden = true;

  let serial = 0, number = 1, timer;
  function show(data) {
    const {accepted,capacity,counts,openedAt,matched,items,size} = data;
    state.textContent = ({open:"Applications open",closed:"Applications closed",full:"All spots filled"})[data.state];
    filled.textContent = accepted + " of " + capacity + " spots filled";
    bar.max = capacity;
    bar.value = accepted;
    budget.textContent = "$5 per test · " + usd(counts.paidCents) + " paid · " + usd((capacity-accepted)*500) + " unallocated";
    for (const [key,count] of metrics) {
      count.textContent = num(counts[key]);
      count.parentElement.setAttribute("aria-pressed",String(key === filter.value));
    }
    explanation.textContent = (openedAt ? "New players are verified members who joined since " + date.format(new Date(openedAt)) + ". " : "") +
      "Enrollment requires an application and admin approval." +
      (accepted > counts.enrolled ? " Filled spots include closed accounts." : "");
    number = data.page;
    notice.textContent = matched ? num(matched) + (matched === 1 ? " record" : " records") :
      search.value.trim() ? "No matching players." : "No records in this view.";
    const fragment = document.createDocumentFragment();
    for (const item of items) entry(fragment,item,openedAt,filter.value);
    rows.replaceChildren(fragment);
    pager.hidden = matched <= size;
    page.textContent = number + " of " + Math.ceil(matched/size);
    previous.disabled = number <= 1;
    next.disabled = number*size >= matched;
    overview.hidden = tools.hidden = false;
  }

  async function load(requested, move = false) {
    clearTimeout(timer);
    if (!current()) return;
    const id = ++serial;
    refresh.disabled = true;
    notice.textContent = "Loading beta records…";
    rows.setAttribute("aria-busy","true");
    try {
      const data = await rpc("academy_beta_dashboard115",{
        view_key:filter.value, search_term:search.value.trim(), page_number:requested
      });
      if (!current() || serial !== id) return;
      show(data);
      if (move) {
        const target = rows.querySelector("summary");
        target?.focus({preventScroll:true});
        tools.scrollIntoView({block:"start"});
      }
    } catch {
      if (!current() || serial !== id) return;
      rows.replaceChildren();
      state.textContent = "";
      pager.hidden = overview.hidden = true;
      notice.textContent = "Couldn’t load beta records. Check your admin session and refresh.";
    } finally {
      if (current() && serial === id) {
        rows.removeAttribute("aria-busy");
        refresh.disabled = false;
      }
    }
  }
  previous.onclick = () => load(number-1,true);
  next.onclick = () => load(number+1,true);
  refresh.onclick = () => load(number);
  filter.onchange = () => load(1);
  search.oninput = () => {
    ++serial;
    clearTimeout(timer);
    timer = setTimeout(() => load(1),240);
  };
  search.onkeydown = event => {
    if (event.key === "Enter") {
      event.preventDefault();
      load(1);
    }
  };
  return load(1);
}
