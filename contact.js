import {setupVoice} from "./voice96.js?v=96";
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
export function setupContact(request) {
  const voice = setupVoice();
  const call = (task, payload = {}) => request("contact", { task, ...payload });
  const box = el("chatBox"),
    log = el("chatLog"),
    draft = el("chatText"),
    summary = el("chatSummary"),
    actions = el("chatActions");
  let room = null,
    timer,
    sequence = 0,
    view = "",
    seen = "",
    sending = false,
    outgoing = null;
  const titles = {
    off: "Off",
    pending: "Invitation sent",
    invited: "Invitation received",
    open: "Connected",
    ended: "Game over",
    closed: "Closed",
  };
  function reset() {
    voice(null);
    sequence++;
    clearTimeout(timer);
    room = null;
    sending = false;
    view = seen = "";
    outgoing = null;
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
    const state = data.state;
    if (!Object.hasOwn(titles, state)) throw Error("Chat unavailable");
    const active = state === "open" || state === "ended";
    if (state !== view) {
      view = state;
      actions.replaceChildren();
      el("chatCompose").hidden = state !== "open";
      el("chatInfo").textContent = {
        off: "Both players must agree before any messages are sent.",
        pending: "Waiting for the other player. You can withdraw now.",
        invited:
          "Your opponent wants to chat. Declining keeps chat off for this game.",
        open: "Players only · Last 50 messages, up to 24 hours. Keep personal information private.",
        ended: "Read only. You can still report a message for up to 24 hours.",
        closed: data.id
          ? "Message reported. Chat is closed."
          : "Chat is closed for this game.",
      }[state];
      if (state === "off")
        node("button", "Request chat", actions, () => sync("ask"));
      if (state === "invited")
        node("button", "Accept chat", actions, () => sync("accept")).className =
          "primary";
      if (state !== "closed")
        node(
          "button",
          { off: "Keep off", pending: "Withdraw", invited: "Decline" }[state] ||
            "Close chat",
          actions,
          () => sync("close"),
        );
      if (!active) {
        draft.value = "";
        log.replaceChildren();
        seen = "";
        outgoing = null;
      }
      summary.textContent = "Match chat · " + titles[state];
      box.classList.toggle("attention", state === "invited");
    }
    if (active) {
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
        if (!box.open && last && !last.mine && state === "open") {
          summary.textContent = "Match chat · New message";
          box.classList.add("attention");
        }
        if (nearEnd || last?.mine) log.scrollTop = log.scrollHeight;
      }
    }
  }
  async function sync(action = "read", extra = {}) {
    if (!room || sending) return;
    const ticket = ++sequence;
    clearTimeout(timer);
    const writing = action !== "read";
    if (writing) sending = true;
    try {
      const data = await call("chat_" + action, { id: room.id, ...extra });
      if (ticket !== sequence) return;
      draw(data);
      if (action === "send" && extra.body === draft.value.trim()) {
        draft.value = "";
        outgoing = null;
      }
      if (
        writing ||
        el("chatError").textContent === "Chat temporarily unavailable."
      )
        el("chatError").textContent = "";
    } catch (e) {
      if (ticket === sequence)
        el("chatError").textContent = writing
          ? "Could not confirm that action. Check your connection and try again."
          : "Chat temporarily unavailable.";
    } finally {
      if (ticket === sequence) {
        sending = false;
        if (room && !room.ended && view !== "closed" && !document.hidden)
          timer = setTimeout(
            () => sync(),
            view === "open" && box.open ? 1800 : view === "pending" ? 2500 : 8500,
          );
      }
    }
  }
  function setMatch(game) {
    if (!game || game.waiting || game.result === "cancelled") {
      if (room) reset();
      return;
    }
    if (room?.id === game.id && room.ended === !!game.result) return;
    const same = room?.id === game.id;
    if (!same) reset();
    if (game.result && !same) return;
    room = { id: game.id, ended: !!game.result };
    box.hidden = false;
    voice(!game.result && game.seconds < 86400 ? game.id : null);
    if (room.ended) {
      sequence++;
      sending = false;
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
    if (view !== "closed") sync();
  };
  el("chatCompose").onsubmit = (e) => {
    e.preventDefault();
    const body = draft.value.trim();
    if (!body || view !== "open" || sending) return;
    if (outgoing?.body !== body)
      outgoing = { body, nonce: crypto.randomUUID() };
    sync("send", outgoing);
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clearTimeout(timer);
    else if (room && view !== "closed") sync();
  });
  let owner = 0,
    pending = null;
  const my = el("myTickets"),
    inbox = el("ticketInbox"),
    feedback = el("feedbackText");
  let mineRequest = 0,
    adminRequest = 0;
  function renderTickets(items, admin) {
    const root = admin ? inbox : my;
    root.replaceChildren();
    if (!items.length) {
      root.textContent = admin ? "No open tickets." : "No requests yet.";
      return;
    }
    for (const t of items) {
      const row = node("article", "", root);
      node("strong", labels[t.topic] + " · " + t.id.slice(0, 8), row);
      node(
        "small",
        new Date(t.created).toLocaleDateString() +
          " · " +
          (t.resolved ? "Resolved" : "Open"),
        row,
      );
      node("p", t.body, row);
      if (t.reply) node("p", "Academy reply · " + t.reply, row);
      if (!admin) continue;
      if (t.game)
        node(
          "small",
          "Match " + t.game + " · " + (t.reported_white ? "White" : "Black"),
          row,
        );
      const answer = node("textarea", "", row);
      answer.maxLength = 1000;
      answer.placeholder = "Optional reply shown to the sender";
      answer.setAttribute("aria-label", "Reply to " + t.id.slice(0, 8));
      const resolve = node("button", "Resolve ticket", row, async () => {
        const ticket = adminRequest;
        resolve.disabled = true;
        try {
          await call("resolve", { id: t.id, body: answer.value.trim() });
          if (ticket === adminRequest) {
            row.remove();
            if (!inbox.children.length) load(true);
          }
        } catch {
          if (ticket === adminRequest)
            node("p", "Could not resolve. Refresh and retry.", row);
        } finally {
          resolve.disabled = false;
        }
      });
    }
  }
  async function load(admin = false) {
    const ticket = admin ? ++adminRequest : ++mineRequest;
    const current = () => ticket === (admin ? adminRequest : mineRequest);
    const root = admin ? inbox : my;
    root.textContent = "Loading…";
    try {
      const data = await call(admin ? "inbox" : "my_tickets");
      if (current()) renderTickets(data.items, admin);
    } catch {
      if (current()) root.textContent = "Requests unavailable. Please refresh.";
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
  el("refreshInbox").onclick = () => load(true);
  el("ticketPanel").ontoggle = () => {
    if (el("ticketPanel").open) load(true);
  };
  window.addEventListener("visit", ({ detail }) => {
    if (detail !== "online") reset();
    if (detail === "support") load();
    if (detail !== "account") {
      adminRequest++;
      inbox.replaceChildren();
      el("ticketPanel").open = false;
    }
  });
  window.addEventListener("identityChanged", () => {
    reset();
    owner++;
    adminRequest++;
    mineRequest++;
    pending = null;
    inbox.replaceChildren();
    my.replaceChildren();
    feedback.value = "";
    el("feedbackStatus").textContent = "";
    el("submitFeedback").disabled = false;
    if (!el("support").classList.contains("hidden")) load();
  });
  return setMatch;
}
