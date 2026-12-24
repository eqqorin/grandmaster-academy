const el = (id) => (globalThis.academyViews ?? document).getElementById(id);
const day = 86400;
const groups = {
  Bullet: [
    [30, 0],
    [60, 0],
    [60, 1],
    [120, 1],
  ],
  Blitz: [
    [180, 0],
    [180, 2],
    [300, 0],
    [300, 3],
    [300, 5],
  ],
  Rapid: [
    [600, 0],
    [600, 5],
    [900, 10],
    [1200, 0],
  ],
  Classical: [
    [1800, 0],
    [1800, 20],
    [2700, 45],
    [3600, 0],
    [5400, 30],
  ],
  Daily: [1, 2, 3, 5, 7, 10, 14].map((n) => [n * day, 0]),
};
export { groups as clockGroups };
export function pool(s, i) {
  const length = s + 40 * i;
  return s >= day
    ? "Daily"
    : length < 180
      ? "Bullet"
      : length < 600
        ? "Blitz"
        : length < 1800
          ? "Rapid"
          : "Classical";
}
export function formatClock(s, i) {
  if (s >= day) return s / day + (s === day ? " day" : " days") + " per move";
  return (
    (s === 30 ? "30 sec" : s / 60 + " min") + (i ? " + " + i + " sec" : "")
  );
}
export function setupClocks(open, refresh) {
  let seconds = 600,
    inc = 0,
    ratings = {},
    named = false,
    signed = false;
  const menu = el("clockOptions"),
    pace = el("pace"),
    cards = el("dailyCards");
  const options = [];
  let connected = false;
  const quick = el("quick79");
  const more = el("moreClocks79");
  function expand(show) {
    menu.hidden = !show;
    quick.hidden = show;
    for (const b of [pace,more]) b.setAttribute("aria-expanded",String(show));
    more.textContent = show ? "Popular clocks" : "All clocks";
  }
  function draw() {
    const daily = seconds >= day,
      category = pool(seconds, inc);
    pace.textContent = category + " · " + formatClock(seconds, inc);
    for (const [button, s, i] of options)
      button.setAttribute("aria-pressed", String(seconds === s && inc === i));
    el("clockRating").textContent =
      ratings[category] != null
        ? category + " rating · " + ratings[category]
        : "";
    el("clockNote").textContent = daily
      ? named
        ? "Each move gets a fresh deadline. Daily games over 400 Elo apart are unrated."
        : "Sign in with a verified account and set a name for Daily games."
      : named ? "After 12s, any rating can match. Elo counts only if both choose rated and are within 400 points." : "";
    el("rated").hidden = !named;
    el("rated").disabled = !connected || !named;
    el("loginOnline").hidden = signed;
    el("pools79").hidden = !named;
    el("casual").disabled = !connected || (!named && (signed || daily));
    el("invite").disabled = !connected || (!named && (signed || daily));
    el("instantAI").hidden = daily;
    el("rated").textContent = daily ? "Rated Daily" : "Rated match";
    const duration = daily ? seconds/day+(seconds===day?" day":" days") : formatClock(seconds,inc);
    el("casual").textContent = named ? (daily ? "Casual Daily" : "Casual match") : "Play "+duration;
    el("casual").title = "Casual match · "+formatClock(seconds,inc);
    el("loginOnline").textContent = daily ? "Sign in to play Daily" : "Sign in for rated games";
  }
  function choose(s, i, focus = true) {
    seconds = s;
    inc = i;
    expand(false);
    draw();
    if (focus) pace.focus({preventScroll:true});
    window.estimates85?.();
  }
  pace.onclick = more.onclick = () => {
    expand(menu.hidden);
    if (!menu.hidden) menu.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true});
  };
  // Keep the fast picker and the full picker on one clock selection.
  const shortcuts = {
    Bullet: [1,2,3], Blitz: [0,1,2], Rapid: [0,1,2], Daily: [0,2,4]
  };
  const symbols = {
    Bullet: "M2 12 10 4h7a4 4 0 0 1 4 4v1l-8 8H6zM5 16l-3 3m8 0-3 3",
    Blitz: "M14 2 4 14h7l-1 8 10-13h-7z",
    Rapid: "M9 2h6m-3 0v3m6 2 2-2M12 9v5l3 1M20 13a8 8 0 1 1-16 0 8 8 0 1 1 16 0",
    Daily: "M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2M7 3v4m10-4v4M3 10h18M8 15h2m4 0h2"
  };
  for (const [label, indexes] of Object.entries(shortcuts)) {
    const section = document.createElement("div"), title = document.createElement("strong");
    section.className = "clock79 "+label;
    const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
    const path = document.createElementNS(svg.namespaceURI,"path");
    svg.setAttribute("viewBox","0 0 24 24");
    svg.setAttribute("aria-hidden","true");
    path.setAttribute("d",symbols[label]);
    svg.append(path);
    title.append(svg,label);
    section.append(title);
    for (const idx of indexes) {
      const [s,i] = groups[label][idx];
      const b = document.createElement("button");
      b.textContent = s>=day ? s/day+(s===day?" day":" days") : s/60+(i?" + "+i:" min");
      b.setAttribute("aria-label",label+" · "+formatClock(s,i));
      b.onclick = () => choose(s,i,false);
      section.append(b);
      options.push([b,s,i]);
    }
    quick.append(section);
  }
  draw();
  function disconnect() {
    connected = false;
    draw();
  }
  menu.onkeydown = (e) => {
    if (e.key === "Escape") choose(seconds, inc);
  };
  for (const [label, slots] of Object.entries(groups)) {
    const title = document.createElement("strong"),
      row = document.createElement("div");
    title.textContent = label === "Daily" ? "Daily · days per move" : label;
    menu.append(title, row);
    for (const [s, i] of slots) {
      const b = document.createElement("button");
      b.textContent =
        s >= day ? s / day : s === 30 ? "30s" : s / 60 + (i ? " + " + i : "");
      b.setAttribute("aria-label", formatClock(s, i));
      b.onclick = () => choose(s, i);
      row.append(b);
      options.push([b, s, i]);
    }
  }
  el("customApply").onclick = () => {
    const m = el("clockMinutes"),
      i = el("clockIncrement");
    if (m.reportValidity() && i.reportValidity()) {
      choose(m.valueAsNumber * 60, i.valueAsNumber);
      el("customClock").open = false;
    }
  };
  el("dailyRefresh").onclick = refresh;
  function lobby(data, isSigned) {
    connected = true;
    named = !!data.name;
    signed = isSigned;
    ratings = data.ratings || {};
    draw();
    const daily = data.daily || [],
      count = daily.filter((d) => d.mine).length;
    el("dailyDashboard").hidden = !named || !daily.length;
    el("dailyHeading").textContent =
      "Daily games · " + daily.length + (count ? " · Your turn " + count : "");
    cards.replaceChildren();
    if (!daily.length)
      cards.textContent = "Select Daily in Time control to start a game.";
    for (const d of daily) {
      const b = document.createElement("button"),
        name = document.createElement("strong"),
        info = document.createElement("small");
      const state = d.invited
        ? d.kind==="friend"?"Friend challenge":"Rematch invite"
        : d.waiting
          ? "Waiting"
          : d.mine
            ? "Your turn"
            : "Their turn";
      name.textContent = state + " · " + d.opponent;
      info.textContent =
        formatClock(d.seconds, 0) +
        " · " +
        (d.rated ? "Rated" : "Casual") +
        " · " +
        (d.waiting ? "Expires " : "Due ") +
        new Date(d.due).toLocaleString(undefined, {
          month: "short",
          day: "numeric",
          hour: "numeric",
          minute: "2-digit",
        });
      b.classList.toggle("myTurn", d.mine || d.invited);
      b.append(name, info);
      b.onclick = () => open(d.id);
      cards.append(b);
    }
    el("ratingPools").textContent = Object.keys(groups)
      .map((k) => k + " " + (ratings[k] ?? "—"))
      .join(" · ");
    el("ratingPools").hidden = !named;
  }
  return { lobby, choose, disconnect, selection: () => ({ seconds, inc }) };
}
