// Server results are only inserted through textContent.
export function initRealms(request, signedIn, honor) {
  const el = (id) => document.getElementById(id),
    content = el("realmContent"),
    message = el("realmMessage");
  const houses = {
    dawn: "Golden Dawn",
    frost: "Frostguard",
    veil: "Violet Veil",
  };
  const zones = {
    pass: ["Ember Pass", "Bullet"],
    keep: ["Moonlit Keep", "Blitz"],
    citadel: ["Sky Citadel", "Rapid & classical"],
  };
  let tab = "wars",
    target = null,
    seq = 0,
    report,
    previous = false;
  function add(root, tag, text = "", cls = "") {
    const n = document.createElement(tag);
    n.textContent = text;
    n.className = cls;
    root.append(n);
    return n;
  }
  function action(root, label, fn) {
    const n = add(root, "button", label);
    n.type = "button";
    n.onclick = fn;
    return n;
  }
  function panel(root = content, cls = "") {
    return add(root, "article", "", "panel " + cls);
  }
  function promptPlayer(root) {
    add(
      root,
      "p",
      signedIn()
        ? "Choose a public name in Play online to join."
        : "Sign in and choose a public player name to join.",
    );
    action(root, signedIn() ? "Choose name" : "Sign in", () =>
      page(signedIn() ? "online" : "account"),
    );
  }
  function wars() {
    const intro = panel();
    add(
      intro,
      "small",
      "WEEK OF " + report.week + " · MONDAY RESET AT 00:00 UTC",
    );
    add(
      intro,
      "h3",
      report.house
        ? "Your banner · " + houses[report.house]
        : "Choose a kingdom",
    );
    add(
      intro,
      "p",
      "Play rated matches against another kingdom. Win for 3 points or draw for 1. The leading kingdom holds each territory. Ties are contested.",
    );
    if (!report.handle) promptPlayer(intro);
    else if (!report.house) {
      add(
        intro,
        "p",
        "Your choice lasts until the weekly reset. Joining never changes Elo.",
      );
      const row = add(intro, "div", "", "controls");
      for (const [key, name] of Object.entries(houses)) {
        action(row, "Join " + name, () => {
          if (confirm("Join " + name + " until Monday at 00:00 UTC?"))
            load(key);
        }).dataset.house = key;
      }
    }
    if (report.house) action(intro, "Find a rated match", () => page("online"));
    const details = add(intro, "details");
    add(details, "summary", "Scoring rules");
    add(
      details,
      "p",
      "Both players must have different banners when the game ends. The first three eligible games per opponent per UTC day count. Finish at least six moves per side or deliver checkmate. No scores for practice, invitations or cancellations. Territory changes with each result. Refresh for the latest standings.",
    );
    const head = add(content, "div", "", "controls");
    add(
      head,
      "h3",
      previous
        ? "Last week · " + report.previous
        : "This week · " + report.week,
    );
    action(head, previous ? "This week" : "Last week", () => {
      previous = !previous;
      render();
    });
    const grid = add(content, "div", "", "territories");
    for (const [key, [name, clock]] of Object.entries(zones)) {
      const rows = report.wars.filter(
        (x) =>
          x.zone === key &&
          x.week === (previous ? report.previous : report.week),
      );
      const max = Math.max(0, ...rows.map((x) => x.points)),
        leaders = rows.filter((x) => x.points === max);
      const card = panel(grid, "zone " + key);
      add(card, "small", clock);
      add(card, "h3", name);
      const winner = max && leaders.length === 1 ? leaders[0].house : "";
      add(
        card,
        "strong",
        winner ? houses[winner] : max ? "Contested" : "Unclaimed",
        "realmTitle",
      ).dataset.house = winner;
      for (const [id, title] of Object.entries(houses)) {
        const value = rows.find((x) => x.house === id)?.points || 0;
        add(card, "div", title + " · " + value + " pts");
        const bar = add(card, "progress");
        bar.max = max || 1;
        bar.value = value;
        bar.dataset.house = id;
        bar.setAttribute("aria-label", title + " in " + name);
      }
      add(
        card,
        "small",
        "Your contribution · " + rows.reduce((n, x) => n + x.mine, 0) + " pts",
      );
    }
  }
  function rivals() {
    const box = panel();
    add(box, "h3", "Head to head");
    if (!report.handle) return promptPlayer(box);
    add(
      box,
      "p",
      "Your 25 most frequent named opponents across rated and casual games. Recent results show your perspective, newest first.",
    );
    if (!report.rivals.length) {
      add(
        box,
        "p",
        "Finish a game against another named player to start your record.",
      );
      action(box, "Play online", () => page("online"));
    }
    const names=[];
    window.academyFlags?.(report.rivals.map(r=>r.handle)).then(flags=>{
      for(const [n,handle] of names)n.textContent=window.academyFlag(flags[handle])+handle;
    });
    for (const r of report.rivals) {
      const card = panel(content, "rival");
      add(
        card,
        "small",
        r.played >= 5 ? "ARCHRIVAL" : r.played >= 2 ? "RIVAL" : "FIRST MEETING",
      );
      names.push([add(card, "h3", r.handle),r.handle]);
      add(
        card,
        "p",
        r.wins + " wins · " + r.draws + " draws · " + r.losses + " losses",
      );
      const record = add(card, "div", "", "controls");
      for (const result of r.recent)
        add(
          record,
          "span",
          { W: "Win", D: "Draw", L: "Loss" }[result],
          "record " + result,
        );
      action(card, "View profile", () => select("career", r.handle));
    }
  }
  function career() {
    const bar = add(content, "form", "", "controls");
    const input = add(bar, "input");
    input.placeholder = "Player name";
    input.maxLength = 20;
    input.required = true;
    input.pattern = "[A-Za-z][A-Za-z0-9_]{2,19}";
    input.setAttribute("aria-label", "Public player name");
    input.value = target || "";
    add(bar, "button", "Find player").type = "submit";
    bar.onsubmit = (e) => {
      e.preventDefault();
      select("career", input.value.trim());
    };
    if (target) action(bar, "My profile", () => select("career"));
    const p = report.career,
      card = panel(content, "careerCard");
    if (!p) {
      if (target)
        add(card, "p", "No profile found. Check the public player name.");
      else promptPlayer(card);
      return;
    }
    add(card, "small", p.mine ? "YOUR RATED CAREER" : "RATED CAREER");
    const heading=add(card, "h2", p.handle);
    window.academyFlags?.([p.handle]).then(flags=>{
      heading.textContent=window.academyFlag(flags[p.handle])+p.handle;
    });
    action(card, "Game history", () => window.openAcademyPlayer(p.handle));
    const best = Math.min(...p.medals.map((x) => x.place));
    add(
      card,
      "strong",
      best <= 10
        ? honor(best)
        : p.wins >= 50
          ? "Crown Bearer"
          : p.mates >= 5
            ? "King Hunter"
            : p.wins
              ? "Knight Errant"
              : "Squire",
      "realmTitle",
    );
    add(
      card,
      "p",
      p.rating +
        " Elo · " +
        p.games +
        " games · " +
        p.wins +
        " wins · " +
        p.draws +
        " draws · " +
        (p.games - p.wins - p.draws) +
        " losses",
    );
    const style =
      p.games < 5
        ? "Playstyle unlocks after five rated games."
        : p.mates * 2 >= p.games
          ? "King hunter · At least half of all games won by checkmate."
          : p.longGames * 2 >= p.games
            ? "Marathon player · At least half of games reached 40 moves."
            : p.fast * 2 >= p.games
              ? "Speed specialist · At least half of games were bullet or blitz."
              : "Deep thinker · Most games were rapid or classical.";
    add(card, "p", style);
    const trophies = panel();
    add(trophies, "h3", "Trophy cabinet");
    for (const award of p.medals)
      add(
        trophies,
        "span",
        "♛ " +
          award.month.slice(0, 7) +
          " · " +
          honor(award.place) +
          " #" +
          award.place,
        "medal",
      );
    for (const [name, count, min] of [
      ["First victory", p.wins, 1],
      ["Royal hunt", p.mates, 5],
      ["Endurance", p.longGames, 10],
      ["Century", p.games, 100],
    ]) {
      add(
        trophies,
        "span",
        (count >= min ? "★ " : "◇ ") +
          name +
          " · " +
          Math.min(count, min) +
          "/" +
          min,
        "medal" + (count >= min ? "" : " locked"),
      );
    }
    const timeline = panel();
    add(timeline, "h3", "Career timeline");
    const events = [
      [p.joined, "Joined the Academy"],
      [p.first, "First rated game"],
      [p.firstWin, "First rated victory"],
      ...p.medals.map((m) => [
        m.month,
        "Season of " + m.month.slice(0, 7) + " · #" + m.place,
      ]),
      [p.last, "Latest rated game"],
    ];
    for (const [date, label] of events
      .filter((x) => x[0])
      .sort((a, b) => a[0].localeCompare(b[0])))
      add(timeline, "p", date + "  ·  " + label, "chronicle");
  }
  function render() {
    content.replaceChildren();
    ({ wars, rivals, career })[tab]();
  }
  async function load(pledge = null) {
    const id = ++seq;
    for (const button of el("realmTabs").children)
      button.setAttribute("aria-pressed", String(button.dataset.panel === tab));
    content.replaceChildren();
    message.textContent = "Updating…";
    try {
      const data = await request("realm", { pledge, handle: target });
      if (id !== seq) return;
      report = data;
      render();
      message.textContent = "Updated " + new Date().toLocaleTimeString();
    } catch {
      if (id === seq) {
        content.replaceChildren();
        message.textContent =
          "Could not load this view. Check your connection and refresh.";
      }
    }
  }
  function select(view, name = null) {
    tab = view;
    target = name;
    previous = false;
    load();
  }
  for (const button of el("realmTabs").children)
    button.onclick = () => select(button.dataset.panel);
  el("realmRefresh").onclick = () => load();
  window.addEventListener("visit", (e) => {
    if (e.detail === "realm") load();
    else {
      seq++;
      target = null;
      tab = "wars";
      previous = false;
      report = null;
      content.replaceChildren();
    }
  });
  window.addEventListener("identityChanged", () => {
    if (!el("realm").classList.contains("hidden")) select("wars");
  });
  return (name) => {
    tab = "career";
    target = name;
    page("realm");
  };
}
