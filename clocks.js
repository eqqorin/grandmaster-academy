const el = (id) => document.getElementById(id);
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
        ? "Each turn gets a fresh deadline. You can close the app and return to Play."
        : "Sign in with a verified account and set a name for Daily games."
      : "";
    el("rated").disabled = !named;
    el("casual").disabled = !named && (signed || daily);
    el("invite").disabled = !named && (signed || daily);
    el("instantAI").hidden = daily;
    el("rated").textContent = daily ? "Rated Daily" : "Rated match";
    el("casual").textContent = daily ? "Casual Daily" : "Casual match";
  }
  function choose(s, i) {
    seconds = s;
    inc = i;
    menu.hidden = true;
    pace.setAttribute("aria-expanded", "false");
    draw();
    pace.focus();
  }
  pace.onclick = () => {
    menu.hidden = !menu.hidden;
    pace.setAttribute("aria-expanded", String(!menu.hidden));
  };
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
    named = !!data.name;
    signed = isSigned;
    ratings = data.ratings || {};
    draw();
    const daily = data.daily || [],
      count = daily.filter((d) => d.mine).length;
    el("dailyDashboard").hidden = !named;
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
  return { lobby, choose, selection: () => ({ seconds, inc }) };
}
