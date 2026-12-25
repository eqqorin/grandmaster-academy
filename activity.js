import { formatClock, pool } from "./clocks.js?v=94";
const el = (id) => (globalThis.academyViews ?? document).getElementById(id);
const queueKey = (q) => [q.seconds, q.inc, q.rated, q.handle || ""].join("/");
const clock = (q) =>
  pool(q.seconds, q.inc) +
  " · " +
  formatClock(q.seconds, q.inc) +
  " · " +
  (q.rated ? "Rated" : "Casual");

export function setupActivity({
  call,
  signedIn,
  prepareSearch,
  alerts,
  onScope,
}) {
  const panel = el("activityPanel"),
    bell = el("activityBell"),
    dot = el("activityDot"),
    notice = el("activityNotice"),
    live = el("activityLive"),
    scope = el("activityScope"),
    feedback = el("scopeFeedback"),
    refreshButton = el("refreshActivity"),
    status = el("activityStatus"),
    daily = el("dailyTurns235"),
    data = el("activityData"),
    prefs = el("activityPrefs"),
    notifyPeople = el("notifyPeople"),
    notifyQueue = el("notifyQueue"),
    account = el("activityAccount");
  let current = null,
    previous = null,
    shown = "",
    view = "home",
    epoch = 0,
    running = false,
    followup = false,
    timer,
    expiry,
    dismiss,
    mutedUntil = 0;
  const unread = new Set();
  const invitation = document.createElement("button");
  invitation.type="button";
  invitation.id="gameInvites297";
  invitation.hidden=true;
  daily.before(invitation);
  let announced=0, announcedId="", joining=false;
  function invites(){
    const n=current?.invites;
    return signedIn() && Number.isSafeInteger(n) && n>0 ? n : 0;
  }
  // A finished board can remain open while a new challenge arrives.
  function busyForInvite(){
    return window.inMatch || (view==="online" && !el("match").hidden &&
      (el("match").classList.contains("waitingRoom") || !!el("gameActions").dataset.liveKey148));
  }
  async function findChallenge(){
    const {request}=await import("./online.js?v=125");
    const lobby=await request("lobby");
    const id=lobby.active || lobby.daily?.find(row=>row.invited && row.waiting && !row.result)?.id;
    if(!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id))return null;
    const row=await request("read",{id});
    if(row.id!==id || !row.invited || !row.waiting || row.result || row.rated ||
       row.kind!=="friend" || !row.white || !Number.isFinite(row.seconds))return null;
    return {id,version:row.version,white:row.white,seconds:row.seconds,inc:row.inc||0};
  }
  async function reviewInvite(){
    if(joining || !invites() || busyForInvite() || !navigator.onLine)return;
    const challenge=current.challenge,owner=window.academyLocalProfile;
    hide();
    if(panel.open)panel.close();
    if(!challenge)return window.page("online");
    joining=true;
    invitation.disabled=true;
    try{
      const {request}=await import("./online.js?v=125");
      if(!signedIn() || owner!==window.academyLocalProfile || busyForInvite() ||
         current?.challenge?.id!==challenge.id)return;
      const row=await request("join",{id:challenge.id,version:challenge.version});
      if(!signedIn() || owner!==window.academyLocalProfile || window.inMatch)return;
      if(row.id!==challenge.id || row.waiting || row.result)throw Error();
      announced=0;
      window.lobby85.openNotification(challenge.id);
    }catch{
      if(!signedIn() || owner!==window.academyLocalProfile || window.inMatch)return;
      hide();
      shown="joinError";
      notice.dataset.kind="invite";
      live.textContent=el("activityOpen").textContent="Couldn’t confirm the invitation. Check Play Online →";
      notice.hidden=false;
      dismiss=setTimeout(hide,12000);
    }finally{
      joining=false;
      invitation.disabled=false;
    }
  }
  invitation.onclick=reviewInvite;
  function showInvite(){
    const n=invites();
    if(joining || !n || n<=announced || document.hidden || busyForInvite() ||
       document.querySelector("dialog[open]"))return;
    hide();
    announced=n;
    announcedId=current.challenge?.id||"";
    shown="invite";
    notice.dataset.kind="invite";
    live.textContent=el("activityOpen").textContent=invitation.textContent;
    notice.hidden=false;
    dismiss=setTimeout(hide,20000);
  }
  document.addEventListener("close",()=>{if(current)showInvite()},true);
  // Pending moves are obligations, not transient roster messages. Reading
  // the panel must leave them visible until the server confirms a move.
  function pendingTurns() {
    return signedIn() && Number.isSafeInteger(current?.turns) && current.turns > 0 ? current.turns : 0;
  }
  const turnLabel = count => "Your move · " + count + " Daily game" + (count === 1 ? "" : "s");
  const storage = "gm-alerts-v1:" + window.academyLocalProfile;
  let options = {};
  try {
    options = JSON.parse(localStorage.getItem(storage)) || {};
  } catch {}
  const hide = () => {
    clearTimeout(dismiss);
    notice.hidden = true;
    live.textContent = "";
    el("activityOpen").textContent = "";
    shown = "";
  };
  function badge() {
    const turns = pendingTurns(), count = unread.size + turns + invites();
    dot.hidden = !count;
    dot.textContent = count > 9 ? "9+" : String(count);
    dot.toggleAttribute("data-turn", turns > 0);
    const state=!current ? "unknown" : current.queues.length ? "queue" :
      current.availability || (current.people.some(p=>!p.away)?"active":current.people.length?"away":"empty");
    const label=!signedIn() ? "Sign in to see player alerts" :
      ({unknown:"Checking player activity",queue:"Players are queuing",active:"Players online",away:"Players away",empty:"No other players online"})[state];
    bell.dataset.presence=state;
    // The roster excludes the viewer and private players. Only the shared
    // site counter can supply a total, even when the visible roster is empty.
    const value=el("royalOnline").textContent;
    const ready=signedIn() && navigator.onLine && value!=="—";
    const summary=ready ? value+" online" : navigator.onLine ? "Count unavailable" : "Offline";
    const detail=ready && (state==="queue" || state==="away") ? summary+" · "+label : ready ? summary : label;
    bell.title=(invites()?invitation.textContent+" · ":"")+(turns ? turnLabel(turns)+" · " : "")+detail;
    bell.setAttribute("aria-label","Player alerts · "+bell.title+(unread.size?" · "+unread.size+" new":""));
    const total=el("presence81");
    total.textContent=summary;
    total.toggleAttribute("data-count",ready);
  }
  window.addEventListener("academyCounts",badge);
  const read = () => {
    hide();
    unread.clear();
    badge();
  };
  for (const c of [notifyPeople, notifyQueue, el("friendOnly84")]) {
    c.checked = c.id==="friendOnly84" ? !!options[c.id] : options[c.id] !== false;
    c.onchange = () => {
      options[c.id] = c.checked;
      try {
        localStorage.setItem(storage, JSON.stringify(options));
      } catch {}
      read();
    };
  }
  function activeGame() {
    return window.inMatch || (view === "online" && !el("match").hidden);
  }
  function observe(snapshot) {
    const next = new Map();
    const queued = new Set();
    for (const q of snapshot.queues.slice(0, 50)) {
      if (q.handle && notifyQueue.checked) queued.add(q.handle);
      next.set("q:" + queueKey(q), {
        n: q.n,
        enabled: notifyQueue.checked,
        text:
          (q.handle ? q.handle + " is waiting" : q.n + " waiting") +
          " · " +
          clock(q),
      });
    }
    for (const p of snapshot.people.slice(0, 100)) {
      if(p.away)continue;
      next.set("p:" + p.handle, {
        n: 1,
        enabled: notifyPeople.checked && (!el("friendOnly84").checked || p.friend) && !queued.has(p.handle),
        text: p.handle + " is online",
      });
    }
    for (const id of unread) if (!next.has(id)) unread.delete(id);
    if (shown && !next.has(shown) && shown!=="invite" && shown!=="joinError") hide();
    const count=invites();
    const target=current.challenge;
    if(target && target.id!==announcedId){
      announced=0;
      if(shown==="invite")hide();
    }
    if(count<announced){
      announced=count;
      if(shown==="invite")hide();
    }
    invitation.hidden=!count;
    invitation.textContent=target?target.white+" · "+formatClock(target.seconds,target.inc)+" · Accept & play":count===1?"Game invitation · View challenge →":count+" game invitations · View games →";
    showInvite();
    let first;
    if (!panel.open && !activeGame()) {
      for (const [key, item] of next) {
        if (!item.enabled || item.n <= (previous?.get(key)?.n || 0)) continue;
        // An initial search is useful. Do not announce an existing roster as new arrivals.
        if (!previous && !key.startsWith("q:")) continue;
        unread.add(key);
        if (previous && !first) first = [key, item.text];
      }
    }
    previous = next;
    badge();
    if (
      first && shown!=="invite" &&
      ["home", "online", "circle"].includes(view) &&
      !document.querySelector("dialog[open]") &&
      Date.now() > mutedUntil
    ) {
      hide();
      shown = first[0];
      el("activityOpen").textContent = live.textContent = first[1];
      notice.dataset.kind = shown.startsWith("q:") ? "queue" : "online";
      notice.hidden = false;
      mutedUntil = Date.now() + 15000;
      dismiss = setTimeout(hide, 9000);
    }
  }
  function add(parent, tag, text, cls) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    n.textContent = text;
    parent.append(n);
    return n;
  }
  function profile(row, p) {
    const b = add(row, "button", p.handle, "who69");
    b.onclick = () => {
      panel.close();
      window.openAcademyPlayer(p.handle);
    };
    if (p.friend) add(row, "small", "Friend", "friend69");
  }
  function draw() {
    if (!current || !panel.open) return;
    const { people, queues, named } = current;
    const turns = pendingTurns();
    daily.hidden = !turns;
    daily.textContent = turns ? turnLabel(turns) + " →" : "";
    const wait = el("waitingList"),
      online = el("onlineList");
    const oldFocus = document.activeElement?.getAttribute("data-alert-key");
    wait.replaceChildren();
    online.replaceChildren();
    if (!queues.length) add(wait, "p", "No open searches right now.");
    for (const q of queues.slice(0, 50)) {
      const row = add(wait, "div", "", "row69"),
        info = add(row, "div", "");
      if (q.handle) profile(info, q);
      else
        add(
          info,
          "strong",
          q.n + (q.n === 1 ? " player waiting" : " players waiting"),
        );
      add(info, "small", clock(q), "clock69");
      const locked = !named && (q.rated || q.seconds >= 86400);
      const choose = add(
        row,
        "button",
        locked ? (signedIn() ? "Set name" : "Sign in") : "Set clock",
        "set69",
      );
      choose.disabled = !!activeGame();
      choose.onclick = () => {
        if (activeGame() || !current?.queues.includes(q)) return;
        panel.close();
        if (locked) page(signedIn() ? "online" : "account");
        else prepareSearch(q);
      };
      row
        .querySelectorAll("button")
        .forEach((b, i) => (b.dataset.alertKey = "q" + queueKey(q) + i));
    }
    if (queues.length > 50)
      add(wait, "small", "Showing the first 50 searches.");
    if (queues.length && activeGame())
      add(wait, "small", "Return to the lobby to choose another clock.");
    if (!people.length)
      add(
        online,
        "p",
        named
          ? "No one is sharing their status with you right now."
          : "Sign in to see who’s online.",
      );
    for (const p of people.slice(0, 100)) {
      const row = add(online, "div", "", "row69");
      profile(row, p);
      row.querySelector("button").dataset.alertKey = "p" + p.handle;
      const waiting = queues.some((q) => q.handle === p.handle);
      add(
        row,
        "small",
        waiting ? "Queuing" : p.away ? "Away" : "Online",
        waiting ? "queued69" : p.away ? "away81" : "present69",
      );
    }
    if (people.length > 100)
      add(online, "small", "Showing the first 100 players.");
    if (oldFocus) {
      const button = [...panel.querySelectorAll("[data-alert-key]")].find(
        (b) => b.dataset.alertKey === oldFocus,
      );
      (button || el("closeActivity")).focus({ preventScroll: true });
    }
    el("visibilityLabel").hidden = !named;
    if (!scope.disabled) scope.value = current.scope;
    data.hidden = false;
    account.textContent = named
      ? "Friends"
      : signedIn()
        ? "My account"
        : "Sign in";
    account.onclick = () => {
      panel.close();
      page(named ? "circle" : "account");
    };
    account.hidden = false;
  }
  // Reuse the same filtered response for the open profile. Never infer offline status.
  let profileStatus;
  function showStatus() {
    if (!profileStatus?.isConnected) return;
    const name = profileStatus.dataset.handle;
    const q = current?.queues.find((item) => item.handle === name);
    const active = current?.people.find((item) => item.handle === name);
    profileStatus.hidden = !q && !active;
    profileStatus.textContent = q
      ? "Queuing · " + clock(q)
      : active
        ? active.away?"Away":"Online"
        : "";
    profileStatus.className = q ? "queued69" : active?.away ? "away81" : "present69";
  }
  window.addEventListener("friendProfile66", ({ detail: { handle, head } }) => {
    profileStatus = document.createElement("small");
    profileStatus.dataset.handle = handle;
    head.querySelector("h2").after(profileStatus);
    showStatus();
  });
  function clear() {
    clearTimeout(expiry);
    current = null;
    invitation.hidden=true;
    daily.hidden = true;
    daily.textContent = "";
    alerts(0, 0);
    window.dispatchEvent(new Event("queueSnapshot"));
    showStatus();
    read();
    data.hidden = account.hidden = el("visibilityLabel").hidden = true;
    el("onlineList").replaceChildren();
    el("waitingList").replaceChildren();
  }
  window.visibleSearches85=()=>current?.queues;
  function update(snapshot) {
    const refreshQueue = !current || current.queues.length || snapshot.queues.length;
    current = snapshot;
    // Only expose the existing visibility-filtered matchmaking rows to Home.
    if(refreshQueue)window.dispatchEvent(new CustomEvent("queueSnapshot",{detail:snapshot.queues}));
    showStatus();
    observe(snapshot);
    draw();
    clearTimeout(expiry);
    // Do not leave an expired search clickable between polls.
    const now = Date.now();
    const due = Math.min(...snapshot.queues.map((q) => q.until));
    if (Number.isFinite(due))
      expiry = setTimeout(
        () => {
          if (current === snapshot)
            update({
              ...snapshot,
              queues: snapshot.queues.filter((q) => q.until > Date.now()),
            });
        },
        Math.max(0, due - now),
      );
  }
  function schedule() {
    clearTimeout(timer);
    if (!signedIn() || document.hidden || window.inMatch || !navigator.onLine) return;
    timer = setTimeout(refresh, window.academyEco && !panel.open ? 30000 : 12000);
  }
  async function refresh() {
    if (document.hidden || window.inMatch || scope.disabled || !navigator.onLine) return;
    if (!signedIn()) return;
    if (running) {
      followup = true;
      return;
    }
    clearTimeout(timer);
    running = true;
    refreshButton.disabled = true;
    const ticket = epoch,
      started = Date.now();
    try {
      const s = await call("activity");
      if (
        ticket !== epoch ||
        document.hidden ||
        window.inMatch ||
        !navigator.onLine
      )
        return;
      if (!Array.isArray(s.queues) || !Array.isArray(s.people)) throw Error();
      if(s.invites>0 && !busyForInvite()){
        s.challenge=await findChallenge().catch(()=>null);
        if(ticket!==epoch || document.hidden || window.inMatch || !navigator.onLine || !signedIn())return;
      }
      alerts(s.turns || 0, s.invites || 0);
      const queues = s.queues
        .map((q) => ({ ...q, until: started + 1000 * q.ttl }))
        .filter((q) => q.until > Date.now());
      update({ ...s, queues });
      status.textContent =
        "Updated " +
        new Date().toLocaleTimeString([], {
          hour: "numeric",
          minute: "2-digit",
        });
    } catch {
      if (ticket === epoch) {
        clear();
        status.textContent = "Activity unavailable. Retrying…";
      }
    } finally {
      if (ticket === epoch) {
        running = false;
        refreshButton.disabled = false;
        if (followup) {
          followup = false;
          refresh();
        } else schedule();
      }
    }
  }
  function reset() {
    epoch++;
    clearTimeout(timer);
    bell.hidden = false;
    running = followup = false;
    scope.disabled = refreshButton.disabled = false;
    clear();
    previous = null;
    announced=0;
    feedback.textContent = "";
    status.textContent = "Checking activity…";
    if (panel.open) panel.close();
    refresh();
  }
  function open(settings = false) {
    if (window.inMatch) return;
    if (!signedIn()) return page("account");
    read();
    prefs.open = settings;
    panel.showModal();
    draw();
    if (!running) refresh();
  }
  scope.onchange = async () => {
    const before = current?.scope || "hidden",
      next = scope.value;
    const ticket = ++epoch;
    running = followup = false;
    scope.disabled = refreshButton.disabled = true;
    feedback.textContent = "Saving…";
    try {
      await call(next);
      if (ticket !== epoch) return;
      if (current) current.scope = next;
      feedback.textContent = "Visibility saved.";
      onScope();
    } catch {
      if (ticket === epoch) {
        scope.value = before;
        feedback.textContent = "Couldn’t save. Check your connection.";
      }
    } finally {
      if (ticket === epoch) {
        scope.disabled = refreshButton.disabled = false;
        refresh();
      }
    }
  };
  bell.onclick = () => open();
  el("activityOpen").onclick = () => {
    if(shown==="joinError"){hide();window.page("online");return}
    return shown==="invite" ? reviewInvite() : open();
  };
  daily.onclick = () => {
    if (!pendingTurns() || window.inMatch) return;
    panel.close();
    window.lobby85.openNotification();
  };
  el("activityDismiss").onclick = hide;
  el("closeActivity").onclick = () => panel.close();
  refreshButton.onclick = refresh;
  panel.onclose = () => {
    hide();
    schedule();
  };
  panel.onclick = (e) => {
    if (e.target === panel) {
      const r = panel.getBoundingClientRect();
      if (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      )
        panel.close();
    }
  };
  window.addEventListener("visit", ({ detail }) => {
    view = detail;
    if(shown!=="invite" || activeGame())hide();
    if (!timer && !running) schedule();
  });
  function pause(){
    clearTimeout(timer);
    timer=null;
    // An old response must not repopulate the roster after resuming.
    // Leave a pending visibility preference save alone.
    if(running){
      epoch++;
      running=followup=false;
      refreshButton.disabled=false;
    }
    clear();
  }
  window.addEventListener("liveStart", () => {
    if (panel.open) panel.close();
    bell.hidden = true;
    // There is no activity polling during a live game. The next invitation
    // can replace the accepted one without an intervening zero count.
    announced=0;
    pause();
  });
  window.addEventListener("online", refresh);
  window.addEventListener("dailyPosition235", refresh);
  window.addEventListener("offline", () => {
    pause();
    status.textContent = "Offline. Reconnect to refresh.";
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      pause();
      status.textContent = "Checking activity…";
    } else refresh();
  });
  // Play leaves the live board without always changing pages.
  new MutationObserver(() => {
    if (!window.inMatch && bell.hidden) {
      bell.hidden = false;
      refresh();
    }
  }).observe(el("match"), { attributes: true, attributeFilter: ["hidden"] });
  badge();
  // A Home visit immediately refreshes activity. Let it consume this initial
  // check instead of issuing a second, identical request at startup.
  if(signedIn())timer=setTimeout(refresh,250);
  return { refresh, reset, open };
}
