import { project, publishable } from "../config.js?v=warm1";
import { Chess } from "../assets/chess.mjs";
import "../pieces.js?v=93";
import { miniBoard, practice } from "./practice.js?v=134";

const el = id => document.getElementById(id);
const results = {"1-0":"Win", "0-1":"Loss", "1/2-1/2":"Draw"};
const openings = ["Sicilian Defense", "Blackburne Shilling Gambit", "Ruy Lopez"];
const expiration = new Intl.DateTimeFormat("en-US", {dateStyle:"medium",timeStyle:"short"});

function gameRecord({pgn}, i) {
  const board = new Chess();
  board.loadPgn(pgn);
  const {Event, White, Black, Result} = board.getHeaders();
  if (White !== "ChessDir Reviewer" || !Black || !(Result in results) ||
      (i === 2 ? !board.isThreefoldRepetition() : !board.isCheckmate())) throw Error();
  const last = board.undo();
  return {pgn, title:Event.replace(/^(?:Grandmaster|GM) Academy - /,""), opponent:Black,
    outcome:results[Result], board, moves:last.moveNumber || Math.ceil((board.history().length+1)/2)};
}
function part(parent, tag, label, cls) {
  const item = document.createElement(tag);
  item.className = cls;
  item.textContent = label;
  parent.append(item);
  return item;
}

export function enter(pass, closed) {
  let records = [], request, review, current, mode, change = 0;
  let expires = 0, timer, lastCheck = 0;
  function resetTools() {
    ++change;
    review?.stopReview();
    el("reviewHost").hidden = el("practiceHost").hidden = el("issue134").hidden = true;
    el("practiceHost").replaceChildren();
  }
  function lock(title, msg, retry = false) {
    request?.abort();
    clearTimeout(timer);
    if (!retry) pass = "";
    resetTools();
    current = null;
    records = [];
    expires = 0;
    el("profile134").hidden = el("workspace134").hidden = true;
    el("notice134").hidden = el("leave134").hidden = true;
    el("games134").replaceChildren();
    el("reviewerName").textContent = el("current134").textContent = "";
    el("gate134").hidden = false;
    el("retry134").hidden = !retry;
    el("gateTitle134").textContent = title;
    el("gateMsg134").textContent = msg;
    el("gateTitle134").focus();
  }
  function expired() {
    lock("Invitation unavailable", "This link is incomplete, expired or no longer active. Reopen the complete private invitation or ask the Academy for a new one.");
  }
  function active() {
    if (expires > Date.now() && pass) return true;
    if (pass) expired();
    return false;
  }
  function historyView() {
    if (!active()) return;
    resetTools();
    current = null;
    el("workspace134").hidden = true;
    el("profile134").hidden = false;
    el("reviewerName").focus({preventScroll:true});
    scrollTo(0,0);
  }
  async function openGame(record, kind) {
    if (!active() || !records.includes(record)) return;
    resetTools();
    const thisView = change;
    current = record;
    mode = kind;
    el("profile134").hidden = true;
    el("workspace134").hidden = false;
    el("current134").textContent = record.title;
    el("current134").focus({preventScroll:true});
    el("switch134").textContent = mode === "review" ? "Try the last move" : "Review game";
    scrollTo(0,0);
    if (mode === "practice") {
      el("practiceHost").hidden = false;
      practice(el("practiceHost"), record.pgn);
      return;
    }
    el("issue134").hidden = false;
    el("issue134").textContent = "Opening Game Review…";
    try {
      review = await import("./review.js?v=145");
      if (thisView !== change || !active()) return;
      el("issue134").hidden = true;
      el("reviewHost").hidden = false;
      await review.startReview(record.pgn);
    } catch {
      if (thisView !== change) return;
      el("issue134").hidden = false;
      el("issue134").textContent = "Game Review could not load. Check your connection and reopen the game from history.";
    }
  }
  function showProfile(profile) {
    if (profile.name !== "ChessDir Reviewer" || profile.games?.length !== 3) throw Error();
    records = profile.games.map(gameRecord);
    el("reviewerName").textContent = profile.name;
    for (const result of Object.values(results)) {
      el(result.toLowerCase()+"134").textContent = records.filter(r => r.outcome === result).length;
    }
    const cards = el("games134");
    cards.replaceChildren();
    records.forEach((r,i) => {
      const card = part(cards,"article","","rd-card");
      const head = part(card,"div","","rd-head");
      part(head,"span",r.outcome,"rd-outcome rd-"+r.outcome);
      part(head,"span",r.moves+" moves · "+(r.outcome==="Draw" ? "Repetition" : "Checkmate"),"rd-detail");
      part(card,"h3",r.title,"rd-game");
      part(card,"p","vs "+r.opponent,"rd-player");
      card.append(miniBoard(r.board));
      part(card,"p",openings[i],"rd-opening");
      for (const [kind,label] of [["review","Review game"],["practice","Try the last move"]]) {
        const b = part(card,"button",label,"rd-button"+(kind==="review" ? " rd-gold" : ""));
        b.setAttribute("aria-label",label+" · "+r.title);
        b.onclick = () => openGame(r,kind);
      }
    });
    el("gate134").hidden = true;
    el("notice134").hidden = el("leave134").hidden = false;
    historyView();
  }
  async function authenticate() {
    if (!pass) return expired();
    request?.abort();
    const controller = request = new AbortController();
    const started = Date.now();
    const timeout = setTimeout(() => controller.abort(), 15000);
    el("retry134").hidden = true;
    el("gateMsg134").textContent = "Checking your invitation…";
    try {
      const response = await fetch(project + "/rest/v1/rpc/academy_reviewer134", {
        method:"POST", credentials:"omit", referrerPolicy:"no-referrer",
        redirect:"error", cache:"no-store", signal:controller.signal,
        headers:{apikey:publishable, "Content-Type":"application/json"},
        body:JSON.stringify({pass})
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (!pass || request !== controller) return;
      const ttl = Date.parse(data?.expires_at) - Date.parse(data?.server_time);
      if (!Number.isFinite(ttl) || ttl <= Date.now()-started) return expired();
      expires = started + ttl;
      lastCheck = Date.now();
      clearTimeout(timer);
      timer = setTimeout(expired, Math.min(2147483647,expires-lastCheck));
      el("until134").textContent = "Expires " + expiration.format(new Date(data.expires_at)) + " local time";
      if (!records.length) showProfile(data);
    } catch {
      if (pass && request === controller)
        lock("Connection interrupted", "We couldn’t check your invitation. Check your connection and try again.", true);
    } finally {
      clearTimeout(timeout);
    }
  }
  el("retry134").onclick = authenticate;
  el("back134").onclick = historyView;
  el("switch134").onclick = () => openGame(current,mode==="practice" ? "review" : "practice");
  el("leave134").onclick = () => {
    lock("Signed out", "Use the original invitation to return before it expires.");
    // Discard the review module and its in-memory chess state as well.
    location.replace(location.pathname+"?closed");
  };
  window.addEventListener("reviewPractice134", () => {
    if (current) openGame(current,"practice");
  });
  window.addEventListener("pagehide", () => {
    if (pass) lock("Session closed", "Reopen the original invitation to return.");
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && pass && records.length && active() && Date.now()-lastCheck > 60000) authenticate();
  });
  if (!pass && closed) return lock("Signed out", "Use the original invitation to return before it expires.");
  if (!pass) return lock("Reviewer access", "Open the complete private link from your invitation. No Academy account is required.");
  authenticate();
}
