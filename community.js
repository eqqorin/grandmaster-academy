import { request } from "./online.js?v=68";
import { signedIn } from "./account.js?v=cloud61";
const el = (id) => document.getElementById(id);
const call = (task, params = {}) => request("social", { task, ...params });
function add(root, tag, text = "", cls = "") {
  const n = document.createElement(tag);
  n.textContent = text;
  if (cls) n.className = cls;
  root.append(n);
  return n;
}
function button(root, text, action, cls) {
  const n = add(root, "button", text, cls);
  n.type = "button";
  n.onclick = async () => {
    if (n.disabled) return;
    n.disabled = true;
    try {
      await action();
    } catch (e) {
      let error =
        root.querySelector(".error66") || add(root, "small", "", "error66");
      error.textContent = e.message || "Please retry.";
    } finally {
      n.disabled = false;
    }
  };
  return n;
}
function row(root) {
  return add(root, "div", "", "social66");
}
function account(root) {
  add(root, "p", "Use a verified account and a player name to join.");
  button(root, "Account", () => page("account"));
  button(root, "Choose player name", () => page("online"));
}
let version = 0,
  view = "",
  filter = "",
  authRev = 0;
const friendsRoot = el("circle"),
  teamsRoot = el("groups66");
const cards = add(friendsRoot, "div", "", "panel stack66"),
  clubs = add(teamsRoot, "div", "", "panel stack66");
async function friends() {
  const ticket = ++version;
  if (!signedIn()) {
    cards.replaceChildren();
    account(cards);
    return;
  }
  cards.textContent = "Loading friends…";
  try {
    const data = await call("friends");
    if (ticket !== version) return;
    cards.replaceChildren();
    const header = row(cards);
    add(header, "strong", "My circle");
    button(header, "Find players", () => page("players"), "primary");
    button(header, "Refresh", friends);
    const check = add(cards, "label"),
      visible = add(check, "input");
    visible.type = "checkbox";
    visible.checked = data.visible;
    check.append("Show when I’m online to mutual friends");
    add(
      cards,
      "small",
      "Follow each other to become friends. To send a private challenge, open Play online, choose a time, then tap Challenge a friend.",
    );
    const note = add(cards, "small");
    visible.onchange = async () => {
      visible.disabled = true;
      try {
        await call(visible.checked ? "visible" : "hidden");
        note.textContent = "Preference saved.";
      } catch {
        visible.checked = !visible.checked;
        note.textContent = "Unable to update. Try again.";
      } finally {
        visible.disabled = false;
      }
    };
    if (!data.items.length)
      add(
        cards,
        "p",
        "No connections yet. Open a player profile to follow someone.",
      );
    for (const [name, check] of [
      ["Friends", (x) => x.friend],
      ["Following", (x) => x.following && !x.friend],
      ["Followers", (x) => x.follows && !x.friend],
      ["Blocked", (x) => x.blocked],
    ]) {
      const list = data.items.filter(check);
      if (!list.length) continue;
      add(cards, "h3", name);
      for (const p of list) {
        const r = row(cards);
        button(r, p.handle + (p.online ? " · Online" : ""), () =>
          window.openAcademyPlayer(p.handle),
        );
        const op = p.blocked ? "unblock" : p.following ? "unfollow" : "follow";
        button(
          r,
          p.blocked ? "Unblock" : p.following ? "Unfollow" : "Follow back",
          async () => {
            await call(op, { name: p.handle });
            await friends();
          },
        );
      }
    }
  } catch (e) {
    if (ticket === version) {
      cards.replaceChildren();
      add(cards, "p", e.message);
      if (e.message.includes("player name")) account(cards);
      button(cards, "Retry", friends);
    }
  }
}
window.addEventListener(
  "friendProfile66",
  async ({ detail: { handle, head } }) => {
    if (!signedIn()) return;
    const ticket = authRev;
    const root = add(head, "div");
    async function load() {
      const data = await call("friends");
      if (ticket !== authRev || !head.isConnected || data.me === handle) return;
      root.replaceChildren();
      const rel = data.items.find((n) => n.handle === handle),
        r = row(root);
      const action = (text, task) =>
        button(r, text, async () => {
          await call(task, { name: handle });
          await load();
        });
      if (rel?.online) add(r, "strong", "Online");
      if (rel?.blocked) action("Unblock", "unblock");
      else {
        action(
          rel?.following ? "Unfollow" : "Follow",
          rel?.following ? "unfollow" : "follow",
        );
        button(r, "Block", async () => {
          if (
            confirm(
              "Block " +
                handle +
                "? This removes follows, ends chat and prevents private invitations. Public matches can still pair you.",
            )
          ) {
            await call("block", { name: handle });
            await load();
          }
        });
      }
      const report = add(root, "details");
      add(report, "summary", "Report player");
      const message = add(report, "textarea");
      message.rows = 4;
      message.maxLength = 700;
      message.placeholder = "Describe the issue without personal details.";
      message.setAttribute("aria-label", "Reason for report");
      const nonce = crypto.randomUUID();
      button(report, "Send to support", async () => {
        if (message.value.trim().length < 5)
          throw Error("Add a little more detail.");
        await call("report", {
          name: handle,
          body: message.value.trim(),
          nonce,
        });
        report.replaceChildren();
        add(report, "summary", "Report sent · See My requests in Support");
      });
    }
    try {
      await load();
    } catch {
      if (ticket === authRev && head.isConnected)
        button(root, "Friends", () => page("circle"));
    }
  },
);
async function teams() {
  const ticket = ++version;
  clubs.textContent = "Loading clubs…";
  try {
    const data = await call("clubs", { name: filter });
    if (ticket !== version) return;
    clubs.replaceChildren();
    add(clubs, "h3", "Weekly Rapid Cup");
    add(
      clubs,
      "small",
      "Week of " +
        data.week +
        " · Starts Mondays at 00:00 UTC. Join a club before pairing. Your first five rated Rapid pairings against different opponents outside your club count. One point for a win, half for a draw. Games belong to your club and week at pairing.",
    );
    if (data.club) {
      add(
        clubs,
        "strong",
        data.club + " · " + data.played + "/5 pairings this week",
      );
      const roster = add(clubs, "details");
      add(roster, "summary", "Members · " + data.roster.length);
      const list = row(roster);
      for (const p of data.roster)
        button(list, p, () => window.openAcademyPlayer(p));
      button(roster, "Leave club", async () => {
        if (confirm("Leave this club? Earlier pairings stay with the team.")) {
          await call("leave_club");
          await teams();
        }
      });
      button(clubs, "Play online", () => page("online"), "primary");
    } else if (data.me) {
      const create = add(clubs, "details");
      add(create, "summary", "Create a club");
      const field = add(create, "input");
      field.maxLength = 28;
      field.placeholder = "Club name";
      field.setAttribute("aria-label", "Club name");
      add(
        create,
        "small",
        "3–28 letters, numbers or spaces. Start with a letter. Clubs are public and hold up to 50 players.",
      );
      button(create, "Create and join", async () => {
        await call("create_club", { name: field.value.trim() });
        filter = "";
        await teams();
      });
    } else account(clubs);
    const search = row(clubs),
      input = add(search, "input");
    input.maxLength = 28;
    input.placeholder = "Find a club";
    input.value = filter;
    input.setAttribute("aria-label", "Find a club");
    button(search, "Search", () => {
      filter = input.value.trim();
      return teams();
    });
    button(search, "Show all", () => {
      filter = "";
      return teams();
    });
    add(clubs, "h3", "Cup standings");
    if (!data.entries.length)
      add(
        clubs,
        "p",
        filter ? "No matches for this name." : "No active clubs yet.",
      );
    for (const c of data.entries) {
      const r = row(clubs);
      add(
        r,
        "strong",
        (c.place ? "#" + c.place + " · " : "") +
          c.name +
          (c.mine ? " · Yours" : ""),
      );
      add(
        r,
        "small",
        c.members + " members · " + c.games + " results · " + c.points + " pts",
      );
      if (data.me && !data.club && c.members < 50)
        button(r, "Join", async () => {
          await call("join_club", { name: c.name });
          filter = "";
          await teams();
        });
    }
    button(clubs, "Seasonal rankings", () => {
      page("hall");
      el("hallPeriod").value = "season";
      el("hallPeriod").dispatchEvent(new Event("change"));
    });
  } catch (e) {
    if (ticket === version) {
      clubs.replaceChildren();
      add(clubs, "p", e.message);
      button(clubs, "Retry", teams);
    }
  }
}
const alertButton = button(el("dashboard62") || el("home"), "", () =>
  page("online"),
);
alertButton.id = "turnAlert66";
alertButton.hidden = true;
alertButton.setAttribute("aria-live", "polite");
const playNav = document.querySelector('[data-destination="online"]');
function alerts(turns, invites) {
  alertButton.hidden = !turns && !invites;
  alertButton.textContent =
    [
      turns
        ? "Your turn · " + turns + " Daily game" + (turns === 1 ? "" : "s")
        : "",
      invites ? invites + " new invitation" + (invites === 1 ? "" : "s") : "",
    ]
      .filter(Boolean)
      .join(" · ") + " →";
  playNav?.classList.toggle("turn66", !!turns || !!invites);
  playNav?.setAttribute(
    "aria-label",
    alertButton.hidden ? "Play" : "Play · " + alertButton.textContent,
  );
}
let lastPoll = 0;
async function poll() {
  if (
    !signedIn() ||
    document.hidden ||
    window.inMatch ||
    Date.now() - lastPoll < 45000
  )
    return;
  const ticket = authRev;
  lastPoll = Date.now();
  try {
    const { turns, invites } = await call("ping");
    if (ticket !== authRev) return;
    alerts(turns, invites);
  } catch {
    if (ticket === authRev) alerts(0, 0);
  }
}
const panel = add(el("sharing"), "div", "", "controls");
let invitation = "",
  recipient = "";
function reserved(name) {
  recipient = name;
  el("shareUrl").parentElement.hidden = true;
  el("copyInvite").parentElement.hidden = true;
  el("invitePrivacy").textContent =
    "Only " + name + " can join this invitation.";
  el("gameStatus").textContent = "Challenge sent to " + name;
  panel.replaceChildren();
}
function clearInvite() {
  invitation = recipient = "";
  panel.replaceChildren();
  el("shareUrl").parentElement.hidden = false;
  el("copyInvite").parentElement.hidden = false;
}
window.addEventListener("waiting66", async ({ detail: g }) => {
  if (g.kind !== "friend" || g.invited || !signedIn()) {
    clearInvite();
    return;
  }
  if (invitation === g.id) {
    if (recipient) reserved(recipient);
    return;
  }
  clearInvite();
  invitation = g.id;
  const ticket = authRev;
  try {
    const data = await call("friends", { id: g.id });
    if (ticket !== authRev || invitation !== g.id) return;
    if (data.reserved) {
      reserved(data.reserved);
      return;
    }
    const mutual = data.items.filter((x) => x.friend);
    if (!mutual.length) return;
    const list = add(panel, "select");
    list.setAttribute("aria-label", "Choose friend");
    for (const p of mutual)
      list.add(new Option(p.handle + (p.online ? " · Online" : ""), p.handle));
    button(panel, "Invite only this friend", async () => {
      const name = list.value;
      await call("invite_friend", { id: g.id, name });
      if (invitation === g.id && ticket === authRev) reserved(name);
    });
  } catch {
    if (invitation === g.id) invitation = "";
  }
});
window.addEventListener("visit", ({ detail }) => {
  view = detail;
  version++;
  if (detail !== "online") clearInvite();
  if (detail === "circle") friends();
  if (detail === "groups66") teams();
  if (detail === "home") {
    lastPoll = 0;
    poll();
  }
  if (detail === "online") alerts(0, 0);
});
window.addEventListener("identityChanged", () => {
  authRev++;
  version++;
  alerts(0, 0);
  lastPoll = 0;
  clearInvite();
  cards.replaceChildren();
  clubs.replaceChildren();
  if (view === "circle") friends();
  if (view === "groups66") teams();
  poll();
});
document.addEventListener("visibilitychange", poll);
setInterval(poll, 60000);
poll();
